// Координата на корпусе — десятичный логарифм числа. Движок смещает шкалы 2–4 на одну и ту же величину.
(() => {
  const deg=Math.PI/180, log=Math.log10;
  const sin=a=>Math.sin(a*deg), tan=a=>Math.tan(a*deg);
  const round=(n,p=2)=>Number(n.toFixed(p)).toLocaleString('ru-RU',{useGrouping:false,maximumFractionDigits:p});
  const fmt=n=>round(n,Math.abs(n)<0.1?5:3);
  const wrap=a=>((a%360)+360)%360;
  const signed=a=>wrap(a+180)-180;
  const modes={
    distance:['Путь S',['W, уз','t, мин'],[240,30]],
    time:['Время пути t',['S, нм','W, уз'],[120,240]],
    speed:['Скорость W',['S, нм','t, мин'],[120,30]],
    wind:['Ветер · УС и W',['Vи, уз','U, уз','УВ, °'],[240,40,60]],
    correction:['Поправка курса',['ЗМПУ, °','МК, °','УС, °','Sпр, нм','Sост, нм'],[150,154,2,30,60]],
    climb:['Набор высоты',['p, мм рт. ст.','Нэш, м','Нотх, м','Vв, м/мин','W, уз'],[750,3000,70,300,200]],
    multiply:['Умножение',['Число A','Число B'],[25,4]],
    divide:['Деление',['Число A','Число B'],[100,25]],
    trig:['Синус, косинус, тангенс',['Число C','Угол α, °'],[100,30]],
    root:['Квадратный корень',['Число A'],[225]],
    convert:['Перевод м/с в км/ч',['V, м/с'],[50]]
  };
  function check(condition,message){
    if(!condition)throw Error(message);
  }
  function parse(value){
    const text=String(value).trim().replace('−','-').replace(',','.');
    check(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)&&Math.abs(Number(text))<=100000,'Заполните все поля числами до 100 000. Можно использовать десятичную запятую.');
    return Number(text);
  }
  function positive(...values){
    check(values.every(v=>v>0),'Расстояние, скорость, время и множители должны быть больше нуля.');
  }
  function switchUnits(kind,data,toMetric){
    return data.map((s,i)=>{
      if(!/уз|нм/.test(modes[kind][1][i])||!String(s).trim())return s;
      try{return round(parse(s)*(toMetric?1.852:1/1.852),6)}
      catch{return s}
    });
  }
  // Перенос запятой сразу для двух отсчётов одной шкалы сохраняет их отношение.
  function factor(a,b){
    const left=Math.ceil(-log(Math.min(a,b))-1e-10);
    const right=Math.floor(3-log(Math.max(a,b))+1e-10);
    check(left<=right,'Значения не помещаются на одной шкале. Измените единицы или порядок чисел.');
    return 10**Math.max(left,Math.min(0,right));
  }
  function readings(cursor,slide){
    const x=10**cursor, y=10**(cursor-slide);
    const fixed=x>=1-1e-7&&x<=1000+1e-7;
    const moving=y>=1-1e-7&&y<=1000+1e-7;
    return [fixed?x:null,moving?y:null,
      y>=100*sin(0.5)-1e-7&&y<=100+1e-7?Math.asin(Math.min(1,y/100))/deg:null,
      y>=100*tan(0.5)-1e-7&&y<=100*tan(85)+1e-7?Math.atan(y/100)/deg:null,
      fixed?x:null,fixed?Math.sqrt(x):null];
  }
  function ratio(a,b,c,read=1){
    positive(a,b,c);
    const n=a*c/b, m=factor(a,n), k=factor(b,c);
    const mark=(v,t)=>fmt(v*t)+(t===1?'':' ('+fmt(v)+' × '+fmt(t)+')');
    let guide='Совместите '+mark(b,k)+' на шкале 2 с '+mark(a,m)+' на шкале 1. ';
    guide+=read===1?'Подведите визирку к '+mark(c,k)+' на шкале 2. Считайте '+mark(n,m)+' на шкале 1.':
      'Подведите визирку к '+mark(n,m)+' на шкале 1. Считайте '+mark(c,k)+' на шкале 2.';
    return {slide:log(a*m)-log(b*k),origin:log(a*m),cursor:log(n*m),guide,scales:[1,2],value:read===1?n:c};
  }
  function minutes(t){
    const s=Math.round(t*60);
    return round(t)+' мин'+(s%60?' ('+Math.floor(s/60)+' мин '+s%60+' с)':'');
  }
  function solve(kind,input,metric=false){
    check(Object.hasOwn(modes,kind)&&input.length===modes[kind][2].length,'Проверьте параметры расчёта.');
    const [a,b,c,d,e]=input.map(parse);
    const speedUnit=metric?' км/ч':' уз',distUnit=metric?' км':' нм';
    const step=(title,result,frame,note='')=>({...frame,title,result,guide:note+frame.guide});
    const route=(w,t)=>step('Путь','S = '+round(w*t/60)+distUnit,ratio(w,60,t),'S = W × t / 60. ');
    switch(kind){
      case 'distance':return [route(a,b)];
      case 'time':{
        positive(a,b);
        const t=60*a/b;
        return [step('Время','t = '+minutes(t),ratio(b,60,t,2),'t = 60 × S / W. ')];
      }
      case 'speed':return [step('Скорость','W = '+round(a*60/b)+speedUnit,ratio(a,b,60),'W = S × 60 / t. ')];
      case 'convert':return [step('Скорость','V = '+round(a*3.6)+' км/ч',ratio(a,10,36),'V в км/ч = V в м/с × 3,6. ')];
      case 'multiply':case 'divide':{
        positive(a,b);
        const mul=kind==='multiply';
        const frame=mul?ratio(a,10,10*b):ratio(a,10*b,10);
        return [step('Числа',fmt(a)+(mul?' × ':' / ')+fmt(b)+' = '+fmt(frame.value),frame)];
      }
      case 'root':{
        check(a>=1&&a<=1000,'Введите число от 1 до 1000.');
        return [step('Корень','√'+fmt(a)+' = '+fmt(Math.sqrt(a)),{
          scales:[5,6],slide:0,origin:null,cursor:log(a),value:Math.sqrt(a),
          guide:'Визирку на '+fmt(a)+' по шкале 5. На шкале 6 считайте корень.'
        })];
      }
      case 'trig':{
        positive(a);
        check(b>=0.5&&b<=85,'Для сравнения функций введите угол от 0,5° до 85°.');
        return [['sin',b,sin(b),3],['cos',90-b,sin(90-b),3],['tg',b,tan(b),4]].map(([fn,angle,f,scale])=>{
          const value=a*f, m=factor(a,value);
          return step(fn,fmt(a)+' × '+fn+' '+fmt(b)+'° = '+fmt(value),{
            origin:log(a*m),slide:log(a*m/100),cursor:log(value*m),value,scales:[scale,5],
            guide:'Совместите 90° шкалы 3 с '+fmt(a*m)+' шкалы 5. Визирку на '+fmt(angle)+'° по шкале '+scale+
              '. Считайте '+fmt(value*m)+' на шкале 5.'+(m===1?'':' Для результата разделите отсчёт на '+fmt(m)+'.')
          });
        });
      }
      case 'correction':{
        positive(d,e);
        check(a>=0&&a<=360&&b>=0&&b<=360&&Math.abs(c)<=90,'Углы пути и курса задаются от 0° до 360°, снос от −90° до 90°.');
        const bu=signed(b+c-a),dp=bu*d/e,course=wrap(b-bu-dp);
        const frame=bu?ratio(Math.abs(bu),e,d):{scales:[],origin:null,slide:0,cursor:1.5,guide:'При БУ = 0 поправка равна нулю. На логарифмической шкале нуля нет.'};
        frame.value=dp;
        return [step('Поправка','ДП = '+round(dp)+'°',frame,'БУ = МК + УС − ЗМПУ = '+round(bu)+'°. ДП = БУ × Sпр / Sост. МК ППМ = '+round(course)+'°. '+
          (bu<0?'Считайте модуль и верните знак минус. ':''))];
      }
      case 'climb':{
        positive(a,b,d,e);
        check(c>=0&&a<=900,'Проверьте давление в мм рт. ст. и высоту отхода.');
        const bar=(760-a)*11, h=b-bar-c;
        check(h>0,'Высота набора должна быть положительной.');
        const t=h/d;
        return [step('Время набора','t = '+minutes(t),ratio(h/10,d,10),
          'По условию Нбар = (760 − p) × 11 = '+round(bar)+' м. Ннаб = '+round(h)+' м. Делим Ннаб на Vв. На шкале 1 берём Ннаб / 10. '),route(e,t)];
      }
      case 'wind':{
        positive(a);
        check(b>=0&&b<a,'Для этой задачи скорость ветра должна быть от нуля до значения меньше Vи.');
        check(Math.abs(c)<=360,'Укажите угол ветра от −360° до 360°.');
        const angle=Math.abs(signed(c));
        if(!b||angle===0||angle===180){
          const w=a+(angle===180?-b:b),m=factor(a,w);
          return [step('Скорость','УС = 0° · W = '+round(w)+speedUnit,{
            origin:null,slide:0,cursor:log(w*m),value:w,scales:[5],
            guide:'Боковой составляющей нет. '+(!b?'Штиль. W = Vи.':angle===0?'Попутный ветер. W = Vи + U.':'Встречный ветер. W = Vи − U.')+' Шкала синусов не требуется.'
          })];
        }
        const us=Math.asin(b*sin(angle)/a)/deg, drift=us*Math.sign(signed(c)),sum=angle+us;
        const w=a*sin(sum)/sin(angle);
        check(us>=0.5&&sum<=179.5,'Угол у края шкалы, снос или дополнение до 180° меньше 0,5°. Используйте формулу в решении.');
        const m=factor(Math.min(a,b,w),Math.max(a,b,w));
        const frame={origin:log(a*m),slide:log(a*m/(100*sin(angle))),scales:[3,5]};
        const guide='Совместите '+round(angle)+'° на шкале 3 с '+fmt(a*m)+' на шкале 5. ';
        return [
          step('Угол сноса','УС = '+round(drift)+'°',{...frame,cursor:log(b*m),value:drift,
            guide:guide+'Установите визирку на U = '+fmt(b*m)+' по шкале 5. Считайте острый угол по шкале 3.'+(drift<0?' Ветер переносит влево, снос отрицательный.':'')}),
          step('Скорость','W = '+round(w)+speedUnit,{...frame,cursor:log(w*m),value:w,
            guide:guide+'Визирку на |УВ| + |УС| = '+round(sum)+'° по шкале 3. Считайте '+fmt(w*m)+' по шкале 5.'+(m===1?'':' Для результата разделите отсчёт на '+fmt(m)+'.')})
        ];
      }
    }
  }
  const api={modes,parse,solve,readings,round,log,sin,tan,switchUnits};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else window.AeroRule=api;
})();
