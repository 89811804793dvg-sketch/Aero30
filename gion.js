(function(){
'use strict';
const topics=window.GION_TOPICS, labs=window.GionLab;
const groups=['Введение','Земля как планета','Земные системы координат','Геодезические задачи','Авиационная картография','Время и естественное освещение'];
const read=new Set(load('gion_read')), stars=new Set(load('gion_stars'));
const group=t=>groups[Number(t.id[0])-1];
const index=topics.map(t=>[group(t),...Object.values(t),t.id==='6.6'?'дискретное время города':''].join(' '));
let filter='all',current=0,from='gtopics',scroll=0;
function refresh(){
  const n=topics.filter(t=>read.has(t.id)).length, count=topics.filter(t=>stars.has(t.id)).length;
  $('#g-status').textContent=`Пройдено ${n} из ${topics.length} тем`;
  $('#g-bar').value=n;
  $('#g-fav-count').textContent=count?'Сохранено тем · '+count:'Сохранённые темы';
  const recent=load('gion_last')[0];
  let next=topics.findIndex(t=>t.id===recent&&!read.has(t.id));
  if(next<0)next=topics.findIndex(t=>!read.has(t.id));
  const t=topics[next];
  $('#g-day').textContent=t?`${t.id} · ${group(t)}`:'Все темы пройдены';
  $('#g-next').textContent=t?t.title:'Повторение ГИОН';
  $('#g-continue').textContent=t?(recent||n?'Продолжить →':'Начать занятие →'):'Пройти тест →';
  $('#g-continue').onclick=()=>t?open(next):showScreen('gtest');
}
function row(t,i){
  return `<button class="topic-row g-row" data-lesson="${i}"><span class="number">${t.id}</span><span>${esc(t.title)}${stars.has(t.id)?' ★':''}</span><span class="chev ${read.has(t.id)?'ok':''}">${read.has(t.id)?'✓':'›'}</span></button>`;
}
function list(){
  const q=plain($('#g-search').value);
  let title='',html='';
  for(const b of document.querySelectorAll('#g-filter button')){
    b.classList.toggle('selected',filter===b.dataset.filter);
    b.setAttribute('aria-pressed',String(filter===b.dataset.filter));
  }
  topics.forEach((t,i)=>{
    if(filter==='todo'&&read.has(t.id)||filter==='saved'&&!stars.has(t.id))return;
    if(q&&(/^\d+(?:\.\d*)?$/.test(q)?!(t.id===q||t.id.startsWith(q.replace(/\.$/,'')+'.')):!plain(index[i]).includes(q)))return;
    if(group(t)!==title){title=group(t);html+=`<h2 class="group">${t.id[0]}. ${title}</h2>`}
    html+=row(t,i);
  });
  $('#g-list').innerHTML=html||'<p class="mut">'+(q?'По этому запросу ничего не нашлось.':filter==='saved'?'Откройте тему и нажмите «В избранное».':'Все темы пройдены.')+'</p>';
}
function open(i){
  if(!topics[i])return;
  if(active!=='glesson'){
    from=active==='find'?'find':'gtopics';
    scroll=active===from?window.scrollY:0;
  }
  current=i;
  const t=topics[i], saved=stars.has(t.id), done=read.has(t.id);
  put('gion_last',[t.id]);
  $('#g-lesson').innerHTML=`
    <div class="line"><span class="eyebrow">${t.id} · ${group(t)}</span><button class="text-btn" id="g-star" aria-pressed="${saved}">${saved?'★ В избранном':'☆ В избранное'}</button></div>
    <h1>${esc(t.title)}</h1><p>${esc(t.body)}</p>
    <div class="brief">${esc(t.example)}</div>
    ${t.lab?`<button data-lab="${t.lab}">К задаче · ${labs.names[t.lab]} →</button>`:''}
    <div class="box"><h2>Проверьте себя</h2><p>${esc(t.q)}</p><details class="answer"><summary>Показать ответ</summary><p>${esc(t.a)}</p></details></div>
    <p class="mut">ГИОН · Ю. Н. Сарайский, с. ${t.pages}${t.slides?' · Презентация, слайды '+t.slides:''}</p>
    <button id="g-read" class="${done?'ok':'pri'}" aria-pressed="${done}">${done?'✓ Пройдено':'Отметить пройденной'}</button>
    <div class="line lesson-nav"><button data-lesson="${i-1}" ${!i?'disabled':''}>← Назад</button>${i+1<topics.length?`<button data-lesson="${i+1}">Далее · ${topics[i+1].id} →</button>`:'<button data-go="gtest">К тесту →</button>'}</div>`;
  function toggle(button,set,key,on,off){
    button.onclick=()=>{
      if(set.has(t.id))set.delete(t.id);else set.add(t.id);
      put(key,[...set]);
      button.textContent=set.has(t.id)?on:off;
      button.setAttribute('aria-pressed',String(set.has(t.id)));
      if(set===read)button.className=set.has(t.id)?'ok':'pri';
      refresh();
    };
  }
  toggle($('#g-star'),stars,'gion_stars','★ В избранном','☆ В избранное');
  toggle($('#g-read'),read,'gion_read','✓ Пройдено','Отметить пройденной');
  showScreen('glesson');
}
function find(){
  const q=plain($('#find').value);
  if(!q){$('#found').innerHTML='<p class="mut">Ищите по формулировкам, объяснениям, примерам и названиям тренажёров.</p>';return}
  const n=topicNumber(q);
  const air=searchIndex.map((s,i)=>(n?i+1===+n:s.includes(q))?topicRow(i):'').join('');
  const g=topics.map((t,i)=>(/^\d+\.\d+$/.test(q)?t.id===q:plain(index[i]).includes(q))?row(t,i):'').join('');
  const shortcuts=[['lzp','ЛЗП · Линия заданного пути'],['drill','НЛ-10 · Навигационная линейка'],['gtest','Тест ГИОН']].filter(([,label])=>plain(label).includes(q)).map(([id,label])=>`<button data-go="${id}" class="row">${label} →</button>`).join('');
  const tasks=Object.entries(labs.names).filter(([,name])=>plain(name).includes(q)).map(([id,label])=>`<button data-lab="${id}" class="row">ГИОН · ${label} →</button>`).join('');
  $('#found').innerHTML=shortcuts+tasks+(air?'<h2 class="group">Аэронавигация</h2>'+air:'')+(g?'<h2 class="group">ГИОН</h2>'+g:'')+(window.Courses?.search(q)||'')||'<p>Совпадений нет.</p>';
}
function init(){
  refresh();
  $('#g-search').oninput=list;
  $('#find').oninput=find;
  $('#g-favs').onclick=()=>{showScreen('gtopics');filter='saved';list()};
  $('#g-filter').onclick=e=>{if(e.target.dataset.filter){filter=e.target.dataset.filter;list()}};
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-lesson],[data-lab]');
    if(!button)return;
    if(button.dataset.lab){
      parents.gwork=active==='glesson'?'glesson':active==='find'?'find':'glab';
      labs.start(button.dataset.lab);
      showScreen('gwork');
    }else open(Number(button.dataset.lesson));
  });
  labs.init();
}
function enter(id,prev){
  if(id==='gion'||id==='main')refresh();
  if(id==='gtopics'){
    if(prev!=='glesson'){filter='all';$('#g-search').value=''}
    list();
  }
  if(id==='find')find();
}
window.Gion={enter,init,back(){showScreen(from);window.scrollTo(0,scroll)}};
})();
