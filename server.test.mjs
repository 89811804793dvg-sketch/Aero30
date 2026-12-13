import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHmac } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { inflateRawSync } from 'node:zlib';
import { startApp } from './server.mjs';

const start = Date.UTC(2026, 0, 1);
const day = 86_400_000;
const env = {
  PAYMENTS_ENABLED: '1', STARS_PRICE: '35', BOT_TOKEN: 'test-token',
  WEBHOOK_SECRET: 't'.repeat(48), DB_PATH: ':memory:',
  PUBLIC_URL: 'https://aero.example', PAY_SUPPORT: '@example'
};
const browser = { 'x-aero-device': 'a'.repeat(64) };
const other = { 'x-aero-device': 'b'.repeat(64) };
const webhook = { 'x-telegram-bot-api-secret-token': env.WEBHOOK_SECRET };
const source = {
  name: 'Путь <А> & Б.pdf', detail: 'full',
  pages: ['', '# Координаты\n' + Array.from({ length: 20 }, (_, i) =>
    'Расстояние на учебном участке номер ' + i + ' равно ' + (15 + i) + ' километрам.'
  ).join('\n')]
};

function telegram(id, now = start) {
  const user = JSON.stringify({ id, first_name: 'Тест' });
  const date = Math.floor(now / 1000);
  const data = 'auth_date=' + date + '\nquery_id=abc\nuser=' + user;
  const key = createHmac('sha256', 'WebAppData').update(env.BOT_TOKEN).digest();
  const hash = createHmac('sha256', key).update(data).digest('hex');
  return { 'x-telegram-init-data': new URLSearchParams({ user, query_id: 'abc', auth_date: date, hash }).toString() };
}

// Каждый сценарий использует собственные часы, SQLite в памяти и заглушку Telegram API.
async function fixture(t, options = {}) {
  let now = start;
  const calls = [];
  const api = async (method, params) => {
    calls.push({ method, ...params });
    if (method === 'createInvoiceLink') return 'https://t.me/$test';
    if (method === 'refundStarPayment') await delay(30);
    return true;
  };
  const server = startApp({ ...env, ...options }, { api, clock: () => now });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  async function request(path, headers = browser, data, status = 200) {
    const res = await fetch(base + path, data === undefined ? { headers } : {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
      body: typeof data === 'string' ? data : JSON.stringify(data)
    });
    assert.equal(res.status, status, path + ' → ' + res.status);
    return res.headers.get('content-type')?.includes('application/json') ? res.json() : res;
  }
  const create = (user = browser) => request('/api/orders', user, source);
  const list = (user = browser) => request('/api/orders', user);
  const order = (id, action, user = browser, status = 200) =>
    request('/api/orders/' + id + '/' + action, user, {accepted:true,price:35}, status);
  const send = update => request('/api/telegram', webhook, update);
  const payment = id => ({ invoice_payload: id, currency: 'XTR', total_amount: 35 });
  async function check(id, overrides = {}) {
    await send({ pre_checkout_query: { ...payment(id), id: 'check', from: { id: 12 }, ...overrides } });
    assert.equal(calls.at(-1).method, 'answerPreCheckoutQuery');
    return calls.at(-1).ok;
  }
  function receipt(id, charge = 'charge', type = 'successful_payment', user = 12, extra = {}) {
    return send({ message: { from: { id: user }, [type]: {
      ...payment(id), telegram_payment_charge_id: charge, ...extra
    } } });
  }
  return { calls, request, create, list, order, check, receipt, send, advance: ms => { now += ms; } };
}

function documentXml(archive) {
  let p = 0;
  while (archive.readUInt32LE(p) === 0x04034b50) {
    const size = archive.readUInt32LE(p + 18);
    const nameEnd = p + 30 + archive.readUInt16LE(p + 26);
    const body = nameEnd + archive.readUInt16LE(p + 28);
    if (archive.toString('utf8', p + 30, nameEnd) === 'word/document.xml')
      return inflateRawSync(archive.subarray(body, body + size)).toString('utf8');
    p = body + size;
  }
  assert.fail('В архиве отсутствует word/document.xml');
}

test('Ошибки настройки платежей выявляются при запуске', () => {
  assert.throws(() => startApp({ ...env, STARS_PRICE: '1.5' }), /STARS_PRICE/);
  assert.throws(() => startApp({ ...env, WEBHOOK_SECRET: '' }), /WEBHOOK_SECRET/);
  assert.throws(() => startApp({ ...env, PUBLIC_URL: 'http://example.org' }), /PUBLIC_URL/);
});

test('Приложение отдаёт оба модуля PDF.js и лицензию, исходники сервера закрыты',async t=>{
  const f=await fixture(t);
  for(const file of ['pdf.min.mjs','pdf.worker.min.mjs']){
    const res=await f.request('/pdfjs/'+file);
    assert.match(res.headers.get('content-type'),/javascript/);
    assert.match(await res.text(),/Mozilla Foundation/);
  }
  assert.match(await (await f.request('/pdfjs/LICENSE')).text(),/Apache License/);
  for(const name of ['server.mjs','payments.mjs','extract.js','.env','package.json'])
    await f.request('/'+name,browser,undefined,404);
});

test('В режиме предпросмотра нет заказа, полного текста и платежей', async t => {
  const f = await fixture(t, { PAYMENTS_ENABLED: '0' });
  assert.equal((await f.request('/api/config')).live, false);
  const preview = await f.create();
  assert.ok(preview.sample.length > 0 && preview.sample.length < preview.count);
  assert.equal(preview.sample[0].page, 2);
  assert.equal(preview.id, undefined);
  assert.deepEqual(await f.list(), []);
  await f.request('/api/telegram', webhook, {}, 403);
  assert.equal(f.calls.length, 0);
});

test('Невалидный текст, пустые сканы и превышение лимитов отклоняются до создания заказа', async t => {
  const f = await fixture(t);
  await f.request('/api/orders', { ...browser, 'Content-Type': 'text/plain' }, source, 415);
  await f.request('/api/orders', browser, '{', 400);
  for (const invalid of [{ name: ' ' }, { detail: 'other' }, { pages: [] },
    { pages: [null] }, { pages: Array(501).fill('а') }, { pages: ['x'.repeat(1_600_001)] }]) {
    await f.request('/api/orders', browser, { ...source, ...invalid }, 400);
  }
  await f.request('/api/orders', browser, { ...source, pages: ['', ' '] }, 422);
  await f.request('/api/orders', browser, { ...source, pages: ['я'.repeat(2_210_000)] }, 413);
  assert.deepEqual(await f.list(), []);
});

test('Браузер получает DOCX только после подтверждения платежа и только для своего заказа', async t => {
  const f = await fixture(t);
  await f.request('/api/orders', {}, undefined, 401);
  await f.request('/api/orders', { 'x-aero-device': 'incorrect' }, undefined, 401);
  const { id, price } = await f.create();
  assert.equal(price, 35);
  assert.deepEqual(await f.list(other), []);
  await f.order(id, 'invoice', other, 404);
  await f.order(id, 'link', browser, 403);
  await f.request('/api/orders/'+id+'/invoice',browser,{},400);
  await f.request('/api/orders/'+id+'/invoice',browser,{accepted:true,price:1},400);
  const invoice = await f.order(id, 'invoice');
  assert.equal(invoice.url, 'https://t.me/$test');
  const bill = f.calls[0];
  assert.equal(bill.payload, id);
  assert.equal(bill.currency, 'XTR');
  assert.deepEqual(bill.prices.map(p => p.amount), [35]);
  assert.equal(await f.check(id), true);
  assert.equal(await f.check(id, { id: 'duplicate' }), false);
  await f.order(id, 'invoice', browser, 409);
  await f.order(id, 'link', browser, 403);
  await f.receipt(id);
  const [paid] = await f.list();
  assert.equal(paid.state, 'paid');
  assert.equal(paid.expires, start + 30 * day);
  assert.equal(paid.content, undefined);
  await f.order(id, 'invoice', browser, 409);
  await f.order(id, 'link', other, 404);
  const link = new URL((await f.order(id, 'link')).url);
  assert.equal(link.origin, env.PUBLIC_URL);
  const file = await f.request(link.pathname, {});
  assert.match(file.headers.get('content-disposition'), /^attachment; .*\.docx"/);
  assert.match(file.headers.get('content-type'), /wordprocessingml\.document/);
  const xml = documentXml(Buffer.from(await file.arrayBuffer()));
  assert.match(xml, /Подробная выжимка/);
  assert.match(xml, /Путь &lt;А&gt; &amp; Б.pdf/);
  assert.match(xml, /Расстояние на учебном участке/);
  assert.match(xml, /\(с\.\s*2\)/);
  f.advance(300_000);
  await f.request(link.pathname, {}, undefined, 404);
  const second = new URL((await f.order(id, 'link')).url);
  assert.notEqual(link.pathname, second.pathname);
  f.advance(30 * day);
  await f.order(id, 'link', browser, 404);
  assert.deepEqual(await f.list(), []);
});

test('Telegram проверяет подпись, срок, владельца, валюту, сумму и секрет вебхука', async t => {
  const f = await fixture(t);
  const owner = telegram(12);
  const forged = owner['x-telegram-init-data'].replace('abc', 'xyz');
  for (const bad of [telegram(12, start - 2 * day), telegram(12, start + day),
    { ...browser, 'x-telegram-init-data': forged }]) await f.request('/api/orders', bad, undefined, 401);
  const { id } = await f.create(owner);
  assert.deepEqual(await f.list(telegram(13)), []);
  assert.deepEqual(await f.list(), []);
  await f.order(id, 'invoice', telegram(13), 404);
  await f.request('/api/telegram', {}, {}, 403);
  await f.request('/api/telegram', { 'x-telegram-bot-api-secret-token': 'wrong' }, {}, 403);
  assert.equal(f.calls.length, 0);
  for (const change of [{ from: { id: 13 } }, { currency: 'RUB' }, { total_amount: 1 }])
    assert.equal(await f.check(id, change), false);
  assert.equal(await f.check(id), true);
  await f.receipt(id, 'wrong-user', 'successful_payment', 13);
  await f.receipt(id, 'wrong-amount', 'successful_payment', 12, { total_amount: 1 });
  await f.order(id, 'link', owner, 403);
  await f.receipt(id);
  assert.equal((await f.list(owner))[0].state, 'paid');
});

test('Повторная доставка платежа не продлевает выдачу, возврат отзывает активную ссылку', async t => {
  const f = await fixture(t);
  const { id } = await f.create();
  await f.check(id);
  await f.receipt(id);
  f.advance(day);
  await f.receipt(id);
  assert.equal((await f.list())[0].expires, start + 30 * day);
  assert.equal(await f.check(id), false);
  const link = new URL((await f.order(id, 'link')).url);
  await f.receipt(id, 'charge', 'refunded_payment');
  await f.receipt(id);
  await f.request(link.pathname, {}, undefined, 403);
  assert.deepEqual(await f.list(), []);
});

test('Срок жизни неоплаченного заказа ограничен сутками', async t => {
  const f = await fixture(t);
  const { id } = await f.create();
  f.advance(day);
  assert.equal(await f.check(id), false);
  await f.order(id, 'invoice', browser, 404);
  assert.deepEqual(await f.list(), []);
});

test('Конкурирующие уведомления об одном избыточном платеже вызывают только один возврат', async t => {
  const f = await fixture(t);
  const { id } = await f.create();
  await f.check(id);
  await f.receipt(id);
  await Promise.all([f.receipt(id, 'extra'), f.receipt(id, 'extra')]);
  await f.receipt(id, 'extra');
  const refunds = f.calls.filter(c => c.method === 'refundStarPayment');
  assert.deepEqual(refunds.map(c => c.telegram_payment_charge_id), ['extra']);
  assert.equal((await f.list())[0].state, 'paid');
});

test('Если возврат пришёл раньше подтверждения оплаты, доступ не восстанавливается', async t => {
  const f = await fixture(t);
  const { id } = await f.create();
  await f.check(id);
  await f.receipt(id, 'early', 'refunded_payment');
  await f.receipt(id, 'early');
  assert.ok(!(await f.list()).some(order => order.state === 'paid'));
});

test('Возвращённое списание нельзя использовать после новой проверки заказа', async t => {
  const f = await fixture(t);
  const { id } = await f.create();
  await f.receipt(id, 'unverified');
  assert.equal(f.calls.at(-1).method, 'refundStarPayment');
  assert.equal(await f.check(id), true);
  await f.receipt(id, 'unverified');
  await f.order(id, 'link', browser, 403);
  await f.receipt(id, 'valid');
  assert.equal((await f.list())[0].state, 'paid');
});

test('Лимит выжимок временный и не блокирует чтение истории', async t => {
  const f = await fixture(t);
  for (let i = 0; i < 12; i++) await f.create();
  await f.request('/api/orders', browser, source, 429);
  assert.equal((await f.list()).length, 12);
  f.advance(60_000);
  await f.create();
  assert.equal((await f.list()).length, 13);
});

test('Поддержка по оплате отвечает в личном чате и возвращает ссылку на приложение', async t => {
  const f = await fixture(t);
  const message = type => ({ message: { chat: { id: 12, type }, text: '/paysupport' } });
  await f.send(message('group'));
  assert.equal(f.calls.length, 0);
  await f.send(message('private'));
  const [reply] = f.calls;
  assert.equal(reply.method, 'sendMessage');
  assert.equal(reply.chat_id, 12);
  assert.ok(reply.text.includes(env.PAY_SUPPORT));
  assert.equal(reply.reply_markup.inline_keyboard[0][0].web_app.url, env.PUBLIC_URL);
});
