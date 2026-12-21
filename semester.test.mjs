import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {startApp} from './server.mjs';

const read=path=>readFileSync(new URL(path,import.meta.url));
const window={};
const modules=['subjects.js','trainer.js','workbook.js','plots.js','practice.js','semester.js'];
for(const name of modules)runInNewContext(read(name).toString(),{window,esc:String,load:()=>[]});
const {Practice:P,WORKBOOK:W,SUBJECTS:S,TRAINER:Q,Courses}=window;
test('Теория первого семестра охватывает все четыре перечня',()=>{
 for(const [k,n,width] of [['it',52,3],['bank',244,3],['history',60,5],['geometry',60,4]]){
  assert.equal(S[k].length,n);
  assert.equal(new Set(S[k].map(a=>a[0])).size,n);
  for(const a of S[k]){
   assert.equal(a.length,width);
   assert.ok(a.every(x=>typeof x==='string'&&x.trim()));
  }
 }
 assert.match(S.it[23][0],/5\.4/);
 assert.match(S.history[26][2],/Болотников/);
 assert.match(S.bank[153][1],/Ctrl \+ X/);
});
test('Тренажёр ИТ и ИИ проверяет точный набор независимо от порядка',()=>{
 assert.equal(Q.items.length,215);assert.equal(Q.groups.length,8);
 assert.equal(Q.items.filter(x=>x[3].length>1).length,39);
 for(const q of Q.items){
  const [g,title,options,keys,why]=q;
  assert.ok(Q.groups[g]&&title&&why);
  assert.equal(new Set(options).size,options.length);
  assert.equal(new Set(keys).size,keys.length);
  assert.ok(keys.length&&keys.every(i=>options[i]));
  assert.ok(Courses.isCorrect(q,[...keys].reverse()));
  assert.ok(!Courses.isCorrect(q,keys.slice(1)));
  assert.ok(!Courses.isCorrect(q,[...keys,options.findIndex((_,i)=>!keys.includes(i))]));
 }
});
test('Все 540 сочетаний задания и варианта содержат шаги, проверку и соответствующий чертёж',()=>{
 assert.equal(P.names.length,18);
 const used=new Set();
 for(let t=0;t<18;t++)for(let v=1;v<=30;v++){
  const item=P.lookup(t,v);
  assert.doesNotMatch(item.body+item.intro,/undefined|NaN|Infinity|<script/);
  assert.ok(item.body.includes('Как проверить')&&item.body.includes('solution'));
  if(t<12){
   assert.equal(item.file,'n'+v+'.jpeg');assert.equal(item.cell,t);
   for(const axis of item.bounds)assert.ok(axis.every((p,i)=>p>=0&&p<=1&&(!i||p>axis[i-1])));
  }else if(t===12){
    assert.equal(Boolean(item.warning),v<=2);
    if(v<=2)assert.match(item.warning,/Отдельного листа № 2 нет/);
    if(v>=5)assert.equal(item.half,(v+1)%2);
  }else if(t>=15){
    assert.equal(item.file,W.plates[['view','sketch','iso'][t-15]][v-1]);
  }else assert.match(item.body,/class="fastener"/);
  if(item.file)used.add(item.file);
 }
 assert.equal(used.size,136);
 assert.deepEqual([...used].sort(),readdirSync(new URL('plates/',import.meta.url)).sort());
});
test('Отрезок и деление в обоих условиях, 30 вариантов',()=>{
 for(const row of W.ng){
  const s=P.segment(row[1]);
  const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
  assert.ok(Math.abs(dist(s.A,s.point)-20)<1e-8);
  assert.ok(Math.abs(dist(s.A,s.ratio)/dist(s.ratio,s.B)-2/3)<1e-8);
  assert.ok(s.L>=20);
 }
});
test('Болты и шпильки по таблице 2, длина шпильки отсчитывается от стыка',()=>{
 assert.equal(W.threads.length,30);
 for(let v=1;v<=30;v++)for(const stud of [false,true]){
   const f=P.fastener(v,stud);
   const [d,s1,s2,ds,s]=W.threads[v-1];
   assert.equal(f.raw,stud?s+1.25*ds:s1+s2+1.25*d);
   assert.ok(f.remain>0&&f.range.includes(f.L));
   assert.ok(f.range.every(l=>Math.abs(l-f.raw)>=Math.abs(f.L-f.raw)));
 }
 assert.equal(P.fastener(10,true).L,160);
 assert.equal(P.fastener(9,false).L,180);
 assert.equal(P.fastener(5,true).embed,45);
});
test('Сервер раздаёт все листы и скрипты с ожидаемыми MIME-типами',async t=>{
 const app=startApp({});
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 t.after(()=>app.close());
 for(const file of [...modules,'semester.css',...Object.values(W.plates).flat().map(x=>'plates/'+x)]){
  const res=await fetch('http://127.0.0.1:'+app.address().port+'/'+file);
  assert.equal(res.status,200,file);
  assert.ok(res.headers.get('content-type').includes(({js:'javascript',css:'css',png:'image/png',jpeg:'image/jpeg'})[file.split('.').at(-1)]));
  assert.ok(Buffer.from(await res.arrayBuffer()).equals(read(file)),file);
 }
});
