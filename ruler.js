// Подвижная средняя полоса и визирка — независимые части линейки.
(() => {
  const {modes,round,solve,readings,log,sin,tan,switchUnits}=window.AeroRule;
  const el=id=>document.getElementById('nl-'+id);
  const panel=document.getElementById('nl10'),canvas=el('scale'),kind=el('kind');
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const left=41,height=246;
  const rows=[
    [6,43,1],[45,82,-1],[83,129,1],[130,166,1],[168,205,-1],[206,240,-1]
  ];
  const labels=['Путь / скорость','Время','Синусы','Тангенсы','Число','Корень'];
  let metric=false,task,frames=[],step=0,frame,manual=false,drag;
  let width,zoom=1,start=0,pitch,slide=0,cursor=1,scheduled=false;
  const ticks=[[],[],[],[],[],[]];
  const addTick=(row,value,position,rank,mark='')=>{
    ticks[row].push({position,rank,mark,label:String(+value.toFixed(2)).replace('.',','),
      supplement:row===2&&value<90?String(+(180-value).toFixed(2)).replace('.',','):''});
  };
  // Метки прореживаются при уменьшении только после вычисления их логарифмических координат.
  for(let n=0;n<3;n++)for(let i=100;i<1000;i++){
    const v=i*10**n/100;
    const rank=i===100?6:i%100===0?([200,500].includes(i)?5:4):i%50===0?3:i%10===0?2:i%5===0?1:0;
    const mark=v===60?'▲':v===36?'●':v===10||v===100?'□':'';
    for(const row of [0,1,4])addTick(row,v,log(v),row===1&&mark?8:rank,row===1?mark:'');
  }
  for(const row of [0,1,4])addTick(row,1000,3,6);
  for(let i=5;i<=900;i++){
    const a=i/10;
    const rank=[5,10,30,45,60,90].includes(a)?6:i%100===0?5:i%50===0?4:i%10===0?3:i%5===0?2:0;
    addTick(2,a,log(100*sin(a)),rank);
    if(a<=85)addTick(3,a,log(100*tan(a)),a===45?8:rank,a===45?'▲':'');
  }
  for(let i=100;i<=3162;i++){
    const v=i/100,rank=i%100===0?([1,2,5,10,20,30].includes(v)?6:4):i%50===0?3:i%10===0?2:0;
    addTick(5,v,2*log(v),rank);
  }
  for(const row of ticks)row.sort((a,b)=>b.rank-a.rank||a.position-b.position);

  const xAt=p=>left+(p-start)*pitch;
  const posAt=x=>start+(x-left)/pitch;
  function drawScale(ctx,index){
    const [top,bottom,dir]=rows[index],axis=dir===1?bottom:top;
    const off=index>0&&index<4?slide:0;
    const taken=new Uint8Array(width+5),printed=[];
    ctx.font='600 12px Arial, sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    // У приоритетных штрихов числовые подписи должны оставаться видны и на телефоне.
    const priority=!manual&&frame.scales.includes(index+1)?ticks[index].filter(t=>
      t.rank>=2&&(Math.abs(t.position+off-cursor)<1e-8||
      frame.origin!==null&&Math.abs(t.position+off-frame.origin)<1e-8)):[];
    for(const t of priority.length?priority.concat(ticks[index]):ticks[index]){
      const x=xAt(t.position+off),k=Math.round(x);
      if(x<26||x>width-2||taken[k])continue;
      const line=t.rank>=4?12:t.rank>=2?8:4;
      const color=t.mark?'#ab3023':'#25241f';
      ctx.fillStyle=color;
      ctx.fillRect(k,axis-dir*line,t.mark?2:1,dir*line);
      taken.fill(1,k-2,k+3);
      if(t.rank<2)continue;
      const span=Math.max(t.label.length,t.supplement.length)*3.5+3;
      if(x-span<25||x+span>width||printed.some(([a,b])=>x+span>a&&x-span<b))continue;
      printed.push([x-span,x+span]);
      const y=axis-dir*21;
      if(t.mark==='□'){ctx.strokeStyle=color;ctx.strokeRect(k-span+1,y-8,2*span-2,15)}
      if(t.mark==='▲'||t.mark==='●')ctx.fillText(t.mark,k,axis-dir*6);
      ctx.fillText(t.label,k,y);
      if(t.supplement){ctx.fillStyle='#a4372e';ctx.fillText(t.supplement,k,y-16)}
    }
  }
  function draw(){
    scheduled=false;
    if(!panel.open||!frame||!canvas.clientWidth)return;
    width=canvas.clientWidth;
    const pixelRatio=Math.min(window.devicePixelRatio||1,3);
    pitch=(width-left-20)*zoom/3;
    canvas.width=Math.round(width*pixelRatio);
    canvas.height=Math.round(height*pixelRatio);
    const ctx=canvas.getContext('2d');
    ctx.scale(pixelRatio,pixelRatio);
    ctx.fillStyle='#f8efd5';ctx.fillRect(0,0,width,height);
    ctx.fillStyle='#665f51';ctx.fillRect(0,43,width,125);
    const panelLeft=xAt(slide-0.065),panelRight=xAt(slide+3.065);
    const grad=ctx.createLinearGradient(0,45,0,166);
    grad.addColorStop(0,'#dcd0af');grad.addColorStop(.09,'#f1e7ca');
    grad.addColorStop(.8,'#f2e7cb');grad.addColorStop(1,'#e1d4b1');
    ctx.fillStyle=grad;ctx.fillRect(panelLeft,45,panelRight-panelLeft,121);
    ctx.fillStyle='#a59b81';
    ctx.fillRect(Math.max(0,panelLeft),82,Math.min(width,panelRight)-Math.max(0,panelLeft),1);
    ctx.fillRect(0,205,width,1);
    for(let i=0;i<6;i++)drawScale(ctx,i);
    ctx.fillStyle='#e2d6b7';ctx.fillRect(0,0,26,height);
    ctx.fillStyle='#ada386';ctx.fillRect(26,0,1,height);
    for(let i=0;i<6;i++){
      const y=(rows[i][0]+rows[i][1])/2;
      ctx.beginPath();ctx.arc(13,y,9,0,Math.PI*2);
      ctx.fillStyle=frame.scales.includes(i+1)?'#1b559d':'#776e59';ctx.fill();
      ctx.font='bold 12px Arial, sans-serif';ctx.fillStyle='#fff';ctx.fillText(i+1,13,y);
    }
    if(frame.origin!==null&&Math.abs(slide-frame.slide)<1e-8){
      const x=xAt(frame.origin);
      if(x>=27&&x<width){
        ctx.strokeStyle='#155cbe';ctx.setLineDash([5,3]);ctx.lineWidth=1.6;
        ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke();ctx.setLineDash([]);
      }
    }
    const x=xAt(cursor);
    if(x>=27&&x<=width){
      ctx.fillStyle='rgba(180,216,240,.15)';ctx.fillRect(x-14,0,28,height);
      ctx.strokeStyle='rgba(80,87,90,.5)';ctx.lineWidth=1;ctx.strokeRect(x-14,0,28,height);
      ctx.fillStyle='#c9262b';ctx.fillRect(x-0.8,0,1.6,height);
      for(const y of [0,height-6])ctx.fillRect(x-14,y,28,6);
    }
    el('fit').textContent=round(zoom,1)+'×';
    el('minus').disabled=zoom<=1;
    el('plus').disabled=zoom>=16;
    const values=readings(cursor,slide);
    for(const [i,n] of values.entries()){
      const node=el('readings').children[i];
      node.classList.toggle('nl-active',frame.scales.includes(i+1));
      node.lastElementChild.textContent=n===null?'—':i===2?round(n,1)+'°'+(n<89.95?' / '+round(180-n,1)+'°':''):
        i===3?round(n,1)+'°':round(n,2);
    }
  }
  function repaint(){
    if(!scheduled){scheduled=true;requestAnimationFrame(draw)}
  }
  function setView(z,center=cursor){
    zoom=clamp(z,1,16);start=clamp(center-1.5/zoom,0,3-3/zoom);
    repaint();
  }
  function showStep(index){
    step=index;frame=frames[index];manual=false;
    slide=frame.slide;cursor=frame.cursor;
    el('result').textContent=frame.result;
    el('guide').textContent=frame.guide;
    el('reset').hidden=true;
    Array.from(el('steps').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    const anchor=frame.origin??cursor;
    const fit=Math.min(canvas.clientWidth<500?3:2,2.2/Math.max(.1,Math.abs(anchor-cursor)));
    setView(Math.max(1,Math.floor(fit*2)/2),(anchor+cursor)/2);
  }
  function move(part,delta,from){
    if(part==='pan'){
      start=clamp(from.start-delta,0,3-3/zoom);
    }else{
      if(part==='slide')slide=clamp(from.slide+delta,-3,3);
      else cursor=clamp(from.cursor+delta,0,3);
      if(!manual){
        manual=true;
        el('result').textContent='Ручной режим';
        el('guide').textContent='Под красной линией видны значения шкал. Передвигайте среднюю полосу, чтобы совместить деления.';
        el('reset').hidden=false;
      }
      if(cursor<start||cursor>start+3/zoom)setView(zoom);
    }
    repaint();
  }
  function pointer(e){
    const box=canvas.getBoundingClientRect();
    return {x:e.clientX-box.left,y:e.clientY-box.top};
  }
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||!pitch)return;
    const {x,y}=pointer(e);
    const part=Math.abs(x-xAt(cursor))<=16?'cursor':y>=43&&y<168?'slide':'pan';
    drag={x,y,part,cursor,slide,start,id:e.pointerId,moved:false};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=pointer(e).x-drag.x;
    if(!drag.moved&&Math.abs(dx)<3)return;
    drag.moved=true;
    move(drag.part,dx/pitch,drag);
  };
  canvas.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(!drag.moved)move('cursor',posAt(pointer(e).x)-cursor,{cursor});
    drag=null;
  };
  canvas.onlostpointercapture=canvas.onpointercancel=()=>{drag=null};
  canvas.onkeydown=e=>{
    if(['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();
      move(e.shiftKey?'slide':'cursor',(e.key==='ArrowRight'?1:-1)*(e.altKey?0.2:1)/pitch,{cursor,slide});
    }else if(['+','=','-'].includes(e.key)){
      e.preventDefault();setView(e.key==='-'?zoom/2:zoom*2);
    }
  };
  el('plus').onclick=()=>setView(zoom*2);
  el('minus').onclick=()=>setView(zoom/2);
  el('fit').onclick=()=>setView(1);
  el('reset').onclick=()=>showStep(step);

  function freeMode(){
    el('work').hidden=false;
    el('steps').replaceChildren();
    el('error').textContent='';
    el('result').textContent='Ручной режим';
    el('guide').textContent='Двигайте визирку и среднюю полосу вручную или введите числа и нажмите «Выставить шкалы».';
    el('reset').hidden=true;
    manual=true;
    frame={origin:null,slide,scales:[]};
    repaint();
  }
  function calculate(){
    freeMode();
    try{
      const args=Array.from(el('fields').querySelectorAll('input'),input=>input.value);
      frames=solve(kind.value,args,metric);
      const choices=el('steps');
      choices.replaceChildren();
      if(frames.length>1)frames.forEach((f,i)=>{
        const button=document.createElement('button');
        button.textContent=(i+1)+'. '+f.title;
        button.onclick=()=>showStep(i);
        choices.append(button);
      });
      el('work').hidden=false;
      showStep(0);
    }catch(error){el('error').textContent=error.message}
  }
  function fields(values){
    const [,names,defaults]=modes[kind.value];
    el('fields').replaceChildren();
    el('unit').hidden=!names.some(s=>/уз|нм/.test(s));
    el('unit').textContent=metric?'км/ч · км':'уз · нм';
    names.forEach((name,i)=>{
      const label=document.createElement('label'),input=document.createElement('input');
      label.textContent=metric?name.replace('уз','км/ч').replace('нм','км'):name;
      input.inputMode='decimal';input.autocomplete='off';
      input.value=String((values||defaults)[i]).replace('.',',');
      input.oninput=freeMode;
      label.append(input);el('fields').append(label);
    });
  }
  function fillTask(){
    if(!task)return;
    metric=false;kind.value=task.kind;fields(task.values);freeMode();
    el('hint').textContent='Данные перенесены. Выставьте шкалы.';
  }
  window.setRuleTask=next=>{
    task=next;
    el('context').hidden=next===undefined;
    el('import').hidden=!task;
    el('hint').textContent=task?'Перенести исходные числа в линейку':'Для радиокомпаса достаточно сложения и вычитания углов.';
    metric=false;
    kind.value=task?.kind||'distance';
    fields(task?task.values.map(()=>''):null);
    if(next!==undefined){slide=0;cursor=1.5;setView(1);freeMode()}else calculate();
  };
  for(const [id,[name]] of Object.entries(modes))kind.append(new Option(name,id));
  el('readings').innerHTML=labels.map((s,i)=>'<div><small>'+(i+1)+' · '+s+'</small><b></b></div>').join('');
  kind.onchange=()=>{
    fields();calculate();
    if(task)el('hint').textContent='Перенести исходные числа в линейку';
  };
  el('unit').onclick=()=>{
    const current=Array.from(el('fields').querySelectorAll('input'),input=>input.value);
    metric=!metric;
    fields(switchUnits(kind.value,current,metric));
    if(!manual&&current.every(v=>v.trim()))calculate();else freeMode();
  };
  el('import').onclick=fillTask;
  el('form').onsubmit=e=>{e.preventDefault();calculate()};
  panel.ontoggle=repaint;
  if(window.ResizeObserver)new ResizeObserver(repaint).observe(canvas);
  window.addEventListener('resize',repaint);
  window.setRuleTask();
})();
