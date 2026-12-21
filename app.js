const tg=()=>window.Telegram?.WebApp;
let active='main', previous='topics', lastScroll=0, mode='list';
const saved=new Set(load('aero_favorites'));
const menu=[
  ['topics','📚','Вопросы','52 разбора к экзамену'],
  ['test','📝','Тесты','Проверка знаний'],
  ['drill','🧮','Задачи','Тренажёр ЛЗП и НЛ-10'],
  ['calc','📐','Расчёты','Ветер, высота и скорость'],
  ['plan','🗓️','План занятий','30 дней подготовки'],
  ['ai','💬','Помощник','Ответы по темам курса']
];
$('#cards').innerHTML=menu.map(([id,icon,label,sub])=>
  '<button class="card" data-go="'+id+'"><span class="tile-title"><span class="emoji" aria-hidden="true">'+icon+'</span>'+label+'</span><span class="sub">'+sub+'</span></button>').join('');
const nextDay=()=>Array.from({length:30},(_,i)=>i+1).find(n=>!done.includes(n));
function refreshHome(){
  const n=nextDay();
  $('#air-status').textContent='Пройдено '+done.length+' из 30 дней';
  $('#air-bar').value=done.length;
  $('#day').textContent=n?'День '+n+' из 30':'Все 30 дней пройдены';
  $('#next-lesson').textContent=!n?'Курс завершён':n>26?PT[n-27]:n===1?'Основы аэронавигации':T[(n-1)*2][0];
  $('#continue').textContent=!n?'Повторить тест':n>26?'К практике':done.length?'Продолжить':'Начать занятие';
}
$('#continue').onclick=()=>{
  const n=nextDay();
  if(!n||n>26)return showScreen(n===30||!n?'test':'drill');
  showScreen('plan');
  const box=$('#plan').children[n-1];
  box.open=true;
  if(n>1)box.scrollIntoView({block:'center'});
};
function syncBack(){
  const app=tg();
  if(app?.initData&&app.isVersionAtLeast('6.1')){
    if(active==='main')app.BackButton.hide();
    else app.BackButton.show();
  }
}
const parents={
  topics:'air',test:'air',drill:'air',calc:'air',plan:'air',ai:'air',lzp:'drill',
  gtopics:'gion',gtest:'gion',glab:'gion',glesson:'gtopics',gwork:'glab'
};
function goBack(){
  if($('#purchase').open){$('#purchase').close('cancel');return}
  if(window.Courses?.back(active))return;
  if(active==='triangle'){closeTriangle();return}
  if(active==='topic'){
    showScreen(previous);
    window.scrollTo(0,lastScroll);
  } else if(active==='glesson')window.Gion.back();
  else showScreen(parents[active]||'main');
}
$('#menu').onclick=goBack;
let beforeTriangle='calc';
function closeTriangle(){
  showScreen(beforeTriangle);
  if(beforeTriangle==='topic')$('#topic-practice').scrollIntoView({block:'center'});
}
function openTriangle(){
  beforeTriangle=active;
  if(!$('#triangle').children.length)mountTriangle($('#triangle'));
  $('#back-triangle').textContent=active==='topic'?'← К вопросу':'← К расчётам';
  showScreen('triangle');
}
$('#to-triangle').onclick=openTriangle;
$('#back-triangle').onclick=closeTriangle;
function showScreen(id){
  const next=$('#scr-'+id);
  if(!next)return;
  $('.screen.active').classList.remove('active');
  next.classList.add('active');
  $('#actions').hidden=id!=='main';
  $('#menu').hidden=id==='main';
  const from=active;
  active=id;
  $('#context').textContent=id.startsWith('g')?'ГИОН':
    ['air','topic','triangle','lzp'].includes(id)||parents[id]==='air'?'Аэронавигация':'Подготовка к экзаменам';
  $('#menu').textContent=['gion','air'].includes(id)?'← Предметы':id==='lzp'?'← Задачи':'← Назад';
  if(id==='gtest'||id==='lzp'){
    const frame=next.querySelector('iframe');
    if(!frame.hasAttribute('src'))frame.src=frame.dataset.file;
  }
  if(id==='main'||id==='air')refreshHome();
  window.Gion?.enter(id,from);
  window.Courses?.enter(id,from);
  if(id==='topics')displayTopics();
  if(id==='orders')refreshOrders();
  if(id==='summary')configureFiles();
  syncBack();
  window.scrollTo(0,0);
}
function connectTelegram(){
  const app=tg();
  if(!app?.initData)return;
  app.ready();app.expand();
  if(app.isVersionAtLeast('6.1'))app.BackButton.onClick(goBack);
  syncBack();
}
if(tg())connectTelegram();
else $('#tg-sdk').addEventListener('load',connectTelegram,{once:true});
$('#theme').onclick=()=>{
  const root=document.documentElement;
  root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';
  try{localStorage.aero_theme=root.dataset.theme}catch{}
  $('meta[name=theme-color]').content=root.dataset.theme==='dark'?'#050506':'#f3f5fa';
};
$('#head-search').onclick=()=>{
  showScreen('find');$('#find').focus();
};
const plain=s=>s.toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ').trim();
const topicNumber=q=>/^(?:(?:вопрос|тема)\s*)?№?\s*(\d+)[.?]?$/.exec(q)?.[1];
const searchIndex=T.map(([title,brief],k)=>{
  const l=LESSONS[k+1];
  return plain([title,brief,...l.theory,l.example,l.pitfall,l.question,l.answer,...Object.values(EXAM[k]),DEEP.find(x=>x.id===k+1)?.title].join(' '));
});
const labels=['Основы и курсы','Высота и скорость','Полёт по маршруту','Радионавигация','Заход на посадку','Спутниковые системы'];
function chapter(k){return labels[[12,21,30,42,48,52].findIndex(x=>k<x)]}
function topicRow(k){
  return '<button class="topic-row" data-topic="'+k+'"><span class="number">'+String(k+1).padStart(2,'0')+'</span><span>'+
    esc(EXAM[k].title)+'</span><span class="chev">'+(saved.has(k)?'★':'›')+'</span></button>';
}
function displayTopics(){
  const q=plain($('#search').value);
  const number=topicNumber(q);
  let group='', html='';
  for(let k=0;k<T.length;k++){
    if(mode==='star'&&!saved.has(k))continue;
    if(q&&(number?k+1!==+number:!searchIndex[k].includes(q)))continue;
    const label=mode==='day'?'День '+(1+Math.floor(k/2)):chapter(k);
    if(group!==label){group=label;html+='<h3 class="group">'+group+'</h3>'}
    html+=topicRow(k);
  }
  $('#topics-list').innerHTML=html||'<p class="mut">'+(mode==='star'&&!q?'Нажмите звезду рядом с вопросом, чтобы сохранить его.':'Совпадений нет. Попробуйте другое слово.')+'</p>';
  for(const name of ['list','day','star'])$('#'+name+'-mode').classList.toggle('selected',name===mode);
}
for(const name of ['list','day','star'])$('#'+name+'-mode').onclick=()=>{mode=name;displayTopics()};
$('#search').oninput=displayTopics;

function openTopic(k){
  if(active!=='topic'){previous=active;lastScroll=window.scrollY}
  const id=k+1, item=LESSONS[id], exam=EXAM[k], extra=DEEP.find(d=>d.id===id);
  let practice='';
  if(extra){
    practice='<details class="box"><summary>Из конспекта · '+esc(extra.title)+'</summary>'+extra.body+
      extra.tasks.map((t,i)=>'<details class="box"><summary>Задача '+(i+1)+'. '+t.q+'</summary><p class="ans">'+t.a+'</p>'+t.s+'</details>').join('')+
      '<p class="mut">'+esc(extra.pages)+'</p></details>';
  }
  const favorite=()=>saved.has(k)?'★ В избранном':'☆ В избранное';
  $('#topic-view').innerHTML='<div class="line"><button class="text-btn" id="return">← '+(previous==='plan'?'К плану':previous==='ai'?'К ответам':previous==='find'?'К поиску':'К вопросам')+'</button><button class="text-btn" id="favorite">'+favorite()+'</button></div>'+
    '<p class="eyebrow">Вопрос '+id+' / 52 · '+chapter(k)+'</p><h1>'+esc(exam.title)+'</h1>'+
    '<p class="brief">'+esc(T[k][1])+'</p><article><h2>Развёрнутый ответ</h2>'+item.theory.map(s=>'<p>'+esc(s)+'</p>').join('')+
    '<h2>'+esc(exam.question)+'</h2><p>'+esc(exam.detail)+'</p></article>'+
    '<div class="box"><h2>Разбор на примере</h2><p>'+esc(exam.example)+'</p><h3>Ещё один пример</h3><p>'+esc(item.example)+'</p><h3>Частая ошибка</h3><p>'+esc(item.pitfall)+'</p></div>'+
    ([5,6,7].includes(id)?'<button id="topic-practice" class="pri">Потренироваться на схеме →</button>':'')+
    practice+'<div class="box"><h2>Проверьте себя</h2><p>'+esc(item.question)+'</p><details class="answer"><summary>Показать ответ</summary><p>'+esc(item.answer)+'</p></details></div>'+
    '<details class="box"><summary>Источники и страницы</summary><p>'+esc(item.notes)+'</p>'+
    item.sources.map(([label,url])=>'<p><a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(label)+' ↗</a></p>').join('')+'</details>'+
    '<p class="mut">ЛЭГВС · II семестр · <a href="#air-'+id+'">Ссылка на вопрос '+id+'</a></p>'+
    '<div class="line"><button data-topic="'+(k-1)+'" '+(k?'':'disabled')+'>← Назад</button>'+
    (id<52?'<button class="pri" data-topic="'+id+'">Вопрос '+(id+1)+' →</button>':'<button class="pri" data-go="test">К тесту →</button>')+'</div>';
  $('#return').onclick=goBack;
  if($('#topic-practice'))$('#topic-practice').onclick=openTriangle;
  $('#favorite').onclick=()=>{
    if(saved.has(k))saved.delete(k);else saved.add(k);
    put('aero_favorites',[...saved]);$('#favorite').textContent=favorite();
  };
  showScreen('topic');
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-go],[data-topic]');
  if(!b)return;
  if(b.dataset.go)showScreen(b.dataset.go);
  else openTopic(Number(b.dataset.topic));
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')goBack()});

// Сохраняем поддержку внешнего помощника и даём поиск по курсу без API-ключа.
const AI_ENDPOINT='';
$('#ask').onsubmit=async e=>{
  e.preventDefault();
  const question=$('#ai-in').value.trim(), log=$('#ai-log');
  if(!question)return;
  if(AI_ENDPOINT){
    try{
      const response=await fetch(AI_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:question})});
      const data=await response.json();
      if(data.reply){log.textContent=data.reply;return}
    }catch{}
  }
  const query=plain(question), terms=query.match(/[а-яa-z0-9]{2,}/g)||[];
  const number=topicNumber(query);
  if(number){
    const k=Number(number)-1;
    log.innerHTML=T[k]?topicRow(k)+'<p>'+esc(T[k][1])+'</p>':'<p>Введите номер вопроса от 1 до 52.</p>';
    return;
  }
  const keys=terms.filter(t=>!['как','найти','что','такое','или','чем','для','по','от','это','вопрос','тема','объясни','зачем','при','какая'].includes(t))
    .map(t=>t.length>=5?t.slice(0,-1):t);
  const hits=searchIndex.map((s,k)=>{
    const l=LESSONS[k+1];
    const score=(line)=>keys.reduce((sum,t)=>sum+(plain(line).includes(t)?1:0),0);
    const paras=[T[k][1],...l.theory,EXAM[k].detail,EXAM[k].example,l.example,l.answer];
    paras.sort((a,b)=>score(b)-score(a));
    const total=score(T[k][0])*2+score(paras[0])*2+score(s);
    return {k,total,body:paras[0]};
  }).filter(x=>x.total).sort((a,b)=>b.total-a.total).slice(0,4);
  log.innerHTML=hits.map(({k,body})=>topicRow(k)+'<p>'+esc(body)+'</p>').join('')||'<p>Уточните термин или введите номер вопроса от 1 до 52.</p>';
};
refreshHome();testStart();drillStart();upRenderList();
window.Gion?.init();
window.Courses?.init();
function openRuleLink(){
  const route=window.location?.hash;
  if(window.Courses?.route(route))return;
  const n=Number(/^#air-(\d+)$/.exec(route)?.[1]);
  if(n>=1&&n<=52){if(active==='main')showScreen('topics');return openTopic(n-1)}
  const screens={'#air':'air','#gion':'gion','#lzp':'lzp','#gion-test':'gtest','#gion-lab':'glab','#gion-topics':'gtopics'};
  if(screens[route])return showScreen(screens[route]);
  if(route!=='#nl10')return;
  showScreen('drill');
  $('#nl10').open=true;
  window.scrollTo(0,0);
}
window.addEventListener?.('hashchange',openRuleLink);
openRuleLink();
