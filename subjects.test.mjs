import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import G from './geodesy.js';
import {startApp} from './server.mjs';

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const near=(x,y,e=1e-6)=>assert.ok(Math.abs(x-y)<e,x+' ≠ '+y);
const window={Geo:G};
runInNewContext(read('gion-theory.js'),{window});
runInNewContext(read('gion-lab.js'),{window,esc:String});
const {GionLab:lab,GION_TOPICS:topics}=window;
const ab={b1:59.938611,l1:30.314111,b2:38.895,l2:-77.036667};

test('ГИОН — все разделы, самопроверка и переходы к существующим задачам',()=>{
  const ids=[2,3,13,11,25,8].flatMap((n,i)=>Array.from({length:n},(_,k)=>(i+1)+'.'+(k+1)));
  assert.deepEqual(Array.from(topics,t=>t.id),ids);
  for(const t of topics){
    for(const field of ['title','body','example','q','a','pages'])assert.ok(t[field],t.id+' '+field);
    assert.ok(t.body.length>130&&t.example.length>30,t.id);
    assert.ok(!t.lab||Object.hasOwn(lab.names,t.lab));
  }
});
test('Тест ГИОН — ключи, иллюстрации и спорные вопросы',()=>{
  const html=read('gion-test.html');
  const qs=JSON.parse(html.match(/const QUESTIONS = (.+);/)[1]);
  const images=JSON.parse(html.match(/const IMAGES = (.+);/)[1]);
  assert.equal(qs.length,118);
  assert.equal(new Set(qs.map(x=>x.id)).size,118);
  assert.deepEqual(qs.filter(q=>q.needsReview).map(q=>q.id),[5,31,95,114,115]);
  assert.equal(Object.keys(images).length,10);
  assert.doesNotMatch(html,/id="incReview" checked/);
  for(const q of qs){
    if(q.image)assert.match(images[q.image],/^data:image\//);
    const keys=q.type==='multi'?q.correctIndices:[q.correctIndex];
    if(!q.needsReview)assert.ok(keys.length&&keys.every(k=>q.options[k]),'№ '+q.id);
  }
  for(const file of [html,read('lzp.html')]){
    assert.match(file,/connect-src 'none'/);
    assert.doesNotMatch(file,/<script[^>]+src=/i);
  }
});
test('Координаты — знак полушария, секунды, граничные значения',()=>{
  near(G.angle('61°38′11.54″'),61.63653889);
  near(G.angle('59° 56′ 19″ с. ш.'),59.93861111);
  near(G.angle('50,5 W','lon'),-50.5);
  near(G.angle('−0°30′'),-.5);
  near(G.angle(G.dms(-40.1234)),-40.1234,2e-6);
  for(const invalid of ['','−12N','NaN','91','90°0′1″','50°60′','15°10′60″','56E'])assert.throws(()=>G.angle(invalid),invalid);
  assert.throws(()=>G.number(''));
  assert.throws(()=>G.midnight('2025-02-29'));
  assert.throws(()=>G.minutes('24:10'));
});
test('Санкт-Петербург — Вашингтон, слайды 95–107 и контроль вертексов',()=>{
  const r=G.route(ab);
  near(r.sigma,1.132758553);
  near(r.km,7218.956981,.001);
  near(r.start,304.718987);
  near(r.end,212.003235);
  near(r.reverse,32.003235);
  near(r.convergence,-92.715752,.00001);
  const [north,south]=r.vertices;
  near(north.p,65.588485);
  near(north.l,-8.402467);
  near(north.p,-south.p);near(Math.abs(south.l-north.l),180);
  assert.ok(north.on&&!south.on&&r.cut.on);
  for(const p of [...r.points,r.cut,north]){
    const first=G.route({...ab,b2:p.b,l2:p.l}),second=G.route({...ab,b1:p.b,l1:p.l});
    near(first.km+second.km,r.km);
    near(first.start,r.start);
    assert.ok(p.p<=north.p);
  }
  near(r.points[1].km,r.km/2);
  assert.equal(G.route({...ab,longitude:150}).cut.on,false);
});
test('Особые дуги — экватор, переход через 180°, полюс, антиподы',()=>{
  const r=G.route({b1:0,l1:170,b2:0,l2:-170,longitude:180});
  near(r.delta,20);near(r.start,90);near(r.end,90);near(r.convergence,0);
  near(r.km,6372.9*Math.PI/9);assert.equal(r.vertices.length,0);
  const pole=G.route({b1:70,l1:0,b2:70,l2:180});
  assert.equal(pole.vertices[0].l,null);
  assert.equal(pole.points[1].l,null);
  const a={b1:0,l1:0,b2:0,l2:0};
  assert.ok(G.route(a).issue&&G.route({...a,l2:180}).issue);
  assert.equal(G.route(a).km,0);
});
test('Сферическая длина совпадает с формулой гаверсинусов, обратный путь равен прямому',()=>{
  for(let i=1;i<=180;i++){
    const [b1,l1,b2,l2]=[i*7%177-88,i*57%359-179,i*41%179-89,i*97%359-179];
    const r=G.route({b1,l1,b2,l2,reduced:false});
    const rad=Math.PI/180;
    const h=Math.sin((b2-b1)*rad/2)**2+Math.cos(b1*rad)*Math.cos(b2*rad)*Math.sin((l2-l1)*rad/2)**2;
    near(r.sigma,2*Math.asin(Math.sqrt(h)));
    near(G.route({b1:b2,l1:l2,b2:b1,l2:l1,reduced:false}).km,r.km);
    if(!r.issue)for(const p of r.points)assert.ok(p.on);
  }
});
test('XYZ и геодезические координаты взаимно обратны на трёх эллипсоидах',()=>{
  assert.deepEqual(G.cartesian(0,0,0,'wgs').xyz,[6378137,0,0]);
  for(const system of Object.keys(G.axes))for(const b of [-90,-70,-12,0,45,89.999,90]){
    const r=G.geodetic(G.cartesian(b,-75,120.4,system).xyz,system);
    near(r.B,b);near(r.H,120.4);
    if(Math.abs(b)!==90)near(r.L,-75);else assert.equal(r.L,null);
  }
  assert.throws(()=>G.geodetic([0,0,0],'wgs'));
});
test('СК-95 ↔ ПЗ-90.11, прямое преобразование и обратная матрица',()=>{
  const b=G.angle('61°38′11.54″'),l=G.angle('50°50′10.88″','lon');
  const r=G.transform(b,l,0);
  near(r.N,6394838.165,.001);
  near(r.dest[0],1918602.797,.002);near(r.dest[1],2355331.803,.002);near(r.dest[2],5589401.152,.002);
  near(r.B,61.6368911);near(r.L,50.8344781);near(r.H,-2.978,.001);
  const inv=G.transform(r.B,r.L,r.H,true);
  near(inv.B,b,1e-10);near(inv.L,l,1e-10);near(inv.H,0);
});
test('Время города — сезонные часы, получасовой пояс и новая дата',()=>{
  const c=G.city('2026-01-15','22:30',30,2,'Europe/Moscow');
  assert.equal(c.decree,1530);assert.equal(c.standard,1470);assert.equal(c.solar,1470);
  assert.equal(c.local,1530);
  assert.equal(G.city('2026-07-14','12:00',-74,-5,'America/New_York').offset,-240);
  assert.equal(G.city('2026-01-14','12:00',-74,-5,'America/New_York').offset,-300);
  assert.equal(G.city('2026-01-14','18:30',77,5,'Asia/Kolkata').local,1440);
  assert.ok(lab.grade({kind:'time',tol:1,value:1440},'00:00'));
  assert.ok(lab.grade({kind:'bearing',tol:.05,value:359.99},'0,01'));
  assert.ok(!lab.grade({kind:'number',tol:.5,value:100},'99'));
});
test('Свет — Матавери, полярные сутки и влияние высоты',()=>{
  const m=G.light({lat:-27.165,lon:-109.422,eta:5.8,decl:14.7}).rows[1];
  near(m.am,831,1);near(m.pm,1497,1);
  const equator={lat:0,lon:0,decl:0,eta:0};
  const r=G.light(equator).rows;
  near(r[0].am,360);near(r[0].pm,1080);near(r[2].am,336);
  assert.ok(G.light({...equator,height:1000}).rows[1].am<r[1].am);
  const site={lat:69,lon:33};
  assert.match(G.light({...site,...G.sun('2026-12-21')}).rows[1].state,/ниже/);
  assert.match(G.light({...site,...G.sun('2026-06-21')}).rows[1].state,/выше/);
  assert.ok(G.light({...equator,lat:90,decl:10}).rows.every(r=>r.state));
});
test('Все семь тренажёров — готовые варианты, решения и ключи',()=>{
  assert.equal(Object.keys(lab.names).length,7);
  for(const id of Object.keys(lab.names))for(let i=0;i<6;i++){
    const html=lab.form(id,i),d={};
    for(const m of html.matchAll(/<input required name="([^"]+)"[^>]*?value="([^"]*)"/g))d[m[1]]=m[2];
    for(const m of html.matchAll(/<select name="([^"]+)">(.+?)<\/select>/g))d[m[1]]=m[2].match(/value="([^"]+)" selected/)[1];
    const r=lab.solve(id,d);
    assert.doesNotMatch(r.html,/NaN|undefined|Infinity/);
    assert.ok(r.answers.length>0&&r.answers.every(a=>Number.isFinite(a.value)),id);
    if(d.direction)assert.doesNotMatch(lab.solve(id,{...d,direction:'back'}).html,/NaN|undefined|Infinity/);
  }
});
test('Все 12 режимов ЛЗП дают разные варианты, обратная задача имеет одно решение',()=>{
  const src=read('lzp.html');
  const rng=Object.create(Math);let seed=2026;
  rng.random=()=>((seed=seed*16807%2147483647)/2147483647);
  const generators=runInNewContext(src.slice(src.indexOf('function norm('),src.indexOf('var state ='))+
    'var state={flight:"mixed"};'+src.slice(src.indexOf('function genClassic('),src.indexOf('var MODE_INFO'))+';GENERATORS',{Math:rng});
  assert.equal(Object.keys(generators).length,12);
  for(const [k,make] of Object.entries(generators))for(let i=0;i<100;i++){
    const task=make(),choices=task.ans.map(a=>a.t);
    assert.equal(new Set(choices).size,choices.length,k);
    assert.ok(task.ans.some(a=>a.k===task.correct));
    if(k==='reverse'){
      const [m,c,pos]=task.params.map(p=>p.v);
      const to=task.q.includes('на РС');
      const valid=task.ans.filter(a=>{
        const err=G.wrap(parseInt(m)+parseInt(c)+(to?0:180)-parseInt(a.t))*(to?1:-1);
        return (err>0?'Слева':err<0?'Справа':'На ЛЗП')===pos;
      });
      assert.equal(valid.length,1);assert.equal(valid[0].k,task.correct);
    }
    if(k==='wind'){
      const [mk,v,wind]=task.params.map(p=>p.v),[dir,u]=wind.match(/\d+/g).map(Number);
      const r=Math.PI/180;
      const east=parseInt(v)*Math.sin(parseInt(mk)*r)+u*Math.sin(dir*r);
      const north=parseInt(v)*Math.cos(parseInt(mk)*r)+u*Math.cos(dir*r);
      const correct=task.ans.find(a=>a.k===task.correct);
      near(parseInt(correct.t),G.wrap(Math.atan2(east,north)/r-parseInt(mk)),.501);
    }
  }
});
test('Сервер отдаёт все модули и вложенные тренажёры',async t=>{
  const server=startApp({});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  for(const file of ['subjects.css','gion.js','gion-lab.js','gion-theory.js','geodesy.js','exam.js','globe.svg','gion-test.html','lzp.html']){
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/'+file);
    assert.equal(res.status,200,file);
    assert.equal((await res.text())===read(file),true,file);
  }
});
