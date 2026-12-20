import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

function course(){
  const nodes=new Map();
  const document={querySelector(q){
    if(!nodes.has(q))nodes.set(q,{style:{},classList:{add(){},remove(){},toggle(){}},addEventListener(){}});
    return nodes.get(q);
  },addEventListener(){},getElementById(id){return document.querySelector('#'+id)}};
  const ctx=createContext({document,URL,localStorage:{getItem:()=>null},window:null});
  ctx.window=ctx;
  ctx.scrollTo=()=>{};
  for(const name of ['study.js','quiz.js','lessons-01.js','lessons-18.js','lessons-36.js','deep.js','deep_part2.js','triangle.js','exam.js','app.js'])
    runInContext(read(name),ctx,{filename:name});
  return runInContext('({T,Q,DEEP,LESSONS,EXAM,esc,openTopic,upBuild,$})',ctx);
}

test('Бесплатные карточки восстанавливают исходные предложения, каждый тест имеет четыре варианта',()=>{
  const {upBuild}=course();
  const text=read('README.md');
  const items=upBuild(text);
  assert.ok(items.length>5&&items.length<=150);
  for(const item of items){
    assert.equal(item.q.replace('_____',item.a),item.full);
    assert.equal(new Set(item.o).size,4);
    assert.ok(item.o.includes(item.a));
  }
});

test('Карточка скрывает отдельное слово и сохраняет подчёркивания в терминах',()=>{
  const {upBuild}=course();
  const source=['query','ключи','число','ответ'].map(term=>
    'API pre_checkout_query API_NAME '+term+' в JSON.').join(' ');
  const cards=upBuild(source+' До _____ идёт пример с уже указанным пропуском.');
  assert.equal(cards.length,4);
  for(const card of cards){
    assert.equal(card.q,'API pre_checkout_query API_NAME _____ в JSON.');
    assert.equal(card.q.replace('_____',card.a),card.full);
  }
});

test('Помощник и список вопросов находят номера от 1 до 52',async()=>{
  const {$}=course();
  for(const [query,n] of [['1',1],['Вопрос 2',2],['тема № 9',9],['10',10],['№52',52]]){
    $('#ai-in').value=$('#search').value=query;
    await $('#ask').onsubmit({preventDefault(){}});
    $('#search').oninput();
    for(const result of [$('#ai-log'),$('#topics-list')]){
      const links=[...result.innerHTML.matchAll(/data-topic="(\d+)"/g)];
      assert.deepEqual(links.map(m=>Number(m[1])),[n-1]);
    }
  }
  $('#ai-in').value='вопрос 53';
  await $('#ask').onsubmit({preventDefault(){}});
  assert.match($('#ai-log').innerHTML,/от 1 до 52/);
});

test('52 вопроса отображаются с теорией, примерами, источниками и ответами',()=>{
  const {T,LESSONS,EXAM,esc,openTopic,$}=course();
  assert.equal(new Set(EXAM.map(e=>e.title)).size,52);
  assert.equal(T.length,52);
  assert.equal(Object.keys(LESSONS).length,52);
  T.forEach(([title],i)=>{
    const l=LESSONS[i+1];
    assert.ok(l.theory.length>=3&&l.theory.every(p=>p.length>30),title);
    for(const key of ['notes','question','answer','example','pitfall'])assert.ok(l[key].length>=10,title+' '+key);
    assert.ok(l.sources.length>0&&l.sources.every(([label,url])=>label&&new URL(url).protocol==='https:'));
    openTopic(i);
    const html=$('#topic-view').innerHTML;
    assert.ok(html.includes('Вопрос '+(i+1)+' / 52'));
    for (const [field,min] of Object.entries({title:10,question:15,detail:200,example:100})){
      assert.ok(EXAM[i][field].length>=min&&html.includes(esc(EXAM[i][field])),title+' '+field);
    }
    assert.ok(!html.includes('undefined'));
  });
});

test('Все скрипты, стили и иллюстрации прежних разборов на месте',()=>{
  const {DEEP}=course();
  assert.equal(DEEP.length,10);
  const local=[...read('index.html').matchAll(/(?:src|href)="(?!https:)([^"]+)"/g)];
  const images=DEEP.flatMap(d=>[...d.body.matchAll(/<img src="([^"]+)"/g)]);
  assert.equal(images.length,6);
  for(const [,file] of [...local,...images])assert.ok(existsSync(new URL(file,import.meta.url)),file);
});

test('Банк содержит 54 вопроса с одним ответом и пояснением или ссылкой на тему',()=>{
  const {Q}=course();
  assert.equal(Q.length,54);
  for(const x of Q){
    assert.ok(x.a.length===4&&new Set(x.a).size===4&&x.a[x.c],x.q);
    assert.ok(x.e||(x.t>=1&&x.t<=52),x.q);
  }
  for(let n=31;n<=52;n++)assert.ok(Q.some(x=>x.t===n));
});

test('Калькуляторы не выводят бесконечность и учитывают штиль',()=>{
  const {$}=course();
  $('#s').value='60';$('#w').value='0';$('#bt').onclick();
  assert.doesNotMatch($('#rt').textContent,/Infinity|NaN/);
  $('#w').value='120,0';$('#bt').onclick();
  assert.match($('#rt').textContent,/30\.0 мин/);
  $('#k').value='0';$('#dn').value='90';$('#v').value='200';$('#u').value='0';
  $('#bn').onclick();
  assert.match($('#rn').innerHTML,/Штиль/);
});
