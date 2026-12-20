'use strict';
function ScoreAttack({pieces,mark,image,tactile,reduced}){
  const {N,size,x,y,kind,power,adjacent}=Match;
  const $=id=>document.getElementById(id), grid=$('matrix'), fx=$('effects');
  const key='kaien.time60.v1', tutorial='kaien.match.demo';
  const fmt=n=>n.toLocaleString('ja-JP');
  const active=()=>document.body.dataset.mode==='score';
  function read(){
    try{
      const obj=JSON.parse(localStorage.getItem(key))||{};
      return ['best','longest','plays'].map(k=>Number.isSafeInteger(obj[k])&&obj[k]>0?obj[k]:0);
    }catch{return [0,0,0];}
  }
  let [best,longest,plays]=read();
  let b,tiles,points,depth,peak,selected,drag,busy,demo=true;
  try{demo=!localStorage.getItem(tutorial);}catch{}
  const symbols=['','横一列','縦一列','十字'];
  function stamp(el,t,i){
    const p=power(t);
    el.dataset.at=i;
    el.dataset.tile=t;
    el.setAttribute('aria-label',(y(i)+1)+'行'+(x(i)+1)+'列 '+pieces[kind(t)][2]+' '+symbols[p]);
    if(p&&!el.querySelector('.spark')){
      const badge=document.createElement('span');
      badge.className='spark';
      const arrow='<path d="M2 12h20M7 7l-5 5 5 5M17 7l5 5-5 5"/>';
      badge.innerHTML='<svg viewBox="0 0 24 24">'+(p&1?arrow:'')+(p&2?'<g transform="rotate(90 12 12)">'+arrow+'</g>':'')+'</svg>';
      el.firstChild.append(badge);
    }
  }
  function tile(t,i){
    const k=kind(t),el=document.createElement('button');
    el.className='gem';el.style.setProperty('--tone',pieces[k][3]);
    el.innerHTML='<span class="piece'+(k===4||k===5?' story':'')+'">'+image(k)+'<span class="badge">'+mark(k)+'</span></span>';
    stamp(el,t,i);put(el,x(i),y(i));
    grid.append(el);
    return el;
  }
  function put(el,col,row){
    el.style.transform='translate3d('+col*100+'%,'+row*100+'%,0)';
  }
  const delay=ms=>new Promise(r=>setTimeout(r,ms));
  // Keep the actual picture nodes mounted throughout a swap, bounce or fall.
  // Interpolate positions in cell units so resizing doesn't shift a landing.
  function glide(paths,ms,fall=false){
    function frame(t){
      const f=1-(1-t)**3+(fall?.046*Math.sin(Math.PI*t)*t:0);
      for(const [el,c,r,i] of paths)put(el,c+(x(i)-c)*f,r+(y(i)-r)*f);
    }
    if(reduced.matches){frame(1);return Promise.resolve();}
    return new Promise(resolve=>{
      const start=performance.now();
      function tick(now){
        const t=Math.max(0,Math.min(1,(now-start)/ms));
        frame(t);
        if(t<1)requestAnimationFrame(tick);else resolve();
      }
      requestAnimationFrame(tick);
    });
  }
  const duration=60000, runKey=key+'.run';
  let playId,deadline=0,monoEnd=0,remaining=duration,tickId,finished=false;
  function saveRun(board=b,score=points,chain=depth,max=peak){
    if(!deadline||finished)return;
    try{sessionStorage.setItem(runKey,JSON.stringify({playId,deadline,board,score,chain,max}));}catch{}
  }
  function restoreRun(){
    try{
      const r=JSON.parse(sessionStorage.getItem(runKey));
      if(r&&Number.isSafeInteger(r.deadline)&&Array.isArray(r.board)&&r.board.length===size&&
         r.board.every(t=>Number.isInteger(t)&&t>=0&&power(t)<=3&&Match.cast.includes(kind(t)))&&
         [r.score,r.chain,r.max].every(n=>Number.isSafeInteger(n)&&n>=0)&&
         !Match.runs(r.board).length&&Match.moves(r.board,true).length)return r;
    }catch{}
    return null;
  }
  // Deadline survives a suspended tab. The monotonic clock also guards clock rollback.
  function syncTime(){
    clearTimeout(tickId);
    if(deadline)remaining=Math.max(0,Math.min(remaining,deadline-Date.now(),monoEnd-performance.now()));
    const seconds=Math.ceil(remaining/1000);
    $('timer').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    $('timer').parentNode.classList.toggle('low',seconds<=10);
    if(!remaining){
      cancel();grid.inert=true;$('suggest').disabled=true;
      if(!busy&&!finished)end();
      return false;
    }
    if(deadline)tickId=setTimeout(syncTime,Math.ceil(remaining-(seconds-1)*1000));
    return true;
  }
  function begin(){
    if(!active()||finished||busy)return false;
    if(!deadline){
      deadline=Date.now()+duration;monoEnd=performance.now()+duration;
      saveRun();
    }
    return syncTime();
  }
  function stats(){
    $('total').textContent=fmt(points);
    $('chain').textContent=depth;
    $('best').textContent=fmt(best);
  }
  function hint(){
    if(busy||finished||drag)return;
    select(-1);hideGuide();
    const rank=([a,c,m])=>m.fire.length*8+m.lines.reduce((v,l)=>v+l.cells.length+(l.cells.length>=4?20:0),0)-Math.abs(x(a)-2.5)*.05-Math.abs(y(a)-2.5)*.05;
    const [a,c]=Match.moves(b).sort((u,v)=>rank(v)-rank(u))[0];
    for(const i of [a,c])tiles[i].classList.add('suggested');
    const el=document.createElement('div');
    el.className='swapGuide';
    el.style.left=(x(a)+x(c)+1)*50/N+'%';el.style.top=(y(a)+y(c)+1)*50/N+'%';
    el.classList.toggle('vertical',x(a)===x(c));
    el.innerHTML='<svg viewBox="0 0 24 24"><path d="M2 12h20M8 6l-6 6 6 6M16 6l6 6-6 6"/></svg><svg class="finger" viewBox="0 0 40 44"><use href="#hand"/></svg>';
    fx.append(el);
    $('gain').textContent='この2つを交換';
  }
  function hideGuide(){
    fx.querySelector('.swapGuide')?.remove();
    grid.querySelectorAll('.suggested').forEach(el=>el.classList.remove('suggested'));
    if($('gain').textContent==='この2つを交換')$('gain').textContent='';
  }
  function select(i){
    if(tiles[selected])tiles[selected].classList.remove('chosen');
    selected=i;
    if(tiles[i])tiles[i].classList.add('chosen');
  }
  function start(run=null){
    hideGuide();grid.replaceChildren();fx.replaceChildren();
    playId=run?.playId||Ranking.newId();
    finished=false;deadline=run?.deadline||0;remaining=duration;
    monoEnd=performance.now()+Math.min(duration,deadline-Date.now());
    points=run?.score||0;depth=run?.chain||0;peak=run?.max||0;selected=-1;drag=null;busy=false;
    b=run?.board||Match.fresh();tiles=b.map(tile);
    $('summary').hidden=true;grid.inert=false;
    $('gain').textContent='';$('suggest').disabled=false;
    grid.setAttribute('aria-busy','false');
    music.show(false);stats();syncTime();if(demo&&!run)hint();
  }
  function end(){
    finished=true;hideGuide();select(-1);
    try{sessionStorage.removeItem(runKey);}catch{}
    const [old,run,count]=read();
    const record=points>Math.max(old,best);
    best=Math.max(best,old,points);longest=Math.max(run,longest,peak);plays=Math.max(count,plays)+1;
    try{localStorage.setItem(key,JSON.stringify({best,longest,plays}));}catch{}
    stats();grid.inert=true;$('suggest').disabled=true;
    $('record').textContent=record?'ベスト更新！':'フィナーレ！';
    $('finalScore').textContent=fmt(points)+' 点';
    $('details').textContent='最大 '+peak+' 連鎖　／　自己記録 '+longest+' 連鎖';
    Ranking.ask(playId,points);
    $('summary').hidden=false;
    if(!active())return;
    if(!document.hidden)music.play('finale');music.show(true);
    if(!reduced.matches)$('summary').firstElementChild.animate?.([{transform:'scale(.85)'},{transform:'scale(1.03)',offset:.7},{transform:'none'}],235);
    if(!document.hidden&&!$('rules').open)$('decline').focus({preventScroll:true});
  }
  function effect(cls,i,text,life=480){
    const e=document.createElement('span');
    e.className=cls;e.textContent=text;
    e.style.left=(x(i)+.5)*100/N+'%';e.style.setProperty('--at',e.style.left);e.style.top=(y(i)+.5)*100/N+'%';
    fx.append(e);setTimeout(()=>e.remove(),reduced.matches?90:life);
  }
  let lastBuzz=-Infinity;
  function flash(r,lines){
    for(const [i,p] of r.blasts){
      if(p&1)effect('beam across',i,'',290);
      if(p&2)effect('beam down',i,'',290);
    }
    const bonus=r.blasts.size?'発動！':r.invented.size?'特殊駒！':lines.length>1?'同時消し！':'';
    $('gain').textContent=(depth>1?depth+'連鎖！ ':bonus)+' +'+fmt(r.points);
    const i=Array.from(r.hit)[Math.floor(r.hit.size/2)];
    effect('popPoints',i,'+'+fmt(r.points));
    for(const j of r.hit){
      if(r.invented.has(j)){
        stamp(tiles[j],r.invented.get(j),j);
        tiles[j].classList.add('born');
      }else tiles[j].classList.add('popping');
    }
    music.play('clear',depth);
    if(!reduced.matches){
      grid.animate?.([{transform:'translateX(0)'},{transform:'translateX(-1.7px)'},{transform:'translateX(1.4px)'},{transform:'translateX(-.6px)'},{transform:'translateX(0)'}],116);
      if(performance.now()-lastBuzz>130){tactile(false);lastBuzz=performance.now();}
    }
  }
  async function settle(r){
    const paths=[],old=tiles;
    for(const i of r.hit)if(!r.invented.has(i))old[i].remove();
    tiles=r.origin.map((from,i)=>{
      const el=from<0?tile(r.next[i],i):old[from];
      if(from>=0)stamp(el,r.next[i],i);
      if(i!==from){put(el,x(i),y(from));paths.push([el,x(i),y(from),i]);}
      return el;
    });
    b=r.next;
    await glide(paths,175,true);
    for(const el of tiles)el.classList.remove('born');
  }
  async function refresh({next,order}){
    $('gain').textContent='シャッフル！';
    b=next;
    if(order){
      const old=tiles;
      tiles=order.map((from,i)=>{stamp(old[from],b[i],i);return old[from];});
      await glide(tiles.map((el,i)=>[el,x(order[i]),y(order[i]),i]),310);
    }else{
      const old=tiles;tiles=b.map(tile);old.forEach(el=>el.remove());
    }
  }
  function lock(on){
    busy=on;grid.setAttribute('aria-busy',String(on));
    $('suggest').disabled=on||!remaining;
    $('toStage').disabled=on;
    if(!on)syncTime();
  }
  async function exchange(a,c,dx=0,dy=0){
    if(!begin())return;
    lock(true);hideGuide();select(-1);
    const one=tiles[a],two=tiles[c],m=Match.move(b,a,c);
    one.classList.add('leading');two.classList.add('trailing');
    // Commit the accepted move before animation. Even a reload in mid-cascade
    // restores its settled score and original deadline, never a partial board.
    const waves=[];
    let shuffle;
    if(m){
      music.play('swap');
      let {lines,priority,fire,next}=m,score=points;
      while(lines.length||fire.length){
        const r=Match.wave(next,lines,fire,priority,waves.length+1);
        waves.push({r,lines});score+=r.points;next=r.next;
        lines=Match.runs(next);fire=[];priority=[];
      }
      if(!Match.moves(next,true).length)shuffle=Match.shuffle(next);
      saveRun(shuffle?.next||next,score,waves.length,Math.max(peak,waves.length));
    }
    await glide([[one,x(a)+dx,y(a)+dy,c],[two,x(c)-dx,y(c)-dy,a]],115);
    if(!m){
      music.play('block');$('gain').textContent='もう一度！';
      await glide([[one,x(c),y(c),a],[two,x(a),y(a),c]],130);
    }
    one.classList.remove('leading');two.classList.remove('trailing');
    if(!m){lock(false);return;}
    b=m.next;tiles[a]=two;tiles[c]=one;stamp(one,b[c],c);stamp(two,b[a],a);
    depth=0;stats();
    for(const {r,lines} of waves){
      depth++;peak=Math.max(peak,depth);
      points+=r.points;stats();flash(r,lines);
      await delay(reduced.matches?38:r.blasts.size?190:134);
      await settle(r);
    }
    if(shuffle&&syncTime())await refresh(shuffle);
    lock(false);
  }
  function tap(i){
    hideGuide();
    if(selected===i)select(-1);
    else if(adjacent(selected,i))exchange(selected,i);
    else select(i);
  }
  function resetPreview(d){
    const {a,c}=d;
    put(tiles[a],x(a),y(a));tiles[a].classList.remove('leading');
    if(c!==-1){put(tiles[c],x(c),y(c));tiles[c].classList.remove('trailing');}
  }
  function cancel(){
    if(!drag)return;
    resetPreview(drag);drag=null;
  }
  function direction(d,e){
    let dx=(e.clientX-d.x)/d.unit,dy=(e.clientY-d.y)/d.unit;
    if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;
    const t=Math.abs(dx+dy),j=d.a+Math.sign(dx)+Math.sign(dy)*N;
    const factor=Math.min(1,.96/(t||1));
    return {j:adjacent(d.a,j)?j:-1,t,dx:dx*factor,dy:dy*factor};
  }
  grid.addEventListener('pointerdown',e=>{
    const el=e.target.closest('.gem');
    if(!el||!e.isPrimary||e.button!==0||drag||!begin())return;
    if(demo){demo=false;try{localStorage.setItem(tutorial,'1');}catch{}}
    hideGuide();music.play('tap');
    drag={a:+el.dataset.at,c:-1,id:e.pointerId,x:e.clientX,y:e.clientY,unit:grid.getBoundingClientRect().width/N};
    grid.setPointerCapture(e.pointerId);el.classList.add('leading');
  });
  grid.addEventListener('pointermove',e=>{
    const d=drag;if(!d||d.id!==e.pointerId)return;
    const {j,t,dx,dy}=direction(d,e);
    if(d.c!==j){resetPreview(d);d.c=j;tiles[d.a].classList.add('leading');}
    if(j<0)return;
    tiles[j].classList.add('trailing');
    put(tiles[d.a],x(d.a)+dx,y(d.a)+dy);put(tiles[j],x(j)-dx,y(j)-dy);
  });
  grid.addEventListener('pointerup',e=>{
    const d=drag;if(!d||d.id!==e.pointerId)return;
    const {j,t,dx,dy}=direction(d,e);
    if(!syncTime())return;
    drag=null;resetPreview(d);
    if(t<.24)tap(d.a);
    else if(j>=0)exchange(d.a,j,dx,dy);
    else music.play('block');
  });
  for(const name of ['pointercancel','lostpointercapture'])grid.addEventListener(name,e=>{if(e.pointerId===drag?.id)cancel();});
  window.addEventListener('blur',cancel);document.addEventListener('visibilitychange',cancel);
  grid.addEventListener('click',e=>{
    const el=e.target.closest('.gem');
    if(el&&e.detail===0&&!drag&&begin())tap(+el.dataset.at);
  });
  grid.addEventListener('keydown',e=>{
    const i=+e.target.dataset.at;
    const delta={ArrowUp:-N,ArrowDown:N,ArrowLeft:-1,ArrowRight:1}[e.key];
    if(!delta||drag||!begin())return;
    e.preventDefault();
    if(adjacent(i,i+delta)){
      if(selected===i)exchange(i,i+delta);
      else tiles[i+delta].focus({preventScroll:true});
    }
  });
  $('suggest').onclick=()=>{if(!drag&&begin())hint();};
  $('retry').onclick=()=>{if(finished&&!busy)start();};
  $('help').addEventListener('click',cancel);
  start(restoreRun());
  document.addEventListener('visibilitychange',syncTime);
  window.addEventListener('pageshow',syncTime);
  window.addEventListener('focus',syncTime);
  return {
    leave(){if(busy)return false;cancel();select(-1);hideGuide();return true;},
    enter(){syncTime();music.show(finished);stats();}
  };
}
