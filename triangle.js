// По мотивам листа «НТС задачи». Длины и направления подобраны для тренировки.
function mountTriangle(container) {
  const vectors = ['Vи', 'W', 'U'];
  const bearings = ['МК', 'ФМПУ', 'δн.м'];
  const colors = ['var(--blue)', 'var(--green)', 'var(--red)'];
  // В каждой строке заданы два вектора в виде [скорость в узлах, угол в градусах].
  const examples = [
    [[200, 135], null, [50, 55]],
    [null, [236, 320], [65, 255]],
    [[220, 320], null, [55, 102]],
    [null, [184, 128], [52, 48]],
    [[240, 145], [208, 161], null],
    [null, [210, 270], [56, 0]],
    [[186, 356], [193, 13], null],
    [[198, 205], null, [62, 90]],
    [[235, 32], [267, 23], null]
  ];
  const rad = Math.PI / 180;
  const wrap = a => (a % 360 + 360) % 360;
  const signed = a => wrap(a + 180) - 180;
  const fmt = value => String(Math.round(value * 10) / 10).replace('.', ',');
  const degrees = value => fmt(value) + '°';
  const polar = (speed, angle) => ({speed, angle, x: speed*Math.sin(angle*rad), y: speed*Math.cos(angle*rad)});

  function solve(example) {
    const missing = example.indexOf(null);
    const list = example.map(pair => pair && polar(...pair));
    const [a,b] = [[1,2], [0,2], [1,0]][missing];
    const sign = missing === 1 ? 1 : -1;
    const x = list[a].x + sign * list[b].x;
    const y = list[a].y + sign * list[b].y;
    list[missing] = {...polar(Math.hypot(x,y), wrap(Math.atan2(x,y)/rad)), x, y};
    const [k,p,d] = list.map(v => v.angle);
    // Углы от магнитного севера идут по часовой стрелке, разности — со знаком.
    const angles = [
      ['МК', 0, k, 'Магнитный курс от севера к Vи'],
      ['ФМПУ', 0, p, 'Фактический магнитный путевой угол от севера к W'],
      ['УС', k, signed(p-k), 'Угол сноса от Vи к W. УС = ФМПУ − МК'],
      ['УВ', p, signed(d-p), 'Угол ветра от W к U. УВ = δн.м − ФМПУ'],
      ['КУВ', k, signed(d-k), 'Курсовой угол ветра от Vи к U. КУВ = δн.м − МК']
    ];
    return {missing, list, a, b, angles, op: sign === 1 ? '+' : '−'};
  }

  // На экране ось Y направлена вниз. Размеры всех стрелок задаёт один масштаб.
  function compass(task, show, angle) {
    const {list, missing, angles} = task;
    const scale = 103 / Math.max(...list.map(v=>v.speed));
    const points = list.map(v => [v.x*scale, -v.y*scale]);
    const origin = [0,0];
    const at = (bearing, radius) => [radius*Math.sin(bearing*rad), -radius*Math.cos(bearing*rad)];
    const line = (p,q,style) => '<path d="M'+p+' L'+q+'" '+style+'/>';
    const text = ([x,y],s,color) => '<text x="'+x+'" y="'+(y+5)+'" fill="'+color+
      '" font-weight="650" stroke="var(--inset)" stroke-width="4" paint-order="stroke">'+s+'</text>';
    let drawing = '<circle r="130" fill="none" stroke="var(--line)"/>';
    for (let i=0; i<360; i+=10) {
      drawing += line(at(i,i%30 ? 126 : 122),at(i,130),'stroke="var(--mut)"');
    }
    ['См','В','Ю','З'].forEach((label,i)=>{
      drawing += text(at(i*90,145), label, 'var(--mut)');
      drawing += line(origin,at(i*90,120),'stroke="var(--line)" stroke-dasharray="3 4"');
    });
    if (show) {
      const [,start,sweep] = angles[angle];
      const end = start + sweep;
      const dir = Math.sign(sweep);
      for (const bearing of [start,end])
        drawing += line(origin,at(bearing,117),'stroke="var(--mut)" stroke-dasharray="3 4"');
      drawing += '<path d="M'+at(start,116)+' A116,116 0 '+(Math.abs(sweep)>180?1:0)+' '+(dir>0?1:0)+' '+at(end,116)+
        '" fill="none" stroke="var(--fg)" stroke-width="2"/><polygon points="'+
        [at(end,116),at(end-dir*4,111),at(end-dir*4,121)].join(' ')+'" fill="var(--fg)"/>';
      drawing += line(origin,points[2],'stroke="'+colors[2]+'" stroke-width="2" stroke-dasharray="4 4"');
    }
    const [[vx,vy],[wx,wy]] = points;
    const orientation = Math.sign(vx*wy-vy*wx);
    let labels = '';
    list.forEach((v,i)=>{
      if (!show && i===missing) return;
      const color = colors[i];
      // Когда две заданные стрелки выходят из нуля, подписи ставим снаружи угла.
      // В разобранном треугольнике переносим U в конец Vи.
      const start = show && i===2 ? points[0] : origin;
      const end = show && i===2 ? points[1] : points[i];
      const outside = show ? i!==1 : i===Math.min(task.a,task.b);
      const side = outside ? orientation : -orientation;
      const position = (along,across) => {
        const [dx,dy] = at(v.angle,along);
        const [sx,sy] = at(v.angle-90,across);
        return [start[0]+dx+sx,start[1]+dy+sy];
      };
      const len = v.speed*scale;
      drawing += line(start, position(len-7,0), 'stroke="'+color+'" stroke-width="3"');
      drawing += '<polygon points="'+[end,position(len-10,-5),position(len-10,5)].join(' ')+'" fill="'+color+'"/>';
      labels += text(position(len*.6,side*16),vectors[i],color);
    });
    return '<svg viewBox="-160 -160 320 320" width="100%" role="img" aria-label="'+
      (show?'Решение. Выделен угол '+angles[angle][0]:'Два заданных вектора')+
      '" style="display:block;max-width:380px;margin:12px auto;background:var(--inset);border-radius:16px;font-size:16px;text-anchor:middle">'+
      drawing+'<circle r="3" fill="var(--fg)"/>'+labels+'</svg>';
  }

  container.innerHTML = `<div class="box">
    <p class="mut">По мотивам листа «НТС задачи». Числа подобраны для тренировки. Магнитный север вверху, углы отсчитываем по часовой стрелке. Ветер U направлен туда, куда дует.</p>
    <select aria-label="Вариант задачи">${examples.map((e,i)=>
      '<option value="'+i+'">Вариант '+(i+1)+' из 9 · найти '+vectors[e.indexOf(null)]+'</option>').join('')}</select>
    <div class="tabs"><button type="button" data-part="0">Условие</button><button type="button" data-part="1">Разбор</button></div>
    <div data-given></div>
    <div data-chart></div>
    <form>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:10px">
        <label><span data-speed></span><input name="speed" inputmode="decimal" autocomplete="off" required></label>
        <label><span data-bearing></span><input name="bearing" inputmode="decimal" autocomplete="off" required></label>
      </div>
      <p class="mut">Допуск по скорости ±1 уз, по направлению ±1°.</p>
      <button class="pri">Проверить</button>
      <button type="button" data-explain>Показать решение</button>
      <p role="status"></p>
    </form>
    <div data-solution hidden>
      <p class="mut">Вектор U перенесён в конец Vи. Пунктир показывает его исходное направление. Выберите угол, чтобы увидеть его на схеме.</p>
      <div data-angles style="display:flex;flex-wrap:wrap"></div>
      <p data-caption aria-live="polite"></p>
      <div data-steps></div>
      <button class="pri" data-next type="button">Следующий вариант →</button>
    </div>
  </div>`;
  const el = selector => container.querySelector(selector);
  const form = el('form'), picker = el('select'), status = el('[role=status]');
  let task;
  function describe(i) {
    const v = task.list[i];
    return '<span style="color:'+colors[i]+'"><b>'+vectors[i]+'</b> = '+fmt(v.speed)+' уз · '+bearings[i]+' = '+degrees(v.angle)+'</span>';
  }
  function highlight(index) {
    el('[data-chart]').innerHTML = compass(task,true,index);
    el('[data-caption]').textContent = task.angles[index][3] + '.';
    el('[data-angles]').querySelectorAll('button').forEach((button,i)=>{
      button.classList.toggle('pri',i===index);
      button.setAttribute('aria-pressed',String(i===index));
    });
  }
  function switchPart(solution) {
    form.hidden = solution;
    el('[data-solution]').hidden = !solution;
    container.querySelectorAll('[data-part]').forEach((button,i)=>{
      button.classList.toggle('selected',Boolean(i)===solution);
      button.setAttribute('aria-pressed',String(Boolean(i)===solution));
    });
    if (solution) highlight(2);
    else el('[data-chart]').innerHTML = compass(task,false);
  }
  function selectTask() {
    task = solve(examples[Number(picker.value)]);
    const {list,missing,a,b,op,angles} = task;
    const v = list[missing];
    el('[data-given]').innerHTML = describe(a)+'<br>'+describe(b);
    el('[data-speed]').textContent = vectors[missing]+', уз';
    el('[data-bearing]').textContent = bearings[missing]+', °';
    form.reset();
    status.textContent = '';
    el('[data-angles]').innerHTML = angles.map(([name,,value],i)=>
      '<button type="button" data-angle="'+i+'" style="padding:8px 11px;font-size:16px">'+name+' '+degrees(value)+'</button>').join('');
    const expression = axis => '('+fmt(list[a][axis])+') '+op+' ('+fmt(list[b][axis])+') ≈ '+fmt(v[axis])+' уз';
    el('[data-steps]').innerHTML =
      '<p class="brief">'+describe(missing)+'</p><h3>Как получить ответ</h3>'+
      '<p>По правилу сложения векторов W = Vи + U.'+(missing===1?'':' Ищем '+vectors[missing]+' = '+vectors[a]+' '+op+' '+vectors[b]+'.')+'</p>'+
      '<p>Для скорости S с направлением α восточная составляющая x = S · sin α, северная y = S · cos α. Здесь α отсчитывается от севера.</p>'+
      '<p>x = '+expression('x')+'<br>y = '+expression('y')+'</p>'+
      '<p>Скорость √(x² + y²) ≈ '+fmt(v.speed)+' уз. Направление atan2(x, y) с приведением к диапазону от 0° до 360° равно '+degrees(v.angle)+'. Округление выполняем после расчёта.</p>'+
      '<p class="mut">Поворот вправо положителен, влево отрицателен. Проверка по модулю 360° даёт КУВ = УС + УВ. На схеме для разностей показан кратчайший поворот.</p>';
    switchPart(false);
  }
  picker.onchange = selectTask;
  form.onsubmit = event => {
    event.preventDefault();
    const read = name => Number(form.elements.namedItem(name).value.trim().replace(',','.'));
    const speed = read('speed'), bearing = read('bearing'), v = task.list[task.missing];
    const issues = [];
    if (!Number.isFinite(speed) || speed <= 0) issues.push('Введите положительную скорость.');
    else if (Math.abs(speed-v.speed)>1) issues.push('Проверьте длину вектора.');
    if (!Number.isFinite(bearing) || bearing<0 || bearing>360 || !form.elements.namedItem('bearing').value.trim())
      issues.push('Введите угол от 0° до 360°.');
    else if (Math.abs(signed(bearing-v.angle))>1) issues.push('Проверьте направление от магнитного севера.');
    status.style.color = issues.length?'var(--red)':'var(--green)';
    status.textContent = issues.join(' ') || 'Верно! Сравните построение с разбором.';
  };
  container.addEventListener('click', event=>{
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-angle')) highlight(+button.dataset.angle);
    if (button.hasAttribute('data-part')) switchPart(button.dataset.part==='1');
    if (button.hasAttribute('data-explain')) {
      switchPart(true);
      el('[data-chart]').scrollIntoView({block:'nearest'});
    }
    if (button.hasAttribute('data-next')) {
      picker.value = (Number(picker.value)+1)%examples.length;
      selectTask();
      container.scrollIntoView({block:'start'});
    }
  });
  selectTask();
}
