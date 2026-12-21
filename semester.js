(() => {
'use strict';
const S=window.SUBJECTS, quiz=window.TRAINER, P=window.Practice;
const homes={it:'Информатика',history:'История России',geometry:'НГ и ИГ'};
const courses={it:['it','bank'],history:['history'],geometry:['ng','ig']};
const groups={
 it:['Технологии и ИИ','Программы и ОС','Прикладные средства','Поиск и ассистенты','Защита информации','Интернет','Текст и таблицы'],
 bank:['Документы и единицы информации','Память и накопители','Ввод, вывод и печать','Устройство процессора','Файлы и операционная система','Word и печать','Ввод и правка','Форматирование и объекты','Данные, формулы и Excel'],
 history:['История как наука','Древность и происхождение славян','Русь и самостоятельные земли','Формирование единого государства','XVI век и Смутное время','XVII век','Пётр I и дворцовые перевороты','Вторая половина XVIII века','Александр I и Николай I','Реформы и контрреформы','Россия на рубеже веков'],
 ng:['Основы проецирования','Плоскость и прямая','Поверхности и сечения','Метрические задачи'],
 ig:['Оформление и виды','Разрезы и сечения','Аксонометрия','Резьба и соединения','Документация и эскизы'],
 quiz:quiz.groups
};
const ends={it:[6,11,15,20,26,34,52],bank:[12,35,56,71,94,118,156,197,244],history:[5,9,17,20,27,31,36,40,47,54,60],ng:[8,19,27,30],ig:[4,13,15,22,30]};
const labels={it:'ИТ и ИИ',bank:'Информатика · 244 вопроса',history:'История России',ng:'Начертательная геометрия',ig:'Инженерная графика',quiz:'Разбор теста'};
const owner=k=>k==='history'?'history':['ng','ig'].includes(k)?'geometry':'it';
const books={it:S.it,bank:S.bank,history:S.history,ng:S.geometry.slice(0,30),ig:S.geometry.slice(30),quiz:quiz.items};
const readSet=name=>new Set(Array.isArray(load(name))?load(name):[]);
const done=readSet('sem_done'),saved=readSet('sem_saved'),solved=readSet('sem_solved');
const wrong=readSet('sem_missed'),passed=readSet('sem_passed');
const idOf=(k,i)=>k+'-'+(i+1);
const rows={};
let current='it',filter='',area=-1,view='all',number=0,trail=[],returnTo='catalog',scroll=0;
let branch=0,variant=1,task=0,plateReturn='practice',plateY=0;
let topic=-1,size=10,quizState=null;
const button=(what,caption,cls='',disabled=false)=>`<button data-course="${esc(what)}" class="${cls}"${disabled?' disabled':''}>${esc(caption)}</button>`;
const option=(id,txt,selected)=>`<option value="${id}"${id===selected?' selected':''}>${esc(txt)}</option>`;
const card=(action,caption,sub)=>`<button class="card" data-course="${action}"><span class="tile-title">${esc(caption)}</span><span class="sub">${esc(sub)}</span><span class="forward" aria-hidden="true">→</span></button>`;
const count=k=>rows[k].filter(row=>done.has(row.id)).length;
const complete=k=>count(k)+' из '+rows[k].length;
const page=(id,html)=>{$('#scr-'+id).innerHTML=html};
function buildIndex(){
 for(const [k,list] of Object.entries(books)){
   rows[k]=list.map((line,i)=>{
     const g=k==='quiz'?line[0]:ends[k].findIndex(x=>i<x);
     const title=k==='quiz'?line[1]:line[0];
     const code=k==='it'?(g+1)+'.'+(i+1-(ends.it[g-1]||0)):String(i+1);
     return {id:idOf(k,i),i,title,g,code,index:plain(line.flat().join(' '))};
   });
 }
}
function refresh(){
 for(const [home,keys] of Object.entries(courses)){
  const read=keys.reduce((sum,k)=>sum+count(k),0);
  const total=keys.reduce((sum,k)=>sum+books[k].length,0);
  $('#'+home+'-status').textContent=read?'Изучено '+read+' из '+total:total+' вопросов';
  $('#'+home+'-bar').value=read;
 }
}
function landing(id){
 const last=load('sem_last_'+id);
 const keys=courses[id],total=keys.reduce((n,k)=>n+rows[k].length,0);
 const n=keys.reduce((n,k)=>n+count(k),0);
 const recent=keys.includes(last?.[0])&&rows[last[0]][last[1]];
 let contents='';
 if(id==='it')contents=`<div class="practice-banner"><small>Тренажёр · ИТ и ИИ</small><h2>Проверить знания</h2><p>215 заданий по 8 темам. Выберите один или несколько ответов и получите объяснение.</p>
   <div class="tools">${button('train','К тренировке →','pri')}${button('book:quiz','Все разборы')}</div></div>
   <h2>Теория</h2><div class="grid two">${card('book:it','ИТ и ИИ',complete('it')+' · 7 разделов')+card('book:bank','Банк вопросов',complete('bank')+' · от байта до Excel')}</div>`;
 if(id==='history')contents=`<div class="grid two">${card('book:history','Все вопросы','60 разборов к зачёту')+card('oral:history','Устный зачёт','Случайный вопрос со скрытым ответом')}</div>
  <h2 class="sem-heading">Темы по порядку</h2>${groups.history.map((g,i)=>`<button class="sem-row" data-course="book:history:${i}"><span>${(ends.history[i-1]||0)+1}–${ends.history[i]}</span><b>${g}</b><span>→</span></button>`).join('')}`;
 if(id==='geometry'){
  const recentTask=load('sem_practice');
  const [t,v]=validPlate(...(Array.isArray(recentTask)?recentTask:[]))?recentTask:[0,1];
  contents=`<h2 class="sem-heading">Теория</h2><div class="grid two">${card('book:ng',labels.ng,complete('ng')+' · проекции, сечения и расстояния')+card('book:ig',labels.ig,complete('ig')+' · чертежи, разрезы и резьба')}</div>
    <h2 class="sem-heading">Практика</h2><div class="grid two">${card('work:0','Сборник задач','12 задач на каждом из 30 листов')+card('work:1','Инженерная графика','6 заданий · разбор по вариантам')}</div>
    ${recentTask?.length?button('plate:'+t+':'+v,'Продолжить · '+P.taskNo(t)+' · вариант '+v,'row'):''}`;
 }
 page(id,`<div class="eyebrow">1 семестр · изучено ${n} из ${total}</div><h1>${id==='geometry'?labels.ng+' и инженерная графика':homes[id]}</h1>
   ${recent?button('read:'+recent.id,'Продолжить · '+recent.code+' · '+recent.title,'row resume'):''}${contents}`);
}
function row(k,r){
 return `<button class="sem-row" data-course="read:${r.id}"><span>${r.code}</span><b>${esc(r.title)}</b><span aria-label="${done.has(r.id)?'Изучено':'Открыть'}">${saved.has(r.id)?'★':done.has(r.id)?'✓':'→'}</span></button>`;
}
function matches(r,q){
 return !q||(/^№?\s*\d+(\.\d+)?$/.test(q)?[String(r.i+1),r.code].includes(q.replace(/^№?\s*/,'')):r.index.includes(q));
}
function list(){
 const q=plain(filter);
 const hits=rows[current].filter(r=>(area<0||r.g===area)&&matches(r,q)&&(view==='all'||(view==='star'?saved.has(r.id):!done.has(r.id))));
 const n=hits.length;
 let group=-1;
 const html=hits.map(r=>{
   const title=group===r.g||area>=0?'':`<h2 class="sem-heading">${esc(groups[current][r.g])}</h2>`;
   group=r.g;
   return title+row(current,r);
 }).join('');
 $('#sem-hits').innerHTML=`<div class="line"><small>Найдено ${n} из ${books[current].length}</small>${n&&current!=='quiz'?button('random','Случайный вопрос','text-btn'):''}</div>`+(html||'<p class="mut">Нет подходящих вопросов.</p>'+button('book:'+current,'Сбросить фильтры'));
}
function catalog(){
 page('catalog',`<div class="eyebrow">Изучено ${complete(current)}</div><h1>${labels[current]}</h1>
  <input id="sem-q" aria-label="Поиск по вопросам и ответам" type="search" value="${esc(filter)}" placeholder="Номер, термин или часть ответа">
  <select id="sem-area" aria-label="Раздел">${option(-1,'Все темы',area)+groups[current].map((s,i)=>option(i,s,area)).join('')}</select>
  <div class="tools">${[['all','Все'],['new','Не изучены'],['star','★ Избранное']].map(([key,title])=>button('view:'+key,title,view===key?'on':'')).join('')}</div>
  <div id="sem-hits"></div>`);
 $('#sem-q').oninput=e=>{filter=e.target.value;list()};
 $('#sem-area').onchange=e=>{area=Number(e.target.value);list()};
 list();
}
function selectBook(k,g=-1){
 current=k;area=g;filter='';view='all';showScreen('catalog');
}
function openRow(k,i,hidden=false,direct=false){
 if(!rows[k]?.[i])return;
 if(active!=='answer'||direct){
   returnTo=direct?'catalog':active;
   scroll=direct?0:window.scrollY;
   if(active==='catalog'&&!direct)trail=[...$('#sem-hits').querySelectorAll('[data-course^="read:"]')].map(e=>Number(e.dataset.course.split('-').at(-1))-1);
   else{trail=rows[k].map(r=>r.i);filter='';view='all';area=-1}
 }
 current=k;number=i;
 if(k!=='quiz')put('sem_last_'+owner(k),[k,i]);
 showScreen('answer');
 answer(hidden);
}
const refs={
 byte:['NIST · двоичные единицы','https://pml.nist.gov/cuu/Units/binary.html'],
 word:['Microsoft · сочетания клавиш в Word','https://support.microsoft.com/ru-ru/accessibility/word/keyboard-shortcuts-in-word'],
 names:['Microsoft · имена в формулах Excel','https://support.microsoft.com/en-us/excel/names-in-formulas'],
 links:['LibreOffice · относительные и абсолютные ссылки','https://help.libreoffice.org/latest/ru/text/scalc/guide/relativ_absolut_ref.html?DbPAR=CALC'],
 single:['Microsoft · типы Visual Basic','https://learn.microsoft.com/en-us/dotnet/visual-basic/reference/language-specification/types'],
 tcp:['IETF · TCP','https://datatracker.ietf.org/doc/html/rfc9293'],
 udp:['IETF · UDP','https://datatracker.ietf.org/doc/rfc768/'],
 mfa:['CISA · многофакторная аутентификация','https://www.cisa.gov/sites/default/files/2024-09/Secure-Our-World-MFA-Tip-Sheet.pdf#page=1']
};
function sources(k,i){
 let used=[];
 if(k==='bank'){
  if([8,9,215].includes(i))used=['byte'];
  if(i===202)used=['single'];
  if([203,217,221,229].includes(i))used=['names'];
  if([198,238].includes(i))used=['links'];
  if((i<=7&&i!==4)||i>=97&&i<=197)used=['word'];
 }
 if(k==='it'){
   if(i===5)used=['tcp','udp'];
   if([26,34].includes(i))used=['mfa'];
   if(i===45)used=['links'];
 }
 return used.map(key=>`<a target="_blank" rel="noopener noreferrer" href="${refs[key][1]}">${refs[key][0]} ↗</a>`).join(' ');
}
function explanation(item){
 const [,,choices,keys,why]=item;
 return `<h3>${keys.length>1?'Правильные ответы':'Правильный ответ'}</h3>
   ${keys.map(k=>`<p>${esc(choices[k])}</p>`).join('')}<h3 class="sem-heading">Объяснение</h3><p>${esc(why)}</p>`;
}
function answer(hidden){
 const k=current,i=number,{id,title,code,g}=rows[k][i],line=books[k][i];
 const j=trail.indexOf(i),history=k==='history',graphics=k==='ig'||k==='ng';
 const body=k==='quiz'?explanation(line):
  `<h2>${history?esc(line[1]):graphics?'Основной принцип':k==='it'?'Ответ':'Короткий ответ'}</h2><p>${esc(line[history?2:1])}</p>
   <h3 class="sem-heading">${history?'События и последствия':graphics?'Применение на чертеже':k==='it'?'Пример':'Почему так'}</h3><p>${esc(line[history?3:2])}</p>
   ${history||graphics?'<div class="verify"><h3>Проверьте себя</h3>'+esc(line.at(-1))+'</div>':''}
   ${sources(k,i+1)}`;
 page('answer',`<div class="eyebrow">${labels[k]} · ${code} · ${esc(groups[k][g])}</div><h1>${esc(title)}</h1>
  <div class="tools">${button('save',saved.has(id)?'★ В избранном':'☆ В избранное')+button('mark',done.has(id)?'✓ Изучено':'Отметить изученным',done.has(id)?'on':'')}</div>
  ${hidden?'<p class="mut">Сформулируйте ответ своими словами, затем сверьтесь с разбором.</p>'+button('reveal','Показать ответ','pri'):''}
  <article class="box reading" id="sem-explanation"${hidden?' hidden':''}>
   ${body}
   ${k==='quiz'?button('single:'+i,'Решить задание','row'):''}
   ${graphics?button('work:'+(k==='ig'?1:0),'Перейти к практике →','row'):''}
  </article>
  <div class="tools">${button('prev','← Назад','',j<=0)+button('next','Следующий →','pri',j===trail.length-1)+(k!=='quiz'?button('random','Случайный вопрос'):'')}</div>
  ${button('book:'+k,'Ко всем вопросам','text-btn')}`);
}
function validPlate(t,v){return Number.isInteger(t)&&Number.isInteger(v)&&t>=0&&t<18&&v>=1&&v<=30}
function variantNav(){
 return `<div class="variant">${button('variant:-1','←','',variant===1)}<select class="sem-variant" aria-label="Номер варианта">
  ${Array.from({length:30},(_,i)=>option(i+1,'Вариант № '+(i+1),variant)).join('')}</select>${button('variant:1','→','',variant===30)}</div>`;
}
function changeVariant(v){
 if(v<1||v>30)return;
 variant=v;put('sem_variant',[v]);
 if(active==='plate'){plate();window.scrollTo(0,0)}else practice();
}
function practice(){
 const start=branch?12:0,end=branch?18:12;
 const done=P.names.slice(start,end).filter((_,i)=>solved.has(P.key(start+i,variant))).length;
 page('practice',`<h1>Практика</h1>
  <div class="tools">${button('branch:0','Начертательная геометрия',branch?'':'on')+button('branch:1','Инженерная графика',branch?'on':'')}</div>
  ${variantNav()}<p class="mut">Выполнено ${done} из ${end-start} · ${branch?'Методические указания':'Сборник задач'}</p>
  ${P.names.slice(start,end).map((name,i)=>`<button class="sem-row" data-course="plate:${start+i}:${variant}"><span>${i+1}</span><b>${name}</b><span>${solved.has(P.key(start+i,variant))?'✓':'→'}</span></button>`).join('')}`);
 $('#scr-practice .sem-variant').onchange=e=>changeVariant(+e.target.value);
}
function openPlate(t,v,direct=false){
 if(!validPlate(t,v))return;
 if(active!=='plate'||direct){
   plateReturn=direct?'practice':active;
   plateY=direct?0:window.scrollY;
 }
 branch=t>=12?1:0;task=t;variant=v;
 put('sem_variant',[v]);showScreen('plate');
}
function plate(){
 const item=P.lookup(task,variant);
 put('sem_practice',[task,variant]);
 const id=P.key(task,variant);
 page('plate',`<div class="eyebrow">${branch?labels.ig:labels.ng} · задание ${task%12+1}</div><h1>${P.names[task]}</h1>${variantNav()}
   <select id="sem-task" aria-label="Перейти к заданию">${P.names.map((name,i)=>option(i,P.title(i),task)).join('')}</select>
   ${item.warning?`<div class="verify">${esc(item.warning)}</div>`:''}
   <h2 class="sem-heading">${esc(item.intro)}</h2>
   ${item.file?`<div class="drawing-frame"><canvas id="sem-sheet" aria-label="Чертёж варианта ${variant}, ${P.title(task)}" role="img"></canvas></div>
    <div class="tools figure-actions">${button('zoom','Увеличить')}${item.bounds||item.half!=null?button('full','Весь лист'):''}
    <a target="_blank" rel="noopener" href="plates/${item.file}">Оригинал ↗</a></div>`:''}
   <article class="box reading"><h2>Разбор варианта № ${variant}</h2>${item.body}</article>
   <div class="tools">${button('solve',solved.has(id)?'✓ Выполнено':'Отметить выполненным',solved.has(id)?'on':'pri')}
    ${button('work:'+branch,'К списку заданий')}</div>`);
 $('#scr-plate .sem-variant').onchange=e=>changeVariant(+e.target.value);
 $('#sem-task').onchange=e=>openPlate(+e.target.value,variant);
 if(item.file){
  const canvas=$('#sem-sheet');
  P.draw(item,canvas);
  const zoom=$('[data-course="zoom"]');
  zoom.onclick=()=>{const on=canvas.classList.toggle('zoom');zoom.textContent=on?'Уменьшить':'Увеличить'};
  const full=$('[data-course="full"]');
  let all=false;
  if(full)full.onclick=()=>{
    all=!all;
    full.textContent=all?'К заданию':'Весь лист';canvas.classList.remove('zoom');zoom.textContent='Увеличить';
    P.draw(item,canvas,all);
  };
 }
}

function shuffle(input){
 const a=input.slice();
 for(let i=a.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [a[i],a[j]]=[a[j],a[i]];
 }
 return a;
}
function isCorrect(item,answers){
 const key=item[3];
 return answers.length===key.length&&key.every(k=>answers.includes(k));
}
function trainer(){
 const n=quiz.items.length;
 page('trainer',`<div class="eyebrow">Информатика · ИТ и ИИ</div><h1>Тренажёр</h1>
   <div class="tools">${button('book:quiz','Все разборы · '+n)}${button('mistakes','Мои ошибки · '+wrong.size,'',!wrong.size)}</div>
   <section class="practice-banner"><small>Верно решено ${passed.size} из ${n}</small>
   ${quizState?.at<quizState?.ids?.length?button('resume','Продолжить · '+(quizState.at+1)+' из '+quizState.ids.length,'row'):''}
   <label>Тема<select id="sem-topic">${option(-1,'Все темы',topic)+quiz.groups.map((s,i)=>option(i,s,topic)).join('')}</select></label>
   <label>Вопросов за тренировку<select id="sem-size">${[5,10,20,0].map(n=>option(n,n||'Все доступные',size)).join('')}</select></label>
   <p class="mut" id="sem-available"></p>${button('start','Начать заново','pri')}</section>
   <p class="mut">В некоторых заданиях нужно выбрать несколько ответов. Балл засчитывается за точное совпадение. Ошибки остаются в подборке, пока вы не ответите верно.</p>`);
 const sync=()=>{
   topic=Number($('#sem-topic').value);size=Number($('#sem-size').value);
   const count=available().length;
   $('#sem-available').textContent='В тренировке '+Math.min(size||count,count)+' из '+count+'. Порядок случайный.';
   $('[data-course="start"]').textContent=quizState?.at<quizState?.ids?.length?'Начать новую тренировку':'Начать тренировку';
 };
 $('#sem-topic').onchange=sync;$('#sem-size').onchange=sync;sync();
}
const available=()=>rows.quiz.filter(r=>topic===-1||r.g===topic).map(r=>r.i);
function begin(ids){
 if(!ids.length)return;
 quizState={ids,at:0,missed:[],picked:[],order:[],revealed:false};
 advance();showScreen('session');
}
function advance(){
 const state=quizState,item=quiz.items[state.ids[state.at]];
 state.picked=[];state.revealed=false;
 state.order=item?shuffle(item[2].map((_,i)=>i)):[];
 put('sem_session',state);
}
function session(){
 const state=quizState,{ids,at,order,picked,revealed,missed}=state;
 if(at===ids.length){
  page('session',`<div class="eyebrow">Тренировка завершена</div><h1>Правильно ${ids.length-missed.length} из ${ids.length}</h1>
    <div class="tools">${missed.length?button('repeat','Повторить ошибки','pri'):''}${button('again','Пройти ещё раз')}${button('train','К тренажёру')}</div>
    ${missed.length?'<h2 class="sem-heading">Разобрать ошибки</h2>'+missed.map(i=>row('quiz',rows.quiz[i])).join(''):'<p>Все ответы верны.</p>'}`);
  return;
 }
 const i=ids[at],item=quiz.items[i],[g,q,options,keys]=item;
 const multi=keys.length>1,correct=isCorrect(item,picked);
 page('session',`<div class="line"><small>Вопрос ${at+1} из ${ids.length}</small><small>Верно ${at+Number(revealed)-missed.length}</small></div>
   <progress class="bar" max="${ids.length}" value="${at+Number(revealed)}"></progress>
   <div class="eyebrow">${esc(quiz.groups[g])} · № ${i+1}</div><h1>${esc(q)}</h1>
   <p class="mut" id="how-many">${multi?'Выберите несколько ответов':'Выберите один ответ'}</p>
   <div class="picks" role="group" aria-labelledby="how-many">${order.map(k=>{
    const yes=picked.includes(k),right=keys.includes(k);
    const cls=revealed?(right?'correct':yes?'error':''):yes?'on':'';
    return `<button data-course="pick:${k}" aria-pressed="${yes}" class="row ${cls}" ${revealed?'disabled':''}><span class="mark ${multi?'multi':''}">${revealed?(right?'✓':yes?'×':''):yes?'✓':''}</span><span>${esc(options[k])}</span></button>`;
   }).join('')}</div>
   ${revealed?`<section class="box" aria-live="polite"><h2 class="${correct?'good-answer':'bad-answer'}">${correct?'Верно':'Есть ошибка'}</h2>${explanation(item)}</section>
   ${button('advance',at===ids.length-1?'Показать результат':'Следующий вопрос →','pri')}`:button('check','Проверить','pri',!picked.length)}`);
}
function choose(k){
 const state=quizState,item=quiz.items[state.ids[state.at]];
 if(state.revealed||!item?.[2][k])return;
 if(item[3].length===1)state.picked=[k];
 else if(state.picked.includes(k))state.picked=state.picked.filter(x=>x!==k);
 else state.picked.push(k);
 put('sem_session',state);
 document.querySelectorAll('#scr-session [data-course^="pick:"]').forEach(el=>{
  const selected=state.picked.includes(Number(el.dataset.course.split(':')[1]));
  el.setAttribute('aria-pressed',String(selected));el.classList.toggle('on',selected);
  el.querySelector('.mark').textContent=selected?'✓':'';
 });
 $('[data-course="check"]').disabled=!state.picked.length;
}
function check(){
 const s=quizState,i=s.ids[s.at];
 if(s.revealed||!s.picked.length)return;
 if(isCorrect(quiz.items[i],s.picked)){passed.add(i);wrong.delete(i)}
 else{wrong.add(i);passed.delete(i);s.missed.push(i)}
 s.revealed=true;
 put('sem_missed',[...wrong]);put('sem_passed',[...passed]);put('sem_session',s);
 session();
 $('#scr-session .box').scrollIntoView({block:'nearest'});
}
function toggle(set,name,id){
 if(set.has(id))set.delete(id);else set.add(id);
 put(name,[...set]);return set.has(id);
}
function handle(event){
 const b=event.target.closest('[data-course]');
 if(!b||b.disabled)return;
 const [cmd,arg,extra]=b.dataset.course.split(':'),k=+arg,id=idOf(current,number);
 switch(cmd){
  case 'book':selectBook(arg,extra===undefined?-1:+extra);break;
  case 'hits':current=arg;area=-1;filter=$('#find').value;view='all';showScreen('catalog');break;
  case 'view':view=arg;catalog();break;
  case 'read':{const [key,index]=arg.split('-');openRow(key,+index-1);break}
  case 'oral':openRow(arg,Math.floor(Math.random()*books[arg].length),true);break;
  case 'random':{
    const ids=active==='catalog'?[...$('#sem-hits').querySelectorAll('[data-course^="read:"]')].map(e=>Number(e.dataset.course.split('-')[1])-1):trail;
    const pool=active==='answer'&&ids.length>1?ids.filter(i=>i!==number):ids;
    openRow(current,pool[Math.floor(Math.random()*pool.length)],true);break;
  }
  case 'reveal':$('#sem-explanation').hidden=false;b.previousElementSibling.hidden=true;b.hidden=true;break;
  case 'save':b.textContent=toggle(saved,'sem_saved',id)?'★ В избранном':'☆ В избранное';break;
  case 'mark':{const yes=toggle(done,'sem_done',id);b.textContent=yes?'✓ Изучено':'Отметить изученным';b.classList.toggle('on',yes);refresh();break}
  case 'prev':case 'next':openRow(current,trail[trail.indexOf(number)+(cmd==='next'?1:-1)]);break;
  case 'work':branch=k;showScreen('practice');break;
  case 'branch':branch=k;practice();break;
  case 'variant':changeVariant(variant+k);break;
  case 'plate':openPlate(k,+extra);break;
  case 'solve':{
   const yes=toggle(solved,'sem_solved',P.key(task,variant));
   b.className=yes?'on':'pri';b.textContent=yes?'✓ Выполнено':'Отметить выполненным';break;
  }
  case 'train':showScreen('trainer');break;
  case 'start':begin(shuffle(available()).slice(0,size||quiz.items.length));break;
  case 'resume':showScreen('session');break;
  case 'single':begin([k]);break;
  case 'mistakes':begin(shuffle([...wrong]));break;
  case 'pick':choose(k);break;
  case 'check':check();break;
  case 'advance':quizState.at++;advance();session();window.scrollTo(0,0);break;
  case 'repeat':begin(shuffle(quizState.missed));break;
  case 'again':begin(shuffle(quizState.ids));break;
 }
}
function enter(id){
 if(id==='main')return refresh();
 let home='';
 if(Object.hasOwn(homes,id)){
  home=id;landing(id);$('#menu').textContent='← Предметы';
 }else if(id==='catalog'||id==='answer'){
  home=owner(current);if(id==='catalog')catalog();
 }else if(id==='trainer'||id==='session'){
  home='it';if(id==='session'&&quizState)session();else trainer();
 }else if(id==='practice'||id==='plate'){
  home='geometry';if(id==='practice')practice();else plate();
 }
 if(home)$('#context').textContent=homes[home];
}
function back(id){
 if(id==='answer'){showScreen(returnTo);window.scrollTo(0,scroll);return true}
 if(id==='plate'){showScreen(plateReturn);window.scrollTo(0,plateY);return true}
 const p={catalog:current==='quiz'?'trainer':owner(current),trainer:'it',session:'trainer',practice:'geometry',...Object.fromEntries(Object.keys(homes).map(k=>[k,'main']))};
 if(Object.hasOwn(p,id)){showScreen(p[id]);return true}
 return false;
}
function search(q){
 const shortcuts=[['train','Тренажёр ИТ и ИИ'],['work:0','Практика по начертательной геометрии'],['work:1','Практика по инженерной графике']];
 const links=shortcuts.filter(([,txt])=>plain(txt).includes(q)).map(([act,txt])=>button(act,txt,'row')).join('')+
  P.names.map((name,t)=>plain(name).includes(q)?button('plate:'+t+':'+variant,P.title(t),'row'):'').join('');
 return links+Object.entries(rows).map(([k,data])=>{
   const hits=data.filter(r=>matches(r,q));
   if(!hits.length)return '';
   return `<h2 class="group">${labels[k]} · ${hits.length}</h2>`+hits.slice(0,12).map(r=>row(k,r)).join('')+
     (hits.length>12?button('hits:'+k,'Все совпадения →','text-btn'):'');
 }).join('');
}
function route(hash){
 const home={'#it':'it','#history':'history','#geometry':'geometry','#it-test':'trainer'}[hash];
 if(home){showScreen(home);return true}
 if(hash==='#practice'||hash==='#ng-practice'||hash==='#ig-practice'){
  branch=hash==='#ig-practice'?1:0;showScreen('practice');return true;
 }
 const p=/^#(ng|ig)-(\d+)-(\d+)$/.exec(hash);
 if(p&&+p[2]>=1&&+p[2]<=(p[1]==='ng'?12:6)&&validPlate(0,+p[3])){
  openPlate((p[1]==='ng'?0:12)+Number(p[2])-1,+p[3],true);return true;
 }
 const r=/^#(history|it|ng|ig|bank|quiz)-(\d+)$/.exec(hash);
 if(r&&rows[r[1]][+r[2]-1]){openRow(r[1],+r[2]-1,false,true);return true}
 return false;
}
function init(){
 buildIndex();
 const [v]=load('sem_variant')||[];
 if(validPlate(0,v))variant=v;
 const s=load('sem_session');
 if(s?.ids?.length&&s.ids.every(i=>quiz.items[i])&&s.at>=0&&s.at<s.ids.length&&Array.isArray(s.missed)&&Array.isArray(s.picked)&&Array.isArray(s.order))quizState=s;
 document.addEventListener('click',handle);
 refresh();
}
window.Courses={init,enter,back,search,route,isCorrect};
})();
