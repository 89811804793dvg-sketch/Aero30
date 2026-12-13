import { createHash, createHmac, timingSafeEqual, randomBytes } from 'node:crypto';

export const randomKey = ()=>randomBytes(24).toString('hex');
const hmac=(key,value)=>createHmac('sha256',key).update(value).digest();
export function equal(a,b){
  if(typeof a!=='string'||typeof b!=='string'||!a||!b)return false;
  const x=Buffer.from(a), y=Buffer.from(b);
  return x.length===y.length && timingSafeEqual(x,y);
}

export function identity(headers,token,now){
  // Телеграм-профиль принимается только с проверенной подписью и временем.
  if(headers['x-telegram-init-data']){
    if(!token)return null;
    const init=new URLSearchParams(headers['x-telegram-init-data']);
    const hash=init.get('hash');
    init.delete('hash');
    if(new Set(init.keys()).size!==init.size)return null;
    const data=[...init].map(([k,v])=>k+'='+v).sort().join('\n');
    if(!equal(hash,hmac(hmac('WebAppData',token),data).toString('hex')))return null;
    const age=now-Number(init.get('auth_date'))*1000;
    if(!Number.isFinite(age)||age < -60000||age > 86400000)return null;
    let user;
    try{user=JSON.parse(init.get('user'))}catch{return null}
    return Number.isSafeInteger(user?.id)&&user.id>0?'tg:'+user.id:null;
  }
  const key=headers['x-aero-device'];
  if(!/^[a-f0-9]{64}$/.test(key||''))return null;
  return 'web:'+createHash('sha256').update(key).digest('hex');
}

export function botAPI(token,testMode=false) {
  return async(method,params)=>{
    const response=await fetch('https://api.telegram.org/bot'+token+(testMode?'/test/':'/')+method,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(params),
      signal:AbortSignal.timeout(7000)
    });
    const data=await response.json();
    if(!data.ok)throw new Error('Telegram API: '+method+' '+response.status);
    return data.result;
  };
}

export const DAY=86400000;
export function checkout(api,order){
  return api('createInvoiceLink',{
    title:'Выжимка Aero30', description:'Один конспект в DOCX. После оплаты вернитесь на устройство заказа. Повторная загрузка доступна 30 дней.',
    payload:order.id, provider_token:'',currency:'XTR', prices:[{label:'Конспект',amount:order.price}]
  });
}

function correct(order,payment,payer) {
  return order && Number.isSafeInteger(payer) && payer>0 &&
    (!order.owner.startsWith('tg:')||order.owner==='tg:'+payer) &&
    payment.currency==='XTR' && payment.total_amount===order.price;
}

const refundsInFlight=new Map();
export async function receive(db,api,update,config,now){
  const q=update.pre_checkout_query, msg=update.message;
  const payment=q||msg?.successful_payment||msg?.refunded_payment;
  if(!payment){
    if(msg?.chat?.type!=='private')return;
    if(/^\/(?:paysupport|support|terms|start)\b/.test(msg.text||'')){
      await api('sendMessage',{chat_id:msg.chat.id,text:
        'Aero30 · один платёж в Stars за одну текстовую выжимку DOCX без рисунков. Цена указана до оплаты. Скачивание доступно 30 дней в «Моих покупках» на устройстве заказа. Поддержка и возвраты по чеку — '+config.support+'. Служба поддержки Telegram не обрабатывает эти покупки.',
        reply_markup:{inline_keyboard:[[{text:'Открыть Aero30',web_app:{url:config.publicURL}}]]}});
    }
    return;
  }
  if(typeof payment.invoice_payload!=='string')return;
  const order=db.prepare('SELECT * FROM orders WHERE id=?').get(payment.invoice_payload);
  if(q){
    const payer=q.from?.id;
    const ok=!!(correct(order,q,payer)&&order.state==='pending'&&order.expires>now+60000&&
      (order.locked_until<=now||order.query===q.id));
    if(ok)db.prepare('UPDATE orders SET payer=?,query=?,locked_until=? WHERE id=?')
      .run(payer,q.id,now+15*60000,order.id);
    await api('answerPreCheckoutQuery',{pre_checkout_query_id:q.id,ok,
      ...(!ok&&{error_message:'Проверьте статус заказа в Aero30. Счёт занят, недоступен или уже оплачен.'})});
    return;
  }
  const charge=payment.telegram_payment_charge_id;
  if(typeof charge!=='string'||!charge)return;
  if(msg.refunded_payment){
    db.prepare('INSERT OR IGNORE INTO reversals VALUES (?)').run(charge);
    db.prepare("UPDATE orders SET state='refunded',content=NULL WHERE id=? AND charge=?")
      .run(payment.invoice_payload,charge);
    return;
  }
  const payer=msg.from?.id;
  if(db.prepare('SELECT 1 FROM orders WHERE charge=?').get(charge)||
     db.prepare('SELECT 1 FROM reversals WHERE charge=?').get(charge))return;
  if(refundsInFlight.has(charge))return refundsInFlight.get(charge);
  if(!correct(order,payment,payer)||order.state!=='pending'||order.payer!==payer||!order.content){
    // Не выдаём чужой заказ и не оставляем повторное списание без обработки.
    if(Number.isSafeInteger(payer)&&payment.currency==='XTR'&&/^[a-f0-9]{48}$/.test(payment.invoice_payload)){
      const refund=api('refundStarPayment',{user_id:payer,telegram_payment_charge_id:charge})
        .then(()=>db.prepare('INSERT OR IGNORE INTO reversals VALUES (?)').run(charge))
        .finally(()=>refundsInFlight.delete(charge));
      refundsInFlight.set(charge,refund);
      await refund;
    }
    return;
  }
  db.prepare("UPDATE orders SET state='paid',charge=?,expires=? WHERE id=?")
    .run(charge,now+30*DAY,order.id);
}
