import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import nl from './nl10.js';

const {modes,parse,solve,readings}=nl;
function near(a,b){
  assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-6,String(a)+' ≠ '+String(b));
}
test('НЛ-10 · у всех примеров координаты визирки и индекса на рабочей части',()=>{
  for(const [kind,[,,data]] of Object.entries(modes)){
    const steps=solve(kind,data);
    for(const f of steps){
      assert.ok(f.cursor>=0&&f.cursor<=3&&Number.isFinite(f.slide),kind);
      assert.ok(f.origin===null||f.origin>=0&&f.origin<=3);
      const current=readings(f.cursor,f.slide);
      for(const row of f.scales)assert.ok(Number.isFinite(current[row-1]),kind+' · '+row);
      assert.doesNotMatch(f.guide+f.result,/undefined|NaN|Infinity/);
    }
  }
});

test('НЛ-10 · шкалы 1 и 2 решают три обратные задачи, считывание под визиркой',()=>{
  for(const [kind,values,result] of [
    ['distance',[240,30],120],['time',[120,240],30],['speed',[120,30],240],
    ['multiply',[25,4],100],['divide',[100,25],4],['convert',[50],180]
  ]){
    const [frame]=solve(kind,values);
    near(frame.value,result);
    near(readings(frame.cursor,frame.slide)[kind==='time'?1:0],result);
  }
  const [frame]=solve('distance',[240,'1,5']);
  const [w,t]=readings(frame.origin,frame.slide);
  near(w,240);near(t,60);near(frame.value,6);
  assert.match(solve('time',[6,240])[0].result,/1 мин 30 с/);
  assert.match(solve('distance',[240,30],true)[0].result,/120 км/);
  const converted=nl.switchUnits('wind',['240','40','60'],true);
  assert.deepEqual(converted,['444,48','74,08','60']);
  assert.deepEqual(nl.switchUnits('wind',converted,false),['240','40','60']);
});

test('НЛ-10 · против 90° синусов стоят 45° тангенсов, под числом — его корень',()=>{
  const [s,c,t]=solve('trig',[100,30]);
  near(s.value,50);near(c.value,Math.sqrt(3)*50);near(t.value,100/Math.sqrt(3));
  const v=readings(s.origin,s.slide);
  near(v[2],90);near(v[3],45);near(v[4],100);near(v[5],10);
  near(readings(c.cursor,c.slide)[2],60);
  near(readings(t.cursor,t.slide)[3],30);
  near(solve('root',[225])[0].value,15);
});

test('НЛ-10 · продольный и боковой ветер, штиль и знаки',()=>{
  near(solve('wind',[200,40,0])[0].value,240);
  near(solve('wind',[200,40,180])[0].value,160);
  near(solve('wind',[200,0,45])[0].value,200);
  const [left,w]=solve('wind',[200,40,270]);
  near(left.value,-Math.asin(.2)*180/Math.PI);near(w.value,Math.sqrt(200**2-40**2));
  near(solve('wind',[200,40,90])[0].value,-left.value);
  near(solve('correction',[150,146,-2,30,60])[0].value,-3);
});

test('НЛ-10 · данные из задач на ветер, курс и набор совпадают с ключами',()=>{
  const document={querySelector:()=>({style:{},addEventListener(){}}),getElementById:()=>({}),addEventListener(){}};
  let seed=365;
  const math=Object.create(Math);
  math.random=()=>((seed=seed*16807%2147483647)/2147483647);
  const context=createContext({document,window:{},Math:math,localStorage:{getItem:()=>null}});
  runInContext(readFileSync(new URL('study.js',import.meta.url),'utf8'),context);
  const generators=runInContext('[gen0,gen1,gen3]',context);
  for(const generate of generators)for(let i=0;i<100;i++){
    const task=generate();
    if(!task)continue;
    const {nl:{kind,values},f}=task;
    const steps=solve(kind,values);
    const answer=kind==='wind'?f:kind==='correction'?[f[1]]:f.slice(1);
    assert.equal(steps.length,answer.length);
    steps.forEach((v,i)=>near(v.value,answer[i][1]));
  }
});

test('НЛ-10 · обработка десятичной запятой и некорректных данных',()=>{
  near(parse('−2,5'),-2.5);
  for(const bad of ['','1e50','5 град','+','0.,3'])assert.throws(()=>parse(bad));
  for(const [kind,args] of [['divide',[1,0]],['time',[1,-3]],['trig',[25,90]],
    ['wind',[25,30,90]],['wind',[100,1,1]],['climb',[755,80,150,100,120]]])
    assert.throws(()=>solve(kind,args));
});
