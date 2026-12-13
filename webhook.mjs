import {botAPI} from './payments.mjs';

// Регистрация выполняется вручную после проверки существующего бота.
const {PUBLIC_URL, BOT_TOKEN, WEBHOOK_SECRET, PAYMENTS_ENABLED}=process.env;
if(!BOT_TOKEN||!/^https:\/\/[^/?#]+\/?$/.test(PUBLIC_URL||'')||
   !/^[a-zA-Z0-9_-]{32,256}$/.test(WEBHOOK_SECRET||'')||PAYMENTS_ENABLED!=='1'){
  throw Error('Проверьте BOT_TOKEN, PUBLIC_URL, WEBHOOK_SECRET и PAYMENTS_ENABLED.');
}
const call=botAPI(BOT_TOKEN,process.env.TELEGRAM_TEST==='1');
const me=await call('getMe',{});
if(process.env.TELEGRAM_TEST!=='1'&&me.username?.toLowerCase()!=='aeronavigatsiabot'){
  throw Error('Токен принадлежит другому боту. Настройки не изменены.');
}
console.log('Бот @'+me.username);
const url=new URL('/api/telegram',PUBLIC_URL).href;
const current=await call('getWebhookInfo',{});
if(current.url&&current.url!==url){
  throw Error('Бот уже получает события по другому адресу. Чтобы не прерывать его работу, подключите обработчик платежей к действующему боту.');
}
if(!process.argv.includes('--register')){
  console.log(current.url===url?'Адрес уже совпадает.':'Адрес пуст. Проверьте, не использует ли действующий бот getUpdates.');
  console.log('Для отдельного бота регистрация доступна с --register.');
}else{
  await call('setWebhook',{url,secret_token:WEBHOOK_SECRET,allowed_updates:['message','pre_checkout_query']});
  const updated=await call('getWebhookInfo',{});
  if(updated.url!==url)throw Error('Telegram не подтвердил адрес.');
  console.log('Telegram подтвердил адрес Aero30.');
}
