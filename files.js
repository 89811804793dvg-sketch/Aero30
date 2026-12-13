// Тесты остаются локальными. Заказ выжимки передаёт серверу извлечённый текст.
let sourceFile, detail='full', config=null, busy=false, waiting=null, timer;
const apiRoot=new URL('./api/',document.baseURI);
const staticHost=apiRoot.protocol==='file:'||apiRoot.hostname.endsWith('.github.io');
const message=t=>$('#summary-msg').textContent=t;
const orderMessage=t=>$('#order-status').textContent=t;
function session(){
  if(config.live&&tg()?.initData)return {'X-Telegram-Init-Data':tg().initData};
  try{
    if(!localStorage.aero_device){
      const bytes=crypto.getRandomValues(new Uint8Array(32));
      localStorage.aero_device=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
    }
    return {'X-Aero-Device':localStorage.aero_device};
  }catch{throw Error('Для восстановления покупки нужен доступ к хранилищу браузера.')}
}
async function request(action,data){
  const init={headers:session(),cache:'no-store',signal:AbortSignal.timeout(60000)};
  if(data){
    init.method='POST';init.body=JSON.stringify(data);init.headers['Content-Type']='application/json';
  }
  let response,json;
  try{
    response=await fetch(new URL(action,apiRoot),init);
    json=await response.json();
  }catch{throw Error('Нет связи с сервером. Проверьте подключение и повторите попытку.')}
  if(!response.ok)throw Error(json.error||'Не удалось выполнить запрос.');
  return json;
}
async function fileSettings(){
  const demo={static:true,live:false};
  if(staticHost)return demo;
  try{
    const res=await fetch(new URL('config',apiRoot),{cache:'no-store',signal:AbortSignal.timeout(6000)});
    if(!res.ok)return demo;
    const data=await res.json();
    return typeof data.live==='boolean'?data:demo;
  }catch{return demo}
}
const settings=fileSettings();
async function configureFiles(){
  config=await settings;
  document.querySelectorAll('[data-live]').forEach(node=>node.hidden=!config.live);
  $('#bot-link').hidden=config.live||!!tg()?.initData;
  $('#pricing').textContent=config.live?'Предпросмотр бесплатно · DOCX за '+config.price+' ⭐':'Бесплатный предпросмотр · до трёх фрагментов';
  $('#handling').textContent=config.static?'Файл и текст остаются в этом браузере.':
    'Для выжимки имя файла и извлечённый текст отправятся на сервер Aero30. Исходный файл останется на устройстве.'+
    (config.live?' Неоплаченная выжимка хранится сутки, оплаченная — 30 дней.':' Текст не сохраняется.');
  document.querySelectorAll('.support').forEach(p=>p.textContent=config.live?'По вопросам оплаты и возврата — '+config.support+' или /paysupport в боте. Поддержка Telegram не обрабатывает покупки Aero30.':'');
  $('#prepare').disabled=!sourceFile||busy;
  return config;
}
configureFiles();
function selectFile(file){
  if(busy||!file)return;
  sourceFile=file;
  $('#file-name').textContent=file.name;
  $('#preview').replaceChildren();message('');
  $('#prepare').disabled=!config;
}
$('#source').onchange=e=>selectFile(e.target.files[0]);
$('#drop').ondragover=e=>{e.preventDefault();$('#drop').classList.add('over')};
$('#drop').ondragleave=()=>$('#drop').classList.remove('over');
$('#drop').ondrop=e=>{e.preventDefault();$('#drop').classList.remove('over');selectFile(e.dataTransfer.files[0])};
$('#detail').onclick=e=>{
  if(busy||!e.target.dataset.detail)return;
  detail=e.target.dataset.detail;
  $('#detail').querySelectorAll('button').forEach(b=>b.classList.toggle('selected',b.dataset.detail===detail));
  $('#preview').replaceChildren();message('');
};
async function buildMaterials(file){
  const button=$('#build-test');
  if(button.disabled)return;
  button.disabled=true;
  try{
    const pages=await readPages(file,upMsg);
    const items=upBuild(pages.join('\n'));
    if(!items.length)throw Error('Недостаточно текста для теста. Выберите более подробный материал.');
    const all=upAll();
    let name=file.name;
    for(let i=2;Object.hasOwn(all,name);i++)name=file.name+' ('+i+')';
    all[name]={items,added:new Date().toLocaleDateString('ru-RU')};
    if(upPut(all)){upMsg('Тест готов. Вопросов — '+items.length+'.');upRenderList()}
    selectFile(file);
  }catch(err){upMsg(err.message)}
  finally{button.disabled=false}
}
$('#build-test').onclick=()=>buildMaterials($('#up-file').files[0]);
$('#up-file').onchange=e=>selectFile(e.target.files[0]);

async function localPreview(pages){
  // GitHub Pages можно использовать отдельно для учёбы и бесплатной пробы.
  if(!window.aeroPreview)await new Promise((ok,fail)=>{
    const script=document.createElement('script');
    script.src='./extract.js';
    script.onload=ok;
    script.onerror=()=>fail(Error('Не удалось подключить предпросмотр. Перезагрузите страницу.'));
    document.head.appendChild(script);
  });
  return window.aeroPreview(pages,detail);
}
function coverageNote(info,pdf){
  if(!info?.total)return '';
  let html='<p>Разделы в выжимке · '+info.included+' из '+info.total+'</p>';
  if(info.empty){
    html+='<p><b>Проверьте исходник</b></p><p>Под этими заголовками нет подходящего текста. Ответ может быть на рисунке или в соседнем разделе.</p>'+
      '<ul>'+info.examples.map(x=>'<li>'+esc(x.title)+(pdf?' (с. '+x.page+')':'')+'</li>').join('')+'</ul>'+
      (info.empty>info.examples.length?'<p>Ещё пропущено — '+(info.empty-info.examples.length)+'.</p>':'');
  }
  if(info.total-info.empty>info.included)html+='<p>Часть разделов не поместилась. Чтобы охватить больше тем, загрузите документ по частям.</p>';
  return html;
}
$('#prepare').onclick=async()=>{
  if(!sourceFile||busy)return;
  busy=true;
  const preview=$('#preview');
  preview.replaceChildren();
  $('#prepare').disabled=$('#source').disabled=true;
  try{
    const pages=await readPages(sourceFile,message);
    message('Отбираю ключевые фрагменты…');
    const order=config.static?await localPreview(pages):await request('orders',{name:sourceFile.name,detail,pages});
    const pdf=/\.pdf$/i.test(sourceFile.name);
    message('');
    preview.innerHTML='<div class="box"><h2>Предпросмотр</h2><p class="mut">'+esc(sourceFile.name)+
      (order.count?' · Фрагментов в выжимке — '+order.count:' · Отрывок исходного текста')+'</p>'+
      coverageNote(order.coverage,pdf)+
      order.sample.map(x=>'<blockquote>'+(x.title?'<b>'+esc(x.title)+'</b><br>':'')+esc(x.text)+
        (pdf?'<small>Страница '+x.page+'</small>':'')+'</blockquote>').join('')+
      (order.id?'<p>Разовая покупка. После платежа вернитесь в «Мои покупки».</p>'+
        buyButton({...order,name:sourceFile.name}):
        '<p class="mut">Полный конспект в Word пока недоступен. По этому же файлу можно бесплатно потренироваться.</p>'+
        '<button class="pri" id="practice-file">Создать тест и карточки</button>')+'</div>';
    if(!order.id)$('#practice-file').onclick=()=>{
      showScreen('mine');
      buildMaterials(sourceFile);
    };
    if(active==='summary')preview.scrollIntoView({block:'nearest'});
  }catch(err){message(err.message)}
  finally{busy=false;$('#prepare').disabled=$('#source').disabled=false}
};
function dateOf(t){return new Date(t).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'})}
function buyButton(o){
  return '<button class="pri" data-price="'+o.price+'" data-name="'+esc(o.name)+'" data-pay="'+esc(o.id)+'">Получить DOCX за '+o.price+' ⭐</button>';
}
function agree(button){
  const dialog=$('#purchase');
  $('#purchase-name').textContent=button.dataset.name;
  $('#accept').textContent='К оплате · '+button.dataset.price+' ⭐';
  dialog.returnValue='cancel';
  dialog.querySelector('form').reset();
  return new Promise(resolve=>{
    dialog.addEventListener('close',()=>resolve(dialog.returnValue==='ok'),{once:true});
    dialog.showModal();
  });
}
async function refreshOrders(){
  clearTimeout(timer);
  if(!config)await configureFiles();
  const list=$('#history');
  if(!config.live){orderMessage('Оплата пока не подключена. Доступен бесплатный предпросмотр.');return}
  try{
    const orders=await request('orders');
    list.innerHTML=orders.map(o=>{
      const paid=o.state==='paid', locked=o.locked_until>Date.now();
      return '<div class="box"><b>'+esc(o.name)+'</b><p class="mut">'+(o.detail==='short'?'Кратко':'Подробно')+
        ' · '+o.price+' ⭐ · '+(paid?'Доступ до ':locked?'Проверяем оплату · до ':'Счёт до ')+dateOf(o.expires)+'</p>'+
        (paid?'<button class="pri" data-download="'+o.id+'">Скачать DOCX</button>':
          locked?'Ожидаем подтверждения Telegram':buyButton(o))+'</div>';
    }).join('');
    const match=orders.find(o=>o.id===waiting?.id);
    if(match?.state==='paid'){
      waiting=null;
      $('#invoice-link')?.remove();
      const old=$('#preview [data-pay]');
      if(old?.dataset.pay===match.id){
        old.removeAttribute('data-pay');
        old.dataset.download=match.id;
        old.textContent='Скачать оплаченный DOCX';
      }
      orderMessage('Оплата подтверждена. Файл готов к скачиванию.');
    }else if(waiting&&Date.now()<waiting.until){
      orderMessage('После оплаты в Telegram вернитесь сюда. Проверяем подтверждение…');
      timer=setTimeout(()=>{if(active==='orders')refreshOrders()},2500);
    }else{
      orderMessage(waiting?'Если вы уже оплатили, обновите статус чуть позже. Повторно платить не нужно.':
        orders.length?'':'Заказов пока нет.');
      waiting=null;
    }
  }catch(err){orderMessage(err.message)}
}
$('#refresh-orders').onclick=refreshOrders;
document.addEventListener('visibilitychange',()=>{
  if(active==='orders'&&!document.hidden)refreshOrders();
});
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-pay],[data-download]');
  if(!b||b.disabled)return;
  b.disabled=true;
  const id=b.dataset.pay||b.dataset.download, pay=!!b.dataset.pay;
  try{
    if(pay&&!await agree(b))return;
    const {url}=await request('orders/'+id+(pay?'/invoice':'/link'),pay?{accepted:true,price:Number(b.dataset.price)}:{});
    const app=tg();
    if(pay){
      waiting={id,until:Date.now()+90000};
      showScreen('orders');
      if(app?.initData&&app.isVersionAtLeast('6.1')){
        app.openInvoice(url,status=>{
          if(status==='cancelled'||status==='failed')waiting=null;
          refreshOrders();
        });
      }else{
        const link=document.createElement('a');
        link.href=url;link.target='_blank';link.rel='noopener noreferrer';
        link.className='button';link.textContent='Открыть счёт в Telegram ↗';
        $('#invoice-link')?.remove();link.id='invoice-link';
        $('#order-status').after(link);link.click();
        setTimeout(()=>link.remove(),90000);
      }
    }else if(app?.initData&&app.isVersionAtLeast('8.0')){
      app.downloadFile({url,file_name:'Aero30-'+id.slice(0,8)+'.docx'});
    }else if(app?.initData&&app.isVersionAtLeast('6.1')){
      app.openLink(url);
    }else location.assign(url);
  }catch(err){
    if(active==='orders')orderMessage(err.message);else message(err.message);
  }finally{b.disabled=false}
});
