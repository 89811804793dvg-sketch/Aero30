(function(){
'use strict';
const G=window.Geo;
const names={length:'Длина ортодромии',flight:'Элементы полёта',units:'Градусы, минуты и секунды',xyz:'B, L, H ↔ X, Y, Z',datum:'СК-95 ↔ ПЗ-90.11',city:'Время города',light:'Естественное освещение'};
const hints=['Центральный угол и путь на сфере','Путевые углы, вертексы, схождение меридианов и точки пути','Десятичные градусы и радианы','Геодезические и геоцентрические координаты','Переход между системами по семи параметрам','Декретное, поясное, солнечное и местное время','Восход, заход и границы трёх видов сумерек'];
const titles={sk:'СК-95',pz:'ПЗ-90.11',wgs:'WGS-84'};
const cities=[
 ['Санкт-Петербург','Europe/Moscow',30.314111,2],['Москва','Europe/Moscow',37.617,2],['Калининград','Europe/Kaliningrad',20.5,1],
 ['Екатеринбург','Asia/Yekaterinburg',60.6,4],['Новосибирск','Asia/Novosibirsk',82.92,6],['Иркутск','Asia/Irkutsk',104.3,7],
 ['Владивосток','Asia/Vladivostok',131.88,9],['Лондон','Europe/London',-.128,0],['Нью-Йорк','America/New_York',-74.006,-5],
 ['Вашингтон','America/New_York',-77.037,-5],['Дели','Asia/Kolkata',77.21,5],['Токио','Asia/Tokyo',139.69,9],['Сидней','Australia/Sydney',151.21,10]
];
const routes=[
 ['Санкт-Петербург → Вашингтон',59.938611,30.314111,38.895,-77.036667,0],
 ['Москва → Владивосток',55.7558,37.6173,43.1155,131.8855,90],
 ['Переход через 180°',48,165,52,-163,180],
 ['Сидней → Сантьяго',-33.8688,151.2093,-33.4489,-70.6693,-145],
 ['Лондон → Токио',51.5074,-.1278,35.6762,139.6503,70]
];
const points=[[61.63653889,50.83635556,0],[59.938611,30.314111,12],[-33.8688,151.2093,25],[45,90,1200]];
const suns=[
 ['Санкт-Петербург',59.9386,30.3141,'2026-06-21',3],['Матавери · пример из пособия',-27.165,-109.422,'2026-08-13',-6],
 ['Мурманск',68.97,33.08,'2026-12-21',3],['Москва',55.7558,37.6173,'2026-09-23',3],['Тромсё',69.65,18.96,'2026-06-21',2]
];
const field=(key,label,value,type='text')=>`<label>${label}<input required name="${key}" type="${type}" value="${esc(value)}" autocomplete="off"></label>`;
const select=(key,label,options,value)=>`<label>${label}<select name="${key}">${Object.entries(options).map(([v,name])=>`<option value="${v}" ${String(value)===v?'selected':''}>${esc(name)}</option>`).join('')}</select></label>`;
const note=s=>`<p class="mut full">${s}</p>`;
const f=(v,n=4)=>v==null?'не определено':Number(v.toFixed(n)).toString().replace('.',',');
const deg=(v,n=6)=>v==null?'не определено':f(v,n)+'°';
const xyzText=arr=>arr.map(x=>f(x,3)).join(' / ')+' м';
const ll=p=>`φ = ${deg(p.p)}, λ = ${deg(p.l)}`;
const ans=(label,value,tol,kind='number')=>({label,value,tol,kind});
const time=(x)=>{
  const m=Math.round(x), d=Math.floor(m/1440);
  return new Date(m*60000).toISOString().slice(11,16)+(d?(d>0?' (+1 сут.)':' (−1 сут.)'):'');
};
const step=(name,s)=>`<h3>${name}</h3><p>${s}</p>`;
const table=(cols,rows)=>`<div class="lab-table"><table><thead><tr>${cols.map(c=>'<th>'+c+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
const angleHint=note('Широты и долготы вводите в градусах, например 59,93861 или 59° 56′ 19″ N. Юг и запад — со знаком минус или буквами S, W.');
const coords=([b,l,h])=>field('b','Широта B',b)+field('l','Долгота L',l)+field('h','Высота H, м',h);
const pos=d=>[G.angle(d.b),G.angle(d.l,'lon'),G.number(d.h,-12000,10000000)];
function form(id,idx){
  const pt=points[idx%points.length];
  if(id==='flight'||id==='length'){
    const [city,b1,l1,b2,l2,l]=routes[idx%routes.length];
    return note('Пример · '+city)+select('model','Исходные координаты',{k:'B, L · Каврайский',s:'φ, λ · Сфера'},'k')+field('r','Радиус R, км',6372.9)+
      field('b1','Широта начала',b1)+field('l1','Долгота начала',l1)+field('b2','Широта конца',b2)+field('l2','Долгота конца',l2)+
      (id==='flight'?field('mer','Меридиан для точки, °',l):'')+angleHint;
  }
  if(id==='units')return select('axis','Координата',{lat:'Широта',lon:'Долгота'},'lat')+field('value','Угол',['61°38′11.54″','59,938611','27°09′54″ S','45°30′'][idx%4])+angleHint;
  if(id==='datum')return select('direction','Направление',{forward:'СК-95 → ПЗ-90.11',back:'ПЗ-90.11 → СК-95'},'forward')+coords(pt)+angleHint;
  if(id==='xyz'){
    const [x,y,z]=G.cartesian(...pt,'wgs').xyz;
    return select('system','Эллипсоид',titles,'wgs')+select('direction','Направление',{forward:'B, L, H → X, Y, Z',back:'X, Y, Z → B, L, H'},'forward')+
      '<div class="fields full" data-condition="direction:forward">'+coords(pt)+angleHint+'</div>'+
      '<div class="fields full" data-condition="direction:back">'+['X','Y','Z'].map((l,i)=>field(l,l+', м',[x,y,z][i].toFixed(3))).join('')+'</div>';
  }
  if(id==='city'){
    const i=[0,5,8,10,7,12][idx%6],c=cities[i];
    return select('place','Город',cities.map(c=>c[0]),i)+field('date','Дата по UTC',idx%2?'2026-07-14':'2026-01-15','date')+
      field('utc','Время UTC',['22:30','19:45','02:15','23:05'][idx%4],'time')+
      field('zone','Учебный пояс N, ч',c[3])+field('lon','Долгота, °',c[2])+
      note('Номер пояса в примере условный, округлён по долготе. Для задачи преподавателя задайте свой N. Декретное время считается по историческому правилу курса, городские часы — по базе часовых поясов устройства.');
  }
  const [name,lat,lon,date,offset]=suns[idx%suns.length];
  return note('Пример · '+name)+field('date','Дата солнечных суток',date,'date')+
    field('offset','Местное смещение UTC, ч',offset)+field('lat','Широта φ',lat)+field('lon','Долгота λ',lon)+
    field('height','Высота над горизонтом моря, м',0)+select('method','Склонение и уравнение времени',{auto:'Оценить по дате',manual:'Задать по таблице'},idx%suns.length===1?'manual':'auto')+
    '<div class="fields full" data-condition="method:manual">'+field('decl','Склонение δ, °',14.7)+field('eta','η = среднее − истинное, мин',5.8)+'</div>'+angleHint;
}
function chart(o){
  if(o.issue||o.points.some(p=>p.l===null)||Math.abs(o.delta)>179.9999)return '';
  const pts=Array.from({length:61},(_,i)=>o.interpolate(i/60));
  const l0=pts[0].l;
  if(l0===null||pts.at(-1).l===null)return '';
  const low=Math.min(...pts.map(p=>p.p)), high=Math.max(...pts.map(p=>p.p));
  const x=p=>o.delta===0?180:35+290*G.wrap(p.l-l0)/o.delta;
  const y=p=>high-low<1e-8?80:122-88*(p.p-low)/(high-low);
  const mark=(p,label)=>`<circle cx="${x(p)}" cy="${y(p)}" r="4" fill="currentColor"/><text x="${x(p)}" y="${y(p)-12}">${label}</text>`;
  if(Math.abs(o.delta)<1e-6)return '';
  const vertex=o.vertices.find(p=>p.on&&p.km>o.km*.08&&p.km<o.km*.92);
  return `<figure class="path-figure"><svg viewBox="0 0 360 150" role="img" aria-label="Широта вдоль дуги от начала к концу"><path d="M35 32H325M35 77H325M35 122H325" stroke="currentColor" opacity=".14" stroke-dasharray="4 4"/>
    <polyline points="${pts.map(p=>[x(p),y(p)].join(',')).join(' ')}" fill="none" stroke="var(--green)" stroke-width="2.6"/>
    ${mark(pts[0],'А')}${mark(pts[60],'Б')}${vertex?mark(vertex,'Вертекс'):''}</svg>
    <figcaption>Схема по долготе от А к Б · север сверху · без масштаба</figcaption></figure>`;
}
function routeSolution(d,full){
  const b1=G.angle(d.b1),l1=G.angle(d.l1,'lon'),b2=G.angle(d.b2),l2=G.angle(d.l2,'lon');
  const reduced=d.model==='k',radius=G.number(d.r,1,100000),longitude=full?G.angle(d.mer,'lon'):0;
  const o=G.route({b1,l1,b2,l2,reduced,radius,longitude});
  let html=step('1. Широты на сфере',(reduced?'φ = B − 0,143814° · sin(2B). ':'Используем заданные сферические широты. ')+
      `φ₁ = ${deg(o.p1)}, φ₂ = ${deg(o.p2)}. Короткая разность λ₂ − λ₁ = ${deg(o.delta)}.`)+
    step('2. Центральный угол','cos σ = sin φ₁ sin φ₂ + cos φ₁ cos φ₂ cos Δλ = '+f(o.cosine,10)+'. Для устойчивости на малых дугах берём atan2 длины векторного произведения и скалярного произведения единичных радиусов. σ = '+f(o.sigma,10)+' рад = '+deg(o.sigma*180/Math.PI)+'.')+
    step('3. Длина','S = R · σ = '+f(radius)+' · '+f(o.sigma,9)+' ≈ <strong>'+f(o.km,3)+' км</strong>. Это '+f(o.km/1.852,2)+' морских миль.');
  const answers=[ans('Длина S, км',o.km,.5)];
  if(!full)answers.unshift(ans('Угол σ, рад',o.sigma,.0001));
  if(o.issue||!full)return {answers,html:html+(o.issue?note(o.issue):''),ref:'п. 4.1–4.4 · слайды 93–102'};
  const parts=[['Начальный ПУ, °',o.start],['Конечный ПУ, °',o.end],['Схождение, °',o.convergence]];
  parts.forEach(([label,v])=>{if(v!==null)answers.push(ans(label,v,.05,'bearing'))});
  html+=chart(o)+step('4. Путевые углы',`y = sin Δλ · cos φ₂, x = cos φ₁ sin φ₂ − sin φ₁ cos φ₂ cos Δλ. Начальный β₁ = atan2(y, x) = <b>${deg(o.start)}</b> по часовой стрелке от севера. Поменяем точки местами, обратный угол β₂₁ = ${deg(o.reverse)}. Направление движения в конце β₂ = β₂₁ + 180° по модулю 360° = <b>${deg(o.end)}</b>.`)+
    step('5. Схождение меридианов',o.convergence===null?'В полюсе местный меридиан не определён.':'γ = β₂ − β₁ по кратчайшему повороту = <b>'+deg(o.convergence)+'</b>. Положительный знак означает поворот вправо.');
  if(o.vertices.length){
    const v=o.vertices[0];
    answers.push(ans('Северный вертекс φ, °',v.p,.05,'lat'));
    if(v.l!==null)answers.push(ans('Его долгота λ, °',v.l,.05,'lon'));
    html+=step('6. Оба вертекса','Единичная нормаль n к большому кругу направлена по A × Б. Проецируем северный полюс k на плоскость круга и нормируем k − n(n·k). Южный вертекс диаметрально противоположен северному.')+
      o.vertices.map((v,i)=>`<p><b>${i?'Южный':'Северный'}</b> · ${ll(v)}. ${v.on?'На участке, S от А = '+f(v.km,2)+' км.':'Вне короткой дуги.'}</p>`).join('');
  }else html+=step('6. Вертексы','Дуга идёт по экватору, все её широты равны нулю. Отдельных вертексов нет.');
  html+=step('7. Промежуточные точки','Для доли пути u единичный радиус точки равен [A sin((1 − u)σ) + Б sin(uσ)] / sin σ. Из него находим широту и долготу. '+(reduced?'B восстанавливаем из φ последовательными приближениями.':''))+
    table(['От А','S, км','φ','λ',...(reduced?['B']:[])],o.points.map((p,i)=>[(i+1)*25+'%',f(p.km,2),deg(p.p),deg(p.l),...(reduced?[deg(p.b)]:[])]));
  answers.push(ans('Широта φ на ½ пути, °',o.points[1].p,.05,'lat'));
  if(o.cut?.on)answers.push(ans('Широта φ на меридиане, °',o.cut.p,.05,'lat'));
  html+=step('8. Заданный меридиан',o.cut?'Из уравнения плоскости большого круга n·r = 0 получаем tg φ = −(nₓ cos λ + nᵧ sin λ)/n_z. При λ = '+deg(longitude)+' получаем φ = '+deg(o.cut.p)+(reduced?', B = '+deg(o.cut.b):'')+'. '+(o.cut.on?'На маршруте, от А '+f(o.cut.km,2)+' км.':'Пересечение лежит на продолжении дуги, вне маршрута.'):'Маршрут вдоль меридиана. Вне полюсов отдельную точку по долготе однозначно определить нельзя.');
  if(Math.abs(b1-59.938611)<.00001&&Math.abs(l2+77.036667)<.00001&&reduced)html+=note('Контроль к слайдам 105–107. Для расчёта использована геометрия большого круга. Долготы вертексов различаются на 180°, а широта промежуточной точки не может превышать широту северного вертекса. В числах слайдов есть расхождения.');
  return {html,answers,ref:'п. 4.4–4.6 · слайды 93–107'};
}
function coordSolution(d,id){
  if(id==='units'){
    const a=G.angle(d.value,d.axis),r=a*Math.PI/180;
    return {answers:[ans('Десятичные градусы',a,.00001),ans('Радианы',r,.00001)],
      html:step('1. Соберите угол','Знак относится к сумме D + M/60 + S/3600. Получается '+deg(a,8)+' = '+G.dms(a)+'.')+step('2. Переведите в радианы',f(a,8)+' · π/180 = '+f(r,9)+' рад. В обратную сторону умножьте на 180/π, дробные части последовательно умножайте на 60.'),ref:'4.3 · слайды 63–64'};
  }
  const transfer=id==='datum',back=d.direction==='back';
  const src=transfer?(back?'pz':'sk'):d.system, dst=transfer?(back?'sk':'pz'):src;
  const [a,inv]=G.axes[src];
  const ref=transfer?'3.13 · слайды 63–74':'3.1, 3.3 · слайды 63–74';
  let html=step('1. Эллипсоид '+titles[src],`a = ${a} м, 1/f = ${f(inv,9)}, e² = 2f − f² = ${f(2/inv-1/inv**2,11)}.`);
  let result,initial;
  if(!transfer&&back){
    const xyz=['X','Y','Z'].map(k=>G.number(d[k],-2e7,2e7));
    result=G.geodetic(xyz,src);
  }else{
    initial=pos(d);
    const {N,xyz}=G.cartesian(...initial,src);
    html+=step('2. Геоцентрические координаты',`N = a/√(1 − e² sin²B) = ${f(N,3)} м.<br>X = (N + H) cos B cos L<br>Y = (N + H) cos B sin L<br>Z = [N(1 − e²) + H] sin B<br><b>X / Y / Z = ${xyzText(xyz)}</b>`);
    if(!transfer)return {html,answers:xyz.map((v,i)=>ans('XYZ'[i]+', м',v,.5)),ref};
    result=G.transform(...initial,back);
    html+=step('3. Семь параметров',`В направлении СК-95 → ПЗ-90.11 перенос T = (24,457 / −130,784 / −81,538) м. Повороты осей (i, j, k) = (−0,00230 / +0,00354 / −0,13421)″, для расчёта умножаем на π/648000. Масштаб m = 1 − 0,228·10⁻⁶.`)+
      `<p>M·r = (X + kY − jZ, −kX + Y + iZ, jX − iY + Z). ${back?'В обратном направлении находим M⁻¹·(r − T)/m.':'Новые координаты равны T + m·M·r.'}</p><p><b>${titles[dst]} · ${xyzText(result.dest)}</b></p>`;
  }
  const {B,L,H}=result;
  html+=step((transfer?'4':'2')+'. Переход к '+titles[dst],`p = √(X² + Y²), L = atan2(Y, X). Начинаем с B₀ = atan2(Z, p(1 − e²)). Повторяем B = atan2(Z + e² N sin B, p), пересчитывая N на эллипсоиде с a = ${G.axes[dst][0]} м и 1/f = ${f(G.axes[dst][1],9)}. Затем H = p cos B + Z sin B − a√(1 − e² sin²B).`)+
    `<p><b>B = ${deg(B,8)}</b> · ${G.dms(B)}<br><b>L = ${deg(L,8)}</b> ${L===null?'(полюс)':'· '+G.dms(L)}<br><b>H = ${f(H,3)} м</b></p>`;
  if(transfer){
    html+=`<p>ΔB = ${f((B-initial[0])*3600,3)}″${L===null||Math.abs(initial[0])===90?'':', ΔL = '+f(G.wrap(L-initial[1])*3600,3)+'″'}. ΔH = ${f(H-initial[2],3)} м.</p>`+
      note('Принято соглашение о повороте системы координат. <a target="_blank" rel="noopener" href="https://racurs.ru/downloads/documentation/gost_r_32453-2017.pdf#page=15">ГОСТ 32453-2017</a> · <a target="_blank" rel="noopener" href="https://proj.org/en/stable/operations/transformations/helmert.html">Преобразование Гельмерта</a>');
  }
  return {html,answers:[ans('Широта B, °',B,.00001,'lat'),...(L===null?[]:[ans('Долгота L, °',L,.00001,'lon')]),ans('Высота H, м',H,.5)],ref};
}
function timeSolution(d){
  const [,tz]=cities[d.place],lon=G.angle(d.lon,'lon'),n=G.number(d.zone,-12,14);
  const c=G.city(d.date,d.utc,lon,n,tz);
  const date=t=>new Date(G.midnight(d.date)+Math.round(t)*60000).toISOString().slice(0,10).split('-').reverse().join('.');
  const line=(name,v)=>[name,time(v),date(v)];
  return {ref:'6.6–6.7 · с. 201–214, слайды 159–161',answers:[['Поясное',c.standard],['Декретное',c.decree],['Среднее солнечное',c.solar],['Часы города',c.local]].map(([label,v])=>ans(label+', чч:мм',v,1,'time')),
    html:step('1. Пояс и декретный час',`Время пояса Tп = UTC + N = ${time(c.utc)} + (${f(n)}) ч = ${time(c.standard)}. По историческому условию Tд = Tп + 1 ч = ${time(c.decree)}.`)+
      step('2. Местное среднее солнечное',`1° соответствует 4 минутам. Tм = UTC + 4λ = ${time(c.utc)} + (${f(4*lon,2)}) мин = ${time(c.solar)} после округления.`)+
      step('3. Показание часов города',`Для зоны ${tz} фактическое смещение на выбранный момент по <a href="https://www.iana.org/time-zones" target="_blank" rel="noopener">базе IANA</a> устройства составляет ${f(c.offset/60)} ч. Декретный час повторно не прибавляем.`)+
      table(['Отсчёт','Время','Дата'],[line('UTC',c.utc),line('Поясное',c.standard),line('Декретное',c.decree),line('Солнечное',c.solar),line('Город',c.local)])};
}
function lightSolution(d){
  const lat=G.angle(d.lat),lon=G.angle(d.lon,'lon'),height=G.number(d.height,0,20000),delta=G.number(d.offset,-12,14)*60;
  const auto=d.method==='auto';
  const approx=G.sun(d.date);
  const {decl,eta}=auto?approx:{decl:G.number(d.decl,-24,24),eta:G.number(d.eta,-30,30)};
  const {rows,noon,dip}=G.light({lat,lon,height,decl,eta});
  const visible=rows[1],civil=rows[2];
  const answers=[ans('Полдень UTC, чч:мм',noon,2,'time')];
  for(const [name,r] of [['Восход / заход',visible],['Гражданские сумерки',civil]]){
    if(!r.state)answers.push(ans(name+' · утро UTC',r.am,2,'time'),ans(name+' · вечер UTC',r.pm,2,'time'));
  }
  const event=(v)=>time(v)+'<br><small>'+time(v+delta)+'</small>';
  const html=step('1. Солнечный полдень',`${auto?'Суточное приближение по дате из <a href="https://gml.noaa.gov/grad/solcalc/solareqns.PDF" target="_blank" rel="noopener">формул NOAA</a>, знак η принят по пособию.':'Используем введённые табличные величины.'} δ = ${deg(decl,3)}, η = ${f(eta,2)} мин. В минутах UTC полдень = 720 − 4λ + η = ${f(noon,2)} мин, то есть <strong>${time(noon)}</strong>.`)+
    step('2. Высота центра Солнца',`Для видимого восхода и захода h = −(16′ + 35′ + 1,77′·√H) = ${deg(visible.h,4)}. Понижение горизонта ${f(60*dip,2)}′ учтено только для видимого края. Границы сумерек отсчитываются от истинного горизонта.`)+
    step('3. Часовой угол',`cos t = (sin h − sin φ sin δ) / (cos φ cos δ). Для видимого края ${visible.c===null?'в полюсе высота постоянна':'cos t = '+f(visible.c,6)}. ${visible.state?visible.state+'.':'t = '+deg(visible.t,3)+'. Вычтем и прибавим '+f(4*visible.t,2)+' мин к полудню.'} Если модуль косинуса больше единицы, пересечения нет.`)+
    note('Верхняя строка — UTC, нижняя — местное время по введённому смещению. Смена суток указана относительно выбранной даты. У сумерек даны начало утром и конец вечером.')+
    table(['Событие','Утро','Вечер'],rows.map(r=>[r.label+'<br><small>'+deg(r.h,3)+'</small>',...(r.state?[r.state,'—']:[event(r.am),event(r.pm)])]))+
    note('Оценка для учебных задач. При полярных условиях, вблизи касания горизонта и при меняющейся рефракции результат особенно чувствителен к исходным данным.');
  return {html,answers,ref:'6.8 · с. 215–221, слайды 162–174'};
}
function solve(id,d){
  if(id==='length'||id==='flight')return routeSolution(d,id==='flight');
  if(id==='city')return timeSolution(d);
  if(id==='light')return lightSolution(d);
  return coordSolution(d,id);
}
function grade(answer,input){
  const {kind,value,tol}=answer;
  let err;
  if(kind==='time')err=Math.abs(((G.minutes(input)-Math.round(value))%1440+2160)%1440-720);
  else if(kind==='bearing'||kind==='lon')err=Math.abs(G.wrap(G.angle(input,kind)-value));
  else err=Math.abs((kind==='lat'?G.angle(input):G.number(input))-value);
  return err<=tol+1e-10;
}
function start(id,idx=0){
  if(!Object.hasOwn(names,id))return;
  const root=$('#g-work');
  root.innerHTML=`<h1>${names[id]}</h1>
    <div class="line"><strong>Условие</strong><button class="text-btn" id="another">Другая задача ↻</button></div>
    <form id="parameters" class="box fields">${form(id,idx)}</form>
    <form id="try" class="box" novalidate><h2>Ваш ответ</h2><div class="fields" id="expected"></div>
      <p class="mut" id="guidance"></p><p role="status" id="verdict"></p>
      <div class="lab-buttons"><button class="pri" id="check">Проверить</button><button type="button" id="reveal" aria-expanded="false">Показать решение</button></div>
    </form>
    <div class="box" hidden id="solution"></div><p class="mut">Только для подготовки к занятиям. Для реальных полётов расчёты непригодны.</p>`;
  const params=$('#parameters'),fields=$('#expected'),status=$('#verdict'),solution=$('#solution'),button=$('#reveal');
  let result;
  function show(visible){
    solution.hidden=!visible;
    button.textContent=visible?'Скрыть решение':'Показать решение';
    button.setAttribute('aria-expanded',String(visible));
    if(visible)solution.scrollIntoView({block:'start'});
  }
  function update(e){
    if(e?.target.name==='place'){
      const c=cities[e.target.value];
      params.elements.lon.value=c[2];params.elements.zone.value=c[3];
    }
    for(const group of params.querySelectorAll('[data-condition]')){
      const [key,v]=group.dataset.condition.split(':');
      group.hidden=params.elements[key].value!==v;
      group.querySelectorAll('input').forEach(el=>el.disabled=group.hidden);
    }
    result=null;show(false);solution.innerHTML='';status.textContent='';status.className='';fields.innerHTML='';
    try{
      result=solve(id,Object.fromEntries(new FormData(params)));
      fields.innerHTML=result.answers.map(({label,tol,kind},i)=>`<label>${label}<input autocomplete="off" name="ans${i}" placeholder="${kind==='time'?'чч:мм':'± '+f(tol,6)}"><small aria-live="polite"></small></label>`).join('');
      $('#guidance').textContent='Можно заполнить только часть полей. '+(['city','light'].includes(id)?'Вводите время по 24-часовой шкале без даты. Допуск ±'+(id==='light'?2:1)+' мин.':'Допуск указан в каждом поле.');
      solution.innerHTML='<h2>Решение</h2>'+result.html+note('ГИОН · '+result.ref);
    }catch(error){
      status.className='fail';status.textContent=error.message;$('#guidance').textContent='';
    }
    button.disabled=$('#check').disabled=!result;
  }
  params.onsubmit=e=>e.preventDefault();
  params.oninput=update;
  $('#try').oninput=e=>{
    if(e.target.nextElementSibling)e.target.nextElementSibling.textContent='';
    status.textContent='';
  };
  $('#try').onsubmit=e=>{
    e.preventDefault();if(!result)return;
    let attempted=0,correct=0;
    result.answers.forEach((a,i)=>{
      const input=e.target.elements['ans'+i],reply=input.nextElementSibling;
      reply.textContent='';
      if(!input.value.trim())return;
      attempted++;
      try{
        const ok=grade(a,input.value);
        if(ok)correct++;
        reply.className=ok?'ok':'fail';reply.textContent=ok?'Верно':'Проверьте значение';
      }catch(err){reply.className='fail';reply.textContent=err.message}
    });
    status.className=attempted&&correct===attempted?'ok':'';
    status.textContent=attempted?'Верно '+correct+' из '+attempted+' введённых ответов.':'Введите хотя бы один ответ или откройте решение.';
  };
  button.onclick=()=>show(solution.hidden);
  $('#another').onclick=()=>{start(id,idx+1);window.scrollTo(0,0)};
  update();
}
function init(){
  $('#lab-cards').innerHTML=Object.entries(names).map(([id,name],i)=>`<button data-lab="${id}" class="card"><span class="tile-title">${name}</span><span class="sub">${hints[i]}</span></button>`).join('');
}
window.GionLab={init,start,names,grade,solve,form};
})();
