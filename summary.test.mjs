import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize,analyze} from './extract.js';

function facts(section, count=12) {
  return Array.from({length:count}, (_,i)=>
    'Параметр участка '+section+' в точке '+(i+1)+' равен '+(i+section)+' единицам.');
}

test('В выжимку попадает каждая из 52 тем даже при внутренних списках и перестановке глав',()=>{
  const keys=Array.from({length:52},(_,i)=>i+1);
  keys.splice(42,0,...keys.splice(48));
  const pages=keys.map(n=>[
    'Учебное пособие',n+'. Классификация измерений участка '+n,
    '1. Погрешность — разность между измеренным и ожидаемым значениями.',
    ...facts(n), 'Колонтитул с повторяющейся строкой'
  ].join('\n'));
  const rows=summarize(pages,'short');
  assert.equal(rows.length,55);
  assert.deepEqual([...new Set(rows.map(r=>parseInt(r.title)))],keys);
  for(const row of rows){
    assert.equal(parseInt(row.title),keys[row.page-1]);
    assert.match(row.title,/Классификация/);
    assert.ok(pages[row.page-1].includes(row.text));
    assert.doesNotMatch(row.text,/Колонтитул/);
  }
  assert.equal(summarize(pages).length,175);
});

test('Отбрасываются оглавление и повторы, номера листов учитывают пустые страницы',()=>{
  const first=facts(1),last=facts(2);
  const pages=['Страница издания и сведения об авторе.', 'Оглавление\nВведение……………12',
    '', '# Первый раздел\n'+first.join(' '), '', '## Второй раздел\n'+last.join('\n'), ''];
  const rows=summarize(pages);
  assert.deepEqual([...new Set(rows.map(r=>r.page))],[4,6]);
  assert.equal(rows[0].title,'Первый раздел');
  assert.equal(rows.at(-1).title,'Второй раздел');
  assert.deepEqual(summarize(pages),rows);
  assert.deepEqual(summarize([...pages,last.join('\n')]),rows);
});

test('Нумерованные предложения сохраняются, заголовок не подменяется пунктами списка',()=>{
  const pages=[facts(3,10).map((text,i)=>(i+1)+'. '+text).join('\n')];
  const rows=summarize(pages);
  assert.ok(rows.every(row=>!row.title&&row.text.startsWith('Параметр')));
});

test('Один текстовый файл с нумерацией тем не отбрасывается как оглавление',()=>{
  const sections=Array.from({length:6},(_,i)=>
    (i+1)+'. Условия измерения параметров участка '+(i+1)+'\n'+facts(i).join('\n'));
  const rows=summarize([sections.join('\n')],'short');
  assert.equal(new Set(rows.map(row=>row.title)).size,6);
});

test('Восстанавливаются переносы в заголовке и определении, формулы остаются в своём разделе',()=>{
  const pages=['1. Система измерения значений\nна учебном участке\n'+
    'Параметр — харак-\nтеристика исследуемой величины с учётом единиц измерения.\n'+
    '2. Время в пути\nS = V · t\nt = S / V\n'+
    '3. Табличные данные\n'+facts(0).join('\n')];
  const rows=summarize(pages);
  assert.equal(rows[0].title,'1. Система измерения значений на учебном участке');
  assert.ok(rows[0].text.includes('характеристика'));
  assert.equal(rows[1].title,'2. Время в пути');
  assert.match(rows[1].text,/S = V · t\s+t = S \/ V/);
});

test('Предпросмотр указывает заголовки без ответа и не выдаёт за них текст соседней темы',()=>{
  const pages=['47. Предыдущий вопрос\n'+facts(1).join('\n'),'48. Пропущенный вопрос\n49. Следующий вопрос\n'+facts(2).join('\n')];
  const {preview,rows}=analyze(pages);
  assert.deepEqual(preview.coverage,{total:3,included:2,empty:1,examples:[{title:'48. Пропущенный вопрос',page:2}]});
  assert.ok(rows.every(r=>!r.title.startsWith('48.')));
  assert.ok(preview.sample.length<rows.length);
  assert.ok(!('rows' in preview));
});

test('При превышении лимита остаются начало, середина и конец',()=>{
  const pages=Array.from({length:220},(_,i)=>'# Район '+i+'\n'+facts(i,4).join(' '));
  const rows=summarize(pages,'short');
  assert.deepEqual(analyze(pages,'short').preview.coverage,{total:220,included:55,empty:0,examples:[]});
  assert.equal(rows.length,55);
  assert.equal(rows[0].page,1);
  assert.ok(Math.abs(rows[27].page-110)<=1);
  assert.equal(rows[54].page,220);
  assert.ok(rows.every((x,i)=>!i||rows[i-1].page<x.page));
});

test('Большой документ без заголовков обрабатывается в исходном порядке',()=>{
  const pages=Array.from({length:400},(_,i)=>facts(i,60).join(' '));
  assert.ok(pages.join('').length<1_600_000);
  const rows=summarize(pages);
  assert.equal(rows.length,175);
  assert.ok(rows[0].page<=3&&rows.at(-1).page>=398);
  assert.equal(new Set(rows.map(row=>row.text)).size,rows.length);
});

test('Нечитаемый скан, обрывки и повтор одной фразы не продаются как выжимка',()=>{
  for(const pages of [[''],['1\n2\n3\n4\n5\n6\n7'],facts(1,4),[('Строка многократно повторяется без изменений.\n').repeat(50)]]){
    assert.throws(()=>summarize(pages),/мало связных предложений/);
  }
});
