// Учебные модели ГИОН. Все публичные углы в градусах, длины на сфере в км, XYZ в метрах.
(function(root){
'use strict';
const {sin,cos,atan2,asin,acos,abs,sqrt,hypot,PI}=Math, rad=PI/180, tiny=1e-11;
const wrap=x=>((x+180)%360+360)%360-180, bearing=x=>((x%360)+360)%360;
const clamp=x=>Math.min(1,Math.max(-1,x));
function number(x,min=-Infinity,max=Infinity){
  const s=String(x).trim().replace('−','-').replace(',','.');
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)||!(+s>=min&&+s<=max)||!Number.isFinite(+s))
    throw Error('Проверьте число'+(Number.isFinite(min)&&Number.isFinite(max)?' в пределах от '+min+' до '+max:'')+'.');
  return +s;
}
function angle(x,axis='lat'){
  const str=String(x).trim().toUpperCase().replace(/−/g,'-').replaceAll(',','.');
  const suffix=str.match(/(?:[NSEWЮЗ]|[СЮ]\.?\s*Ш\.?|[ВЗ]\.?\s*Д\.?|[СВ])$/u)?.[0]||'';
  if(suffix&&!(axis==='lat'?/[NSСЮ]/:axis==='lon'?/[EWВЗ]/:/$^/).test(suffix))throw Error('Полушарие не соответствует координате.');
  const body=str.slice(0,str.length-suffix.length).trim();
  const match=body.match(/^([+-]?)(\d+(?:\.\d+)?)(?:[°º:\s]+(\d+(?:\.\d+)?)(?:[′'’:\s]+(\d+(?:\.\d+)?)\s*[″"]?)?\s*[′'’]?)?\s*[°º]?$/);
  if(!match)throw Error('Пример записи угла — 59° 56′ 19″ или 59,93861.');
  const [,sign,d,m,s]=match, value=+d+(+m||0)/60+(+s||0)/3600;
  if(+m>=60||+s>=60||(m&&d.includes('.'))||(s&&m.includes('.'))||value>(axis==='lat'?90:axis==='lon'?180:360))
    throw Error('Проверьте градусы. Минуты и секунды должны быть меньше 60.');
  const neg=/[SWЮЗ]/.test(suffix);
  if(sign&&suffix&&(neg!==(sign==='-')))throw Error('Знак противоречит полушарию.');
  return (neg||sign==='-'?-1:1)*value;
}
function dms(x){
  const units=Math.round(abs(x)*360000);
  return (x<0?'−':'')+Math.floor(units/360000)+'° '+Math.floor(units/6000%60)+'′ '+(units%6000/100).toFixed(2)+'″';
}
const phi=B=>B-0.143814*sin(2*B*rad);
function latitude(p){
  let b=p;
  for(let i=0;i<6;i++)b+=p-phi(b);
  return b;
}
const point=(p,l)=>[cos(p*rad)*cos(l*rad),cos(p*rad)*sin(l*rad),sin(p*rad)];
const dot=(a,b)=>a.reduce((r,x,i)=>r+x*b[i],0);
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
const unit=v=>v.map(x=>x/hypot(...v));
const arc=(a,b)=>atan2(hypot(...cross(a,b)),dot(a,b));
function course(a,b){
  const [x,y]=a;
  if(hypot(x,y)<tiny)return null;
  const east=unit([-y,x,0]), north=cross(a,east);
  return bearing(atan2(dot(b,east),dot(b,north))/rad);
}
function route({b1,l1,b2,l2,reduced=true,radius=6372.9,longitude=0}){
  const p1=reduced?phi(b1):b1, p2=reduced?phi(b2):b2;
  const a=point(p1,l1), b=point(p2,l2), sigma=arc(a,b);
  const out={p1,p2,delta:wrap(l2-l1),sigma,cosine:dot(a,b),km:sigma*radius};
  if(sigma<tiny||PI-sigma<tiny)return {...out,issue:sigma<tiny?'Точки совпадают. Направление не определено.':'Точки противоположны. Кратчайшая дуга не единственна.'};
  const normal=unit(cross(a,b)), tangent=cross(normal,a);
  const describe=v=>{
    const p=atan2(v[2],hypot(v[0],v[1]))/rad;
    return {p,b:reduced?latitude(p):p,l:hypot(v[0],v[1])<tiny?null:atan2(v[1],v[0])/rad,
      on:abs(arc(a,v)+arc(v,b)-sigma)<1e-9,km:arc(a,v)*radius};
  };
  const interpolate=f=>describe(a.map((x,i)=>x*cos(f*sigma)+tangent[i]*sin(f*sigma)));
  const start=course(a,b),reverse=course(b,a),end=reverse===null?null:bearing(reverse+180);
  const convergence=start===null||end===null?null:wrap(end-start);
  const vertices=[];
  if(hypot(normal[0],normal[1])>tiny){
    const north=unit(cross(normal,cross([0,0,1],normal)));
    vertices.push(describe(north),describe(north.map(x=>-x)));
  }
  let cut=null;
  if(abs(normal[2])>tiny){
    const p=Math.atan(-(normal[0]*cos(longitude*rad)+normal[1]*sin(longitude*rad))/normal[2])/rad;
    cut=describe(point(p,longitude));
  }
  return {...out,start,reverse,end,convergence,vertices,cut,points:[.25,.5,.75].map(interpolate),interpolate};
}
const axes={sk:[6378245,298.3],pz:[6378136,298.25784],wgs:[6378137,298.257223563]};
function shape(system){
  const [a,inv]=axes[system],f=1/inv;
  return {a,e2:f*(2-f)};
}
function cartesian(B,L,H,system){
  const {a,e2}=shape(system), b=B*rad,l=L*rad,N=a/sqrt(1-e2*sin(b)**2);
  return {N,xyz:[(N+H)*cos(b)*cos(l),(N+H)*cos(b)*sin(l),(N*(1-e2)+H)*sin(b)]};
}
function geodetic([x,y,z],system){
  const {a,e2}=shape(system), p=hypot(x,y);
  if(hypot(p,z)<a/2)throw Error('Нужны геоцентрические координаты в метрах вблизи поверхности Земли.');
  let b=atan2(z,p*(1-e2));
  for(let i=0;i<10;i++){
    const N=a/sqrt(1-e2*sin(b)**2);
    b=atan2(z+e2*N*sin(b),p);
  }
  return {B:b/rad,L:p<1e-8?null:atan2(y,x)/rad,H:p*cos(b)+z*sin(b)-a*sqrt(1-e2*sin(b)**2)};
}
// СК-95 → ПЗ-90.11, повороты системы координат. Обратная матрица через векторные произведения строк.
function transform(B,L,H,inverse=false){
  const [from,to]=inverse?['pz','sk']:['sk','pz'];
  const {xyz,N}=cartesian(B,L,H,from);
  const [i,j,k]=[-.00230,.00354,-.13421].map(x=>x*rad/3600), shift=[24.457,-130.784,-81.538],scale=1-.228e-6;
  const mat=[[1,k,-j],[-k,1,i],[j,-i,1]];
  let dest;
  if(!inverse)dest=mat.map((row,n)=>shift[n]+scale*dot(row,xyz));
  else{
    const rhs=xyz.map((v,n)=>(v-shift[n])/scale);
    const cols=mat.map((_,n)=>cross(mat[(n+1)%3],mat[(n+2)%3]));
    dest=rhs.map((_,n)=>dot(cols.map(c=>c[n]),rhs)/dot(mat[0],cols[0]));
  }
  return {xyz,N,dest,...geodetic(dest,to)};
}
function midnight(date){
  const ms=Date.parse(date+'T00:00:00Z');
  if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==date||+date.slice(0,4)<1900||+date.slice(0,4)>2100)
    throw Error('Нужна корректная дата с 1900 по 2100 год.');
  return ms;
}
function minutes(clock){
  const m=/^([01]?\d|2[0-3]):([0-5]\d)$/.exec(clock.trim());
  if(!m)throw Error('Введите время от 00:00 до 23:59.');
  return 60*+m[1]+ +m[2];
}
function city(date,time,lon,zone,tz){
  const utc=minutes(time),ms=midnight(date)+utc*60000, standard=utc+60*zone;
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(ms);
  const v=Object.fromEntries(parts.map(({type,value})=>[type,+value]));
  const offset=(Date.UTC(v.year,v.month-1,v.day,v.hour,v.minute)-ms)/60000;
  return {utc,standard,decree:standard+60,solar:utc+lon*4,offset,local:utc+offset};
}
// NOAA General Solar Position Calculations, суточное приближение для полудня.
// В обозначениях курса η = среднее время минус истинное, знак обратен NOAA.
function sun(date){
  const ms=midnight(date),y=new Date(ms).getUTCFullYear(), first=Date.UTC(y,0);
  const g=2*PI*(ms-first)/(Date.UTC(y+1,0)-first);
  const eta=-229.18*(.000075+.001868*cos(g)-.032077*sin(g)-.014615*cos(2*g)-.040849*sin(2*g));
  const decl=(.006918-.399912*cos(g)+.070257*sin(g)-.006758*cos(2*g)+.000907*sin(2*g)-.002697*cos(3*g)+.00148*sin(3*g))/rad;
  return {eta,decl};
}
function light({lat,lon,height=0,decl,eta}){
  const noon=720-4*lon+eta, dip=1.77*sqrt(height)/60;
  const values=[['Истинный горизонт',0],['Видимый восход и заход',-51/60-dip],['Гражданские сумерки',-6],['Навигационные сумерки',-12],['Астрономические сумерки',-18]];
  const rows=values.map(([label,h])=>{
    const u=sin(h*rad)-sin(lat*rad)*sin(decl*rad), v=cos(lat*rad)*cos(decl*rad);
    const c=v<tiny?null:u/v;
    if(v<tiny||abs(c)>1+tiny)return {label,h,c,state:abs(u)<tiny?'На пороге весь день':u<0?'Весь день выше порога':'Весь день ниже порога'};
    const t=acos(clamp(c))/rad;
    return {label,h,c,t,am:noon-4*t,pm:noon+4*t};
  });
  return {noon,dip,rows};
}
const api={number,angle,dms,phi,latitude,route,axes,cartesian,geodetic,transform,wrap,city,minutes,midnight,sun,light};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.Geo=api;
})(globalThis);
