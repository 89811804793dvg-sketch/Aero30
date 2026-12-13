// Общий алгоритм сервера и предпросмотра в статической сборке.
(() => {
const stop = new Set('также более можно между нужно когда такой таким этого которые который после необходимо будут чтобы только может если случае поэтому очень быть этом для при его или это как чем них нам она эти так над без они уже все тем что мы есть под где'.split(' '));
function terms(line) {
  return [...new Set((line.toLowerCase().replaceAll('ё','е').match(/\p{L}{3,}/gu)||[])
    .filter(x=>!stop.has(x)).map(x=>x.length>6?x.slice(0,6):x))];
}

function cleanPages(pages) {
  const repeats = new Map();
  let contentsEnd=-1;
  const cleaned=pages.map((page,p)=>{
    const lines=page.normalize('NFC').replace(/(\p{L})[-\u00ad][ \t]*\r?\n[ \t]*(?=\p{Ll})/gu,'$1')
      .replace(/\u00ad/g,'')
      .split(/\r?\n/).map(x=>x.trim().replace(/\s+/g,' '))
      .filter(x=>x&&!/^(?:стр(?:аница)?\.?\s*)?\d{1,4}(?:\s*(?:из|\/)\s*\d+)?$/i.test(x));
    // Убираем титульные листы и оглавление из начала учебника.
    if(pages.length>5&&p<10&&p<pages.length/3&&(lines.filter(x=>/[.·…]{4}|^\d+[.)][\d.]*\s+.+ \d{1,4}$/.test(x)).length>=5||
        /^(оглавление|содержание)$/i.test(lines[0])))contentsEnd=p;
    // Повторяющаяся строка в середине страницы ещё не означает колонтитул.
    if(pages.length>=3)for(const line of new Set([lines[0],lines.at(-1)])){
      if(line&&line.length<100)repeats.set(line,(repeats.get(line)||0)+1);
    }
    return lines;
  });
  return cleaned.map((lines,p)=>p<=contentsEnd?[]:lines.filter((line,i)=>
    !/[.·…]{4}/.test(line)&&((i>0&&i<lines.length-1)||!(repeats.get(line)>=Math.max(3,pages.length*.25)))));
}

const definition=/\s[-–—]|[-–—]\s|называ|определя|означа|характеризу|состоит|зависит|позволя|равн[аоы]|следовательно|важно|отлича/i;
const numeric=/^([1-9]\d{0,2})([.)])\s*(\p{Lu}.*)$/u;
const item=/^(?:[•●▪*–—-]\s+|\d{1,3}(?:\.\d{1,3})?[.)](?!\d)\s*|\p{L}\)\s*)/u;
const equation=/^[\p{L}∆Δ][\p{L}\d∆Δ′'._() ]{0,18}=\s*[^=]/u;
const incomplete=/ (от|и|в|к|до|по|при|из|на|под|для|или|с|а|что|когда|где|если|который|которых|не)$/i;

function headings(pages) {
  // Отличаем нумерацию глав от внутренних списков, начинающихся снова с 1.
  const numbers={'.':new Map(),')':new Map()}, strong=new Map(), caps=new Map(), sub=new Map();
  let index=0;
  for(const lines of pages)for(let i=0;i<lines.length;i++,index++){
    const line=lines[i];
    if(line.length>155)continue;
    if(/^#{1,6}\s+\S/.test(line)||/^(?:глава|раздел|тема|вопрос)\s+№?\s*\d+(?:[.:–—]|\s[-–—]|$)/iu.test(line)){
      strong.set(index,line.replace(/^#+\s*/,''));
    } else if(/^\d{1,3}\. ?\d{1,3}\.?\s+\p{Lu}/u.test(line)&&!line.includes('=')){
      sub.set(index,line);
    } else if(/^\p{Lu}[\p{Lu} 0-9-]{5,}$/u.test(line)){
      caps.set(index,line);
    } else {
      const match=numeric.exec(line);
      if(!match)continue;
      const [,number,delimiter,body]=match, list=numbers[delimiter];
      if(list.has(number)||body.length<3||/[=;]|[:!]$|\s[-–—]\s/u.test(body)||
         /(?:^|\. )(?:Это|Они|Он|Она|Для|Мы|В этом|Таким образом|При этом|Если) /u.test(body)||
         /(?:является|позволяет|состоит|зависит|означает|называется|можно|необходимо|определяет) /i.test(body))continue;
      const next=lines[i+1]||'';
      if(/^[а-яa-z]\.\s/u.test(next))continue;
      list.set(number,index);
    }
  }
  const main=numbers['.'].size>=numbers[')'].size?numbers['.']:numbers[')'];
  if(strong.size)return strong;
  if(main.size>=2&&main.size>sub.size&&main.size*2<=index){
    for(const i of main.values())strong.set(i,null);
  }
  return strong.size?strong:sub.size?sub:caps;
}

function candidates(pages) {
  const linesByPage=cleanPages(pages),titles=headings(linesByPage);
  const seen=new Set(),rows=[],sections=[];
  let index=0, title='', section=0;
  linesByPage.forEach((lines,p)=>{
    let paragraph='';
    function add(s,formula=false) {
      if(s.length>470||s.length<(formula?7:25)||seen.has(s)||/[:,=]$/.test(s)||s===title.replace(item,''))return;
      const words=terms(s);
      if(!formula&&(words.length<3||/^(рис(?:унок)?\.?|таблица|схема)\s*\d/i.test(s)||
          /^(дано|найти):/i.test(s)||incomplete.test(s)||
          s.match(/\p{L}/gu)?.length<s.length*.48))return;
      seen.add(s);
      rows.push({s,words,title,section,page:p+1,index:rows.length,formula});
    }
    function flush(){
      if(!paragraph)return;
      for(const sentence of paragraph.split(/(?<=[.!?…])\s+(?=[А-ЯЁA-Z0-9«])/u)){
        add(sentence.trim().replace(item,''));
      }
      paragraph='';
    }
    for(let i=0;i<lines.length;i++,index++){
      const line=lines[i];
      if(titles.has(index)){
        flush();
        title=titles.get(index)??line.replace(/\.\s+\(\p{Lu}{4,}\)$/u,'').replace(/^(\d+[.)])(?=\p{Lu})/u,'$1 ');
        // В PDF формулировка вопроса часто переносится на следующую строку.
        const next=lines[i+1];
        if(!line.startsWith('#')&&next&&!titles.has(index+1)&&next.length<65&&
            !/[=;:]|\s[-–—]\s/u.test(next)&&(
              (/^\p{Ll}/u.test(next)&&!/[.!?]$/.test(line))||
              (line.length>50&&/^(?:\(|\p{Lu}{2,}\.)/u.test(next))||
              (line.length>55&&next.split(' ').length<=4&&next.endsWith('.')&&!definition.test(next)))){
          title+=' '+next;i++;index++;
        }
        sections.push({title,page:p+1});
        section++;
        continue;
      }
      const plain=line.replace(/^\d+\.\d+\.?\s+/,'').replace(item,'');
      if(plain.length<130&&equation.test(plain)&&!paragraph.startsWith('(')){
        flush();
        let formulas=plain;
        // Сохраняем вместе короткие последовательные строки математической выкладки.
        while(formulas.length<150&&lines[i+1]&&!titles.has(index+1)){
          const next=lines[i+1].replace(/^\d+\.\d+\.?\s+/,'').replace(item,'');
          if(next.length>=100||!equation.test(next))break;
          formulas+='   '+next;i++;index++;
        }
        add(formulas,true);continue;
      }
      // Проверяем только предыдущую строку, чтобы не перечитывать целый
      // абзац на каждом переносе в больших текстовых файлах без пунктуации.
      const prev=lines[i-1];
      if(paragraph&&(item.test(line)||/[.!?;…:]$/.test(prev)||
          (/^\p{Lu}/u.test(line)&&!/[—–,:-]$/u.test(prev)&&!incomplete.test(prev)&&
           (!/^\p{Lu}{2}/u.test(line)||/^.{1,55}[-–—]\s+/u.test(line))))){
        flush();
      }
      paragraph+=(paragraph?' ':'')+line;
    }
    flush();
  });
  return {rows,sections};
}

// Приоритет у содержащих определение фраз, связанных с темой раздела.
function rank(rows){
  const counts=new Map();
  for(const x of rows)for(const w of x.words)counts.set(w,(counts.get(w)||0)+1);
  let topic;
  for(const x of rows){
    const first=x.section!==rows[x.index-1]?.section;
    if(first)topic=new Set(terms(x.title));
    const frequent=x.words.reduce((a,w)=>a+Math.log(1+counts.get(w)),0)/Math.sqrt(x.words.length||1);
    const matches=x.words.filter(w=>topic.has(w)).length;
    x.score=(frequent+Math.min(matches,3)*5+(definition.test(x.s)?7:0)+(first?10:0)) *
      (x.s.length>220 ? .65 : 1) * (/^[А-ЯA-ZЁ«]/u.test(x.s) ? 1 : .65) *
      (x.formula ? .65 : 1) * (x.s.length<55&&!definition.test(x.s) ? .45 : 1);
  }
}

function analyze(pages, detail='full'){
  const {rows,sections}=candidates(pages);
  if(rows.length<5)throw new Error('В тексте мало связных предложений. Нужны хотя бы пять. Для сканов сначала распознайте текст.');
  rank(rows);
  const short=detail==='short', target=Math.min(short?55:175,Math.max(3,Math.ceil(rows.length*(short ? .12 : .29))));
  const groups=[];
  for(const row of rows){
    if(row.section!==rows[row.index-1]?.section)groups.push([]);
    groups.at(-1).push(row);
  }
  // Для сплошного текста берём фрагменты по всему документу.
  if(groups.length===1){
    groups.length=0;
    const size=Math.max(3,Math.ceil(rows.length/target));
    for(let i=0;i<rows.length;i+=size)groups.push(rows.slice(i,i+size));
  }
  // Если разделов больше лимита, оставляем начало, середину и конец.
  const chosen=new Set();
  for(let i=0;i<Math.min(groups.length,target);i++){
    const group=groups.length>target?groups[Math.round(i*(groups.length-1)/(target-1))]:groups[i];
    chosen.add(group.reduce((best,row)=>row.score>best.score?row:best));
  }
  if(chosen.size<target){
    for(const row of [...rows].sort((a,b)=>b.score-a.score)){
      if(chosen.size>=target)break;
      if(chosen.has(rows[row.index-1])&&chosen.has(rows[row.index+1]))continue;
      chosen.add(row);
    }
  }
  const selected=rows.filter(x=>chosen.has(x));
  const present=new Set(rows.map(x=>x.section));
  const included=new Set(selected.map(x=>x.section));
  const missing=sections.filter((_,i)=>!present.has(i+1));
  const result=selected.map(({s,title,page})=>({text:s,title,page}));
  const coverage={
    total:sections.length,
    included:sections.filter((_,i)=>included.has(i+1)).length,
    empty:missing.length,
    examples:missing.slice(0,3)
  };
  const sample=result.slice(0,Math.min(3,Math.max(1,Math.floor(result.length/4))));
  return {rows:result,preview:{count:result.length,sample,coverage}};
}

const summarize=(pages,detail)=>analyze(pages,detail).rows;
if(typeof module!=='undefined'&&module.exports)module.exports={summarize,analyze};
else window.aeroPreview=(pages,detail)=>analyze(pages,detail).preview;
})();
