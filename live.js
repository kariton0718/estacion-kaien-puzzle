'use strict';
(() => {
  const $=id=>document.getElementById(id);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const {levels,step,solve}=Puzzle;
  const pieces=[
    ['sheep-a-large','ピンクの羊','ハート','#f52354','M12 22C-9 8 7-3 12 6C17-3 33 8 12 22Z'],
    ['sheep-b-large','クリームの羊','三日月','#8739e6','M16 2A10.4 10.4 0 1 0 22 17A10.4 10.4 0 0 1 16 2Z'],
    ['child-a-large','クローバーの仲間','クローバー','#009c64','M12 5C1-6-6 7 5 12C-6 17 1 30 12 19C23 30 30 17 19 12C30 7 23-6 12 5Z'],
    ['child-b-large','音符の仲間','音符','#de3c9d','M10 3L21 1V15A4.1 3.6 0 1 1 18 12V6L11 8V18A4.6 4 0 1 1 8 14V4Z'],
    ['story-trio','親指物語・3人','星','#ffac00','M12 1L15.4 8 23 9 17.5 14.6 19 22 12 18.4 5 22 6.5 14.6 1 9 8.6 8Z'],
    ['story-solo','親指物語・ひとり','ダイヤ','#166cdb','M12 1L22 12 12 23 2 12Z'],
    ['member-c-large','三角の仲間','三角','#ff6022','M12 2L23 21H1Z']
  ];
  const dirs=['上','右','下','左'], arrows=['↑','→','↓','←'], dx=[0,1,0,-1], dy=[-1,0,1,0];
  const board=$('board'), game=$('game'), stages=$('stages');
  let stage, level, state, history, selection, drag, worker, guide, route, feedbackTimer;
  const logo=$('logo');
  function fallbackTitle(){logo.hidden=true;logo.nextElementSibling.hidden=false;}
  logo.addEventListener('error',fallbackTitle);
  if(logo.complete&&!logo.naturalWidth)fallbackTitle();

  const passed=new Set(), recordKey='kaien.cleared.v3';
  function restore(){
    try{
      const values=JSON.parse(localStorage.getItem(recordKey)||'[]');
      for(const n of values)if(Number.isInteger(n)&&n>0&&n<=levels.length)passed.add(n-1);
    }catch{}
  }
  restore();
  function save(){
    restore();passed.add(stage);
    try{localStorage.setItem(recordKey,JSON.stringify([...passed].map(i=>i+1)));}catch{}
  }
  function showPage(group){
    [...stages.children].forEach((b,i)=>{b.hidden=Math.floor(i/5)!==group;});
    $('page').textContent=group?'‹ 1–5':'6–10 ›';
    $('page').setAttribute('aria-label',group?'ステージ1から5を表示':'ステージ6から10を表示');
    $('page').onclick=()=>showPage(1-group);
  }
  const buzz=$('buzz');
  const supportsBuzz=typeof navigator.vibrate==='function';
  if(supportsBuzz){
    const updateBuzz=()=>{$('vibration').hidden=reduced.matches;};
    updateBuzz();
    reduced.addEventListener?.('change',updateBuzz);
    buzz.checked=true;
    try{buzz.checked=localStorage.getItem('kaien.haptics')!=='off';}catch{}
    buzz.onchange=()=>{
      try{localStorage.setItem('kaien.haptics',buzz.checked?'on':'off');}catch{}
      if(!buzz.checked)try{navigator.vibrate(0);}catch{}
    };
  }
  function tactile(exited){
    if(!supportsBuzz||$('vibration').hidden||!buzz.checked||reduced.matches||document.hidden)return;
    try{
      if(!navigator.vibrate(exited?[11,32,13]:7))$('vibration').hidden=true;
    }catch{$('vibration').hidden=true;}
  }
  let first=true;
  try {first=!localStorage.getItem('kaien.swipe.v3');} catch {}
  function dismissDemo(){
    if(first){first=false;try{localStorage.setItem('kaien.swipe.v3','1');}catch{}}
    clearGuide();
  }
  function message(text=''){
    clearTimeout(feedbackTimer);
    $('message').textContent=text;
    if(text) feedbackTimer=setTimeout(()=>message(),1600);
  }
  function pinkSheep(){
    const fabric='M28 186L32 19H471V189L498 252L411 269L385 363Q365 450 280 485L220 490Q78 440 88 266L20 265Z '+
    'M207 217C162 237 150 296 153 345Q159 400 194 435Q236 480 292 442Q332 416 346 353Q358 263 304 223Q259 238 207 217Z '+
    'M181 170Q180 155 196 152Q213 154 204 167Q198 177 181 173Z M313 164Q318 156 331 163Q341 172 336 182Q316 188 313 164Z M204 192C201 134 313 135 314 194Q318 239 253 232Q207 228 204 192Z';
    return '<span class="portrait"><img draggable="false" src="./assets/sheep-a-large.png" alt=""><svg class="cloth" viewBox="0 0 512 512" aria-hidden="true"><path fill-rule="evenodd" d="'+fabric+'"/></svg></span>';
  }
  const image=k=>k===0?pinkSheep():k===4?'<span class="trio"><img draggable="false" alt="" src="./assets/story-trio.png"></span>':'<img draggable="false" alt="" src="./assets/'+pieces[k][0]+'.png">';
  const mark=k=>'<svg class="mark" viewBox="0 0 24 24" aria-hidden="true"><path d="'+pieces[k][4]+'"/></svg>';
  const cell=p=>board.children[p];
  function animate(el,frames,duration=145){
    if(!el||reduced.matches||!el.animate)return;
    const animation=el.animate(frames,{duration,easing:'cubic-bezier(.24,.72,.28,1)'});
    return animation;
  }
  function clearGuide(){
    guide=null;
    worker?.terminate();worker=null;
    $('hint').removeAttribute('aria-busy');
    board.querySelector('.cue')?.remove();
    board.querySelectorAll('.goal,.guide').forEach(b=>b.classList.remove('goal','guide'));
  }
  function reveal(i,d,demo=false){
    const origin=cell(state[i]);
    guide=[i,d];
    origin.classList.add('guide');
    cell(level.roads[state[i]][d]).classList.add('goal');
    const cue=document.createElement('span');cue.className='cue';
    cue.style.setProperty('--dx',dx[d]);cue.style.setProperty('--dy',dy[d]);
    cue.innerHTML=arrows[d]+(demo?'<svg><use href="#hand"/></svg>':'');
    origin.append(cue);
    $('readout').textContent=pieces[level.kinds[i]][1]+'を'+dirs[d]+'へ';
  }
  // If the search budget runs out, trace surviving pieces back over their own
  // valid moves, then use the initial solution. Exited pieces only free cells.
  function retrace(){
    let cursor=state;
    const path=[];
    function add(i,d){
      if(cursor[i]<0)return;
      const next=step(level,cursor,i,d);
      if(!next)return;
      path.push([i,d]);cursor=next;
    }
    for(let j=history.length-1;j>=0;j--){
      const previous=history[j];
      const i=cursor.findIndex((p,k)=>p>=0 && p!==previous[k]);
      if(i>=0)add(i,level.roads[cursor[i]].indexOf(previous[i]));
    }
    for(const [i,d] of solve(level,level.start).path)add(i,d);
    return cursor.every(p=>p<0)?path:null;
  }
  function movesLeft(){return level.budget-history.length;}
  function hint(){
    if(!$('finish').hidden)return;
    cancelDrag();dismissDemo();select(null);message();
    if(route?.length){reveal(...route[0]);return;}
    const snapshot=state;
    const show=path=>{
      if(snapshot!==state)return;
      clearGuide();
      path=path||retrace();
      if(path?.length>movesLeft()){
        message('手数が足りません。1手ずつ戻してみよう');
        return;
      }
      route=path;
      if(path?.length)reveal(...path[0]);
      else message('1手戻してから、もう一度ヒントをどうぞ');
    };
    $('hint').setAttribute('aria-busy','true');
    const fallback=()=>show(solve(level,state,30000).path);
    try{
      const current=new Worker('./hint.js?v=340');
      worker=current;
      current.onmessage=e=>{if(worker===current)show(e.data);};
      current.onerror=()=>{if(worker===current)fallback();};
      current.postMessage({level:stage,state});
    }catch{fallback();}
  }
  function select(i){
    selection=i;
    for(const b of board.children){
      const p=Number(b.dataset.pos), isSelected=i!=null&&state[i]===p;
      b.classList.toggle('selected',isSelected);
      b.classList.toggle('match',i!=null&&level.goals[i]===p);
      b.classList.toggle('possible',i!=null&&level.roads[state[i]].includes(p)&&!state.includes(p)&&!level.goals.includes(p));
      if(b.dataset.piece!=null)b.setAttribute('aria-pressed',String(isSelected));
    }
  }
  function draw(){
    const n=level.size;
    board.style.setProperty('--n',n);
    const fragment=document.createDocumentFragment();
    level.roads.forEach((_,p)=>{
      const x=p%n,y=Math.floor(p/n),i=state.indexOf(p),g=level.goals.indexOf(p);
      const b=document.createElement('button');
      b.className='cell'+((x+y)%2?' even':'')+(p===n-1?' last':'')+(p===n*(n-1)?' bottom':'');
      b.dataset.pos=p;
      let label=(y+1)+'行'+(x+1)+'列';
      if(level.map[y][x]==='#'){
        b.classList.add('wall');b.tabIndex=-1;label+=' 壁';
      }
      if(g>=0){
        const k=level.kinds[g];
        b.classList.add('portal');
        b.dataset.gate=g;
        b.innerHTML='<span class="gate'+(state[g]<0?' used':'')+'" style="--tone:'+pieces[k][3]+'">'+mark(k)+'</span>';
        label+=' '+pieces[k][2]+'ゲート'+(state[g]<0?' 通過済み':'');
      }
      if(i>=0){
        const k=level.kinds[i],info=pieces[k];
        b.dataset.piece=i;
        b.insertAdjacentHTML('beforeend','<span class="piece'+(info[0].startsWith('story')?' story':'')+'" style="--tone:'+info[3]+'">'+image(k)+'<span class="badge">'+mark(k)+'</span></span>');
        label+=' '+info[1]+' '+info[2];
        if(g>=0)b.classList.add('covered');
      }else b.tabIndex=-1;
      b.setAttribute('aria-label',label);
      fragment.append(b);
    });
    board.replaceChildren(fragment);
    select(selection);
    const remaining=state.filter(p=>p>=0).length;
    $('cast').innerHTML=level.kinds.map((k,i)=>'<div class="slot'+(state[i]<0?' lit':'')+'" style="--tone:'+pieces[k][3]+'" aria-label="'+pieces[k][2]+(state[i]<0?' 点灯':'')+'">'+(state[i]<0?image(k):mark(k))+'</div>').join('');
    $('left').innerHTML='あと<strong>'+remaining+'</strong>駒';
    const exhausted=remaining>0 && movesLeft()===0;
    $('steps').textContent='残り'+movesLeft()+'手';
    $('steps').classList.toggle('low',movesLeft()<=3&&remaining>0);
    $('undo').disabled=!history.length;
    $('hint').disabled=!remaining||exhausted;
    if(!remaining)save();
    $('current').textContent='STAGE '+(stage+1);
    [...stages.children].forEach((b,i)=>{
      b.classList.toggle('passed',passed.has(i));
      b.setAttribute('aria-current',stage===i?'step':'false');
    });
    $('finish').hidden=remaining>0&&!exhausted;
    board.inert=!$('finish').hidden;
    $('recover').hidden=!exhausted;
    music.show(!remaining);
    if(exhausted){
      $('bravo').textContent='手数切れ';
      $('result').textContent='開演まで あと'+remaining+'駒';
      $('next').textContent='再挑戦';
    }else if(!remaining){
      $('bravo').textContent=stage===levels.length-1?'千秋楽、開演！':'開演！';
      $('result').textContent='STAGE '+(stage+1)+'　✦　'+history.length+'手で到着';
      $('next').textContent=stage===levels.length-1?'もう一度遊ぶ':'次のステージへ　→';
    }
  }
  function sparkle(p,final){
    if(reduced.matches)return;
    const box=game.getBoundingClientRect(),tile=cell(p).getBoundingClientRect();
    for(let j=0;j<(final?28:10);j++){
      const dot=document.createElement('i');
      dot.style.background=['#ffd443','#ff6340','#fff9d8','#3cd1bd'][j%4];
      dot.style.left=(final?Math.random()*box.width:tile.left-box.left+tile.width/2)+'px';
      dot.style.top=(final?0:tile.top-box.top+tile.height/2)+'px';
      $('burst').append(dot);
      const a=j*2.4;
      const flight=animate(dot,[{transform:'scale(.4)'},{opacity:1,offset:.55},{transform:'translate('+Math.cos(a)*72+'px,'+(final?box.height:Math.sin(a)*72)+'px) rotate(250deg)',opacity:0}],final?650+Math.random()*260:340);
      if(flight)flight.onfinish=()=>dot.remove();else dot.remove();
    }
  }
  function attempt(i,d,offset=[0,0],keyboard=false){
    if(!$('finish').hidden||movesLeft()<=0)return;
    showPage(Math.floor(stage/5));
    const origin=state[i],next=step(level,state,i,d);
    if(!next){
      const piece=cell(origin).querySelector('.piece');
      piece.style.transform='';
      animate(piece,[{transform:'translate('+dx[d]*7+'px,'+dy[d]*7+'px)'},{transform:'translate('+(-3*dx[d])+'px,'+(-3*dy[d])+'px)'},{transform:'none'}],155);
      music.play('block');$('readout').textContent='その方向には進めません';return;
    }
    const to=level.roads[origin][d],exited=next[i]<0;
    const old=cell(origin).getBoundingClientRect(),target=cell(to).getBoundingClientRect();
    const delta='translate('+(old.x-target.x+offset[0])+'px,'+(old.y-target.y+offset[1])+'px)';
    const ghost=exited?cell(origin).querySelector('.piece').cloneNode(true):null;
    message();history.push(state);state=next;
    if(route?.[0]?.[0]===i&&route[0][1]===d)route.shift();else route=null;
    selection=exited||movesLeft()===0?null:i;
    draw();
    tactile(exited);
    if(!exited){
      const el=cell(to).querySelector('.piece');
      animate(el,[{transform:delta},{transform:'translateY(-3%) scale(1.065)',offset:.72},{transform:'none'}],155);
      music.play('move');
      if(keyboard&&movesLeft()>0)cell(to).focus({preventScroll:true});
    }else{
      const final=state.every(p=>p<0);
      if(!reduced.matches){
        ghost.style.transform='none';ghost.classList.add('ghost');cell(to).append(ghost);
        const flight=animate(ghost,[{transform:delta},{transform:'scale(.78)',offset:.55},{transform:'translateY(-28%) scale(.12)',opacity:0}],210);
        if(flight)flight.onfinish=()=>ghost.remove();else ghost.remove();
      }
      animate(cell(to).querySelector('.gate'),[{filter:'brightness(2.2)',opacity:1,boxShadow:'0 0 20px 6px #ffdc50'},{filter:'brightness(1.25)',opacity:.9,offset:.48},{filter:'saturate(.4)',opacity:.45}],260);
      animate($('cast').children[i],[{transform:'scale(.55)'},{transform:'scale(1.2)'},{transform:'none'}],290);
      music.play(final?'finale':'gate');sparkle(to,final);
      if(final){
        animate(document.querySelector('.ticket'),[{opacity:0,transform:'scale(.78)'},{opacity:1,transform:'scale(1.04)'},{transform:'none'}],320);
        if(keyboard)$('next').focus({preventScroll:true});
      }else if(keyboard&&movesLeft()>0)board.querySelector('[data-piece]').focus({preventScroll:true});
    }
    if(keyboard&&!$('recover').hidden)$('recover').focus({preventScroll:true});
  }
  function cancelDrag(){
    if(!drag)return;
    drag.el.style.transform='';drag=null;
  }
  function start(index){
    clearGuide();cancelDrag();message();$('burst').replaceChildren();
    stage=index;level=levels[stage];state=level.start.slice();history=[];route=null;selection=null;
    showPage(Math.floor(stage/5));draw();if(first&&stage===0)reveal(0,0,true);
  }
  function press(i){
    select(i);music.play('tap');
    const el=cell(state[i]).querySelector('.piece');
    animate(el.querySelector('.portrait')||el.querySelector('img'),[{transform:'scale(.9)'},{transform:'scale(1.06)'},{transform:'none'}],145);
    return el;
  }
  function tap(p,keyboard){
    const i=state.indexOf(p);
    if(i>=0){if(selection===i)select(null);else press(i);return;}
    if(selection==null)return;
    const d=level.roads[state[selection]].indexOf(p);
    if(d>=0)attempt(selection,d,[0,0],keyboard);
    else {select(null);music.play('block');}
  }
  board.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||drag||!$('finish').hidden)return;
    const b=e.target.closest('.cell');if(!b)return;
    const p=+b.dataset.pos,i=state.indexOf(p);
    board.setPointerCapture(e.pointerId);
    const same=selection===i;
    if(i>=0)for(const a of b.querySelector('.piece').getAnimations())a.cancel();
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,p,i,same,el:i<0?b:press(i),width:b.offsetWidth};
  });
  function displacement(e){
    const x=e.clientX-drag.x,y=e.clientY-drag.y,dist=Math.max(Math.abs(x),Math.abs(y));
    const dir=Math.abs(x)>Math.abs(y)?(x>0?1:3):(y>0?2:0);
    const legal=step(level,state,drag.i,dir);
    const amt=reduced.matches?0:Math.min(dist,legal?drag.width:7);
    return {dir,dist,offset:[dx[dir]*amt,dy[dir]*amt]};
  }
  board.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId||drag.i<0)return;
    const {offset}=displacement(e);
    drag.el.style.transform='translate('+offset[0]+'px,'+offset[1]+'px)';
  });
  board.addEventListener('pointerup',e=>{
    if(drag?.id!==e.pointerId)return;
    const {dir,dist,offset}=displacement(e);
    const {i,p,same,width}=drag;
    cancelDrag();
    if(dist>=Math.max(11,width*.17)){
      if(i>=0)attempt(i,dir,offset);
    }else if(i<0)tap(p,false);else if(same)select(null);
  });
  for(const evt of ['pointercancel','lostpointercapture'])board.addEventListener(evt,e=>{if(drag?.id===e.pointerId)cancelDrag();});
  board.addEventListener('click',e=>{
    const b=e.target.closest('.cell');
    if(e.detail===0&&b&&$('finish').hidden){dismissDemo();tap(+b.dataset.pos,true);}
  });
  document.addEventListener('pointerdown',()=>{dismissDemo();message();},true);
  document.addEventListener('keydown',e=>{
    if($('rules').open||drag||!$('finish').hidden)return;
    const d=['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'].indexOf(e.key);
    if(d<0||e.altKey||e.ctrlKey||e.metaKey)return;
    const i=selection??Number(document.activeElement.dataset.piece);
    if(!Number.isInteger(i))return;
    e.preventDefault();dismissDemo();select(i);attempt(i,d,[0,0],true);
  });
  levels.forEach((l,i)=>{
    const b=document.createElement('button');
    b.textContent=i+1;b.setAttribute('aria-label','ステージ'+(i+1)+' '+l.name);
    b.onclick=()=>{if(i!==stage){dismissDemo();start(i);}};
    stages.append(b);
  });
  $('recover').onclick=$('undo').onclick=()=>{
    if(!history.length)return;
    cancelDrag();dismissDemo();message();state=history.pop();selection=null;route=null;$('burst').replaceChildren();draw();
  };
  $('reset').onclick=()=>{dismissDemo();start(stage);};
  $('hint').onclick=hint;
  $('next').onclick=()=>start(state.some(p=>p>=0)?stage:(stage+1)%levels.length);
  $('help').onclick=()=>{cancelDrag();dismissDemo();$('rules').showModal();};
  $('close').onclick=()=>$('rules').close();
  document.addEventListener('visibilitychange',cancelDrag);
  // Some touch browsers suppress the click immediately after a swipe.
  // Activate once on release inside the button, retaining clicks for keyboard/AT.
  let lastTouch=-Infinity;
  document.addEventListener('pointerdown',()=>{lastTouch=-Infinity;},true);
  document.addEventListener('click',e=>{
    if(e.detail>0&&performance.now()-lastTouch<500){
      e.preventDefault();e.stopImmediatePropagation();
    }
  },true);
  for(const button of document.querySelectorAll('button:not(.cell)')){
    let down=null;
    button.addEventListener('pointerdown',e=>{
      if(e.pointerType==='touch'&&e.isPrimary)down=e.pointerId;
    });
    button.addEventListener('pointercancel',()=>{down=null;});
    button.addEventListener('pointerup',e=>{
      if(e.pointerId!==down)return;
      down=null;
      lastTouch=performance.now();
      if(button.contains(document.elementFromPoint(e.clientX,e.clientY)))button.click();
    });
  }
  start(0);
})();
