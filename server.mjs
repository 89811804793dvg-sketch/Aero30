import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {identity,randomKey,equal,botAPI,checkout,receive,DAY} from './payments.mjs';
import {analyze} from './extract.js';
import {isIP} from 'node:net';
import {docx} from './export.mjs';

const root=new URL('./',import.meta.url);
const assets=new Set(['index.html','study.js','deep.js','deep_part2.js','lessons-01.js','lessons-18.js',
  'subjects.css','exam.js','gion.js','gion-theory.js','geodesy.js','gion-lab.js','gion-test.html','lzp.html','globe.svg',
  'lessons-36.js','quiz.js','read.js','app.js','triangle.js','style.css','files.js','wing.svg','route.svg','alg-a-p1.jpg','alg-a-p2.jpg','alg-a-p3.jpg','alg-b-p1.jpg',
  'pdfjs/pdf.min.mjs','pdfjs/pdf.worker.min.mjs','pdfjs/LICENSE','nl10.js','ruler.js','nl10.css']);
for(const name of ['semester.css','subjects.js','trainer.js','workbook.js','plots.js','practice.js','semester.js'])assets.add(name);
for(let i=1;i<=30;i++){
  for(const name of ['n'+i+'.jpeg','sketch'+i+'.png','iso'+i+'.png','view'+i+([7,8].includes(i)?'.png':'.jpeg')])assets.add('plates/'+name);
}
for(let i=0;i<16;i++)assets.add('plates/round'+i+'.png');
const mime={html:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',svg:'image/svg+xml'};
function fail(status,message){throw Object.assign(new Error(message),{status})}
async function body(req){
  if(!/^application\/json\b/i.test(req.headers['content-type']||''))fail(415,'Нужен JSON.');
  const chunks=[];let size=0;
  for await(const chunk of req){
    if((size+=chunk.length)>4400000)fail(413,'Текст слишком большой. Разделите документ.');
    chunks.push(chunk);
  }
  let data;
  try {data=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{}
  if(!data||typeof data!=='object')fail(400,'Не удалось прочитать данные.');
  return data;
}

export function startApp(env, {api=botAPI(env.BOT_TOKEN,env.TELEGRAM_TEST==='1'),clock=Date.now}={}){
  const price=Number(env.STARS_PRICE||29), support=env.PAY_SUPPORT, publicURL=env.PUBLIC_URL;
  const live=env.PAYMENTS_ENABLED==='1';
  if(!Number.isInteger(price)||price<1||price>10000)throw Error('Проверьте STARS_PRICE');
  if(live&&(!/^https:\/\/[^/?#]+\/?$/.test(publicURL||'')||!env.BOT_TOKEN||
     !/^[a-zA-Z0-9_-]{32,256}$/.test(env.WEBHOOK_SECRET||'')||!support?.trim()||!env.DB_PATH))
    throw Error('Для оплаты заполните PUBLIC_URL, BOT_TOKEN, WEBHOOK_SECRET, PAY_SUPPORT и DB_PATH.');
  const db=new DatabaseSync(live?env.DB_PATH:':memory:');
  db.exec('PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS orders('+
    'id TEXT PRIMARY KEY,owner TEXT NOT NULL,price INTEGER NOT NULL,name TEXT NOT NULL,detail TEXT NOT NULL,'+
    'content TEXT,state TEXT NOT NULL,expires INTEGER,charge TEXT UNIQUE,payer INTEGER,query TEXT,locked_until INTEGER DEFAULT 0);'+
    'CREATE INDEX IF NOT EXISTS owner_idx ON orders(owner);CREATE TABLE IF NOT EXISTS reversals(charge TEXT PRIMARY KEY);');
  const links=new Map(), buckets=new Map();
  function cleanup(){
    const now=clock();
    db.prepare("DELETE FROM orders WHERE state='pending' AND expires<=? AND locked_until<=?").run(now,now);
    db.prepare("UPDATE orders SET content=NULL,name='',owner='',state='expired' WHERE expires<=? AND state IN ('paid','refunded')").run(now);
    for(const [key,val] of links)if(val.until<=now)links.delete(key);
    for(const [key,val] of buckets)if(val.until<=now)buckets.delete(key);
  }
  cleanup();
  const interval=setInterval(cleanup,60000).unref();
  const server=createServer(async(req,res)=>{
    const now=clock();
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cache-Control','no-store');
    const json=(data,status=200)=>{
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify(data));
    };
    try {
      const url=new URL(req.url,'http://localhost'), route=url.pathname, file=route==='/'?'index.html':route.slice(1);
      if(req.method==='GET'&&assets.has(file)){
        const data=await readFile(new URL(file,root)).catch(()=>fail(404,'Файл не найден.'));
        res.setHeader('Content-Type',mime[file.split('.').at(-1)]||'text/plain');
        return res.end(data);
      }
      if(req.method==='GET'&&route==='/api/config')return json({live,price,support:live?support:null});
      if(req.method==='POST'&&route==='/api/telegram'){
        if(!live||!equal(req.headers['x-telegram-bot-api-secret-token'],env.WEBHOOK_SECRET))return json({},403);
        await receive(db,api,await body(req),{support,publicURL},now);
        return json({ok:true});
      }
      if(req.method==='GET'&&route.startsWith('/download/')){
        const key=route.slice('/download/'.length), ticket=links.get(key);
        if(!ticket||ticket.until<=now)fail(404,'Ссылка истекла. Запросите файл повторно.');
        const order=db.prepare("SELECT * FROM orders WHERE id=? AND state='paid' AND expires>?").get(ticket.id,now);
        if(!order)fail(403,'Заказ недоступен.');
        const data=docx(order,JSON.parse(order.content));
        res.setHeader('Content-Disposition','attachment; filename="Aero30-'+order.id.slice(0,8)+'.docx"');
        res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.wordprocessingml.document');
        res.setHeader('Access-Control-Allow-Origin','https://web.telegram.org');
        return res.end(data);
      }
      if(!route.startsWith('/api/'))fail(404,'Страница не найдена.');
      const owner=identity(req.headers,live?env.BOT_TOKEN:null,now);
      if(!owner)fail(401,'Откройте приложение заново, чтобы обновить сеанс.');
      const limit=(action,max)=>{
        const client=env.TRUST_PROXY==='1'?req.headers['x-real-ip']:null;
        const id=action+(client&&isIP(client)?client:req.socket.remoteAddress),slot=buckets.get(id);
        if(!slot||slot.until<=now)buckets.set(id,{count:1,until:now+60000});
        else if(++slot.count>max)fail(429,'Слишком много запросов. Попробуйте через минуту.');
      };
      if(req.method==='GET'&&route==='/api/orders'){
        return json(db.prepare("SELECT id,name,price,state,expires,detail,locked_until FROM orders WHERE owner=? AND expires>? AND state!='refunded' ORDER BY rowid DESC LIMIT 100").all(owner,now));
      }
      if(req.method!=='POST')fail(405,'Метод недоступен.');
      if(route==='/api/orders'){
        limit('summary',12);
        const {name,pages,detail}=await body(req);
        if(typeof name!=='string'||!name.trim()||name.length>220||!['short','full'].includes(detail)||
          !Array.isArray(pages)||!pages.length||pages.length>500||pages.some(p=>typeof p!=='string')||
          pages.reduce((n,p)=>n+p.length,0)>1600000)fail(400,'Нужен текст до 1,6 млн знаков и 500 страниц.');
        let rows,preview;
        try{({rows,preview}=analyze(pages,detail))}catch(e){fail(422,e.message)}
        preview.price=price;
        if(!live)return json(preview);
        const id=randomKey(), expires=now+DAY;
        db.prepare("INSERT INTO orders (id,owner,price,name,detail,content,state,expires) VALUES (?,?,?,?,?,?,'pending',?)")
          .run(id,owner,price,name,detail,JSON.stringify(rows),expires);
        return json({...preview,id,expires});
      }
      const match=route.match(/^\/api\/orders\/([a-f0-9]{48})\/(invoice|link)$/);
      if(!match||!live)fail(404,'Заказ не найден.');
      const order=db.prepare("SELECT * FROM orders WHERE id=? AND owner=? AND expires>?").get(match[1],owner,now);
      if(!order)fail(404,'Заказ не найден или срок истёк.');
      if(match[2]==='invoice'){
        limit('billing',20);
        const consent=await body(req);
        if(consent.accepted!==true||consent.price!==order.price)fail(400,'Подтвердите сумму и условия покупки.');
        if(order.state!=='pending'||order.locked_until>now||order.expires<=now+60000)
          fail(409,'Проверьте статус заказа. Повторный счёт сейчас недоступен.');
        return json({url:await checkout(api,order)});
      }
      if(order.state!=='paid')fail(403,'Сначала дождитесь подтверждения оплаты.');
      limit('link',30);
      const key=randomKey();
      links.set(key,{id:order.id,until:now+5*60000});
      return json({url:new URL('/download/'+key,publicURL).href});
    }catch(error){
      if(!error.status)console.error('Aero30 request failed',error.code||error.name);
      json({error:error.status?error.message:'Сервис временно недоступен. Повторите попытку.'},error.status||500);
    }
  });
  server.on('close',()=>{clearInterval(interval);db.close()});
  return server;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||3000);
  startApp(process.env).listen(port,process.env.HOST||'127.0.0.1',()=>console.log('Aero30 · '+port));
}
