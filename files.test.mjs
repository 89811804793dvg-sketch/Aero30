import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';

function screen(baseURI,fetch){
  const elements=new Map();
  function $(selector){
    if(!elements.has(selector))elements.set(selector,{
      replaceChildren(){this.innerHTML=''},scrollIntoView(){}
    });
    return elements.get(selector);
  }
  const document={
    baseURI,addEventListener(){},querySelectorAll:s=>[$(s)],
    createElement:()=>({}),head:{appendChild(script){
      assert.equal(new URL(script.src,baseURI).pathname,'/Aero30/extract.js');
      run('extract.js');
      script.onload();
    }}
  };
  const ctx=createContext({
    $,fetch,document,URL,AbortSignal,TextDecoder,window:null,tg:()=>null,active:'summary',
    localStorage:{aero_device:'0'.repeat(64)},esc:s=>s.replaceAll('<','&lt;')
  });
  ctx.window=ctx;
  const run=name=>runInContext(readFileSync(new URL(name,import.meta.url),'utf8'),ctx,{filename:name});
  run('read.js');
  run('files.js');
  return {$,ctx};
}

const source=new File([Array.from({length:32},(_,n)=>
  'В учебном примере номер '+n+' расстояние между пунктами равно '+(45+n)+' километрам.'
).join('\n')],'<практика>.md');

test('На GitHub Pages предпросмотр не вызывает API и скрывает платные функции',async()=>{
  const calls=[];
  const {$,ctx}=screen('https://student.github.io/Aero30/',url=>calls.push(url));
  await ctx.configureFiles();
  ctx.selectFile(source);
  await $('#prepare').onclick();
  assert.deepEqual(calls,[]);
  assert.equal($('[data-live]').hidden,true);
  assert.match($('#preview').innerHTML,/&lt;практика>/);
  assert.match($('#preview').innerHTML,/<blockquote>/);
  assert.ok($('#preview').innerHTML.split('<blockquote>').length<=4);
  assert.doesNotMatch($('#preview').innerHTML,/data-pay|data-download/);
  assert.equal(typeof $('#practice-file').onclick,'function');
});

test('В режиме продаж цена предпросмотра и заказа приходит с сервера',async()=>{
  const calls=[];
  const {$,ctx}=screen('https://demo.example/',async(url,init)=>{
    calls.push(url.pathname);
    if(url.pathname==='/api/config')return Response.json({live:true,price:37,support:'@help'});
    const data=JSON.parse(init.body);
    assert.equal(data.name,source.name);
    assert.equal(data.pages[0],await source.text());
    return Response.json({id:'example',price:37,count:10,sample:[{text:'Фрагмент'}]});
  });
  await ctx.configureFiles();
  ctx.selectFile(source);
  await $('#prepare').onclick();
  assert.deepEqual(calls,['/api/config','/api/orders']);
  assert.equal($('[data-live]').hidden,false);
  assert.match($('#pricing').textContent,/37 ⭐/);
  assert.match($('#preview').innerHTML,/data-pay="example"/);
  assert.doesNotMatch($('#preview').innerHTML,/data-download/);
});
