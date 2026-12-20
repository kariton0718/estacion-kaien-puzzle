'use strict';
const music=(()=>{
  const button=document.querySelector('#sound'), listen=document.querySelector('#listen');
  const song=new Audio();
  song.preload='none';
  song.loop=true;
  song.setAttribute('playsinline','');
  song.src='./assets/taiyou-no-shizuku.m4a';
  let ctx,master,bed,effects,enabled=false,paused=false,opening=false,level=.52,serial=0;
  let armed=true;
  try{armed=localStorage.getItem('kaien.sound')!=='off';}catch{}
  const active=new Set();
  function setup(){
    if(ctx) return;
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC) return;
    ctx=new AC();
    master=ctx.createGain();master.connect(ctx.destination);
    bed=ctx.createGain();bed.connect(master);
    effects=ctx.createGain();effects.gain.value=.055;effects.connect(master);
    ctx.createMediaElementSource(song).connect(bed);
    ctx.onstatechange=()=>{ if(enabled&&ctx.state==='interrupted') stop(true); };
  }
  function mix(){
    if(!ctx){song.volume=level;return;}
    master.gain.setTargetAtTime(enabled?level:0,ctx.currentTime,.012);
    bed.gain.setTargetAtTime(opening?1:.78,ctx.currentTime,.12);
  }
  function update(){
    button.setAttribute('aria-pressed',String(enabled||armed));
    button.setAttribute('aria-label',enabled||armed?'消音する':paused?'音を再開':'音を入れる');
    listen.hidden=enabled||armed||!opening;
    mix();
  }
  function stop(interrupt=false){
    serial++;enabled=false;paused=interrupt;
    for(const node of active) node.stop();
    song.pause();update();
    if(ctx) ctx.suspend().catch(()=>{});
  }
  async function start(){
    armed=false;const attempt=++serial;
    try{
      setup();enabled=true;paused=false;update();
      await Promise.all([ctx?.resume(),song.play()]);
      if(serial===attempt&&document.hidden) stop(true);
    }catch{
      if(serial===attempt){stop(true);document.querySelector('#message').textContent='音ボタンでもう一度再生できます';}
    }
  }
  const sounds={
    // Two low wooden notes on the outbound glide, then a higher bell per wave.
    swap:[[392,330,.093,.74],[784,660,.053,.19],[494,523,.076,.46,.034]],
    clear:[[784,784,.16,.59],[1568,1568,.095,.16],[1175,1175,.14,.39,.04]],
    stageWin:[[523,523,.21,.51],[659,659,.21,.48,.09],[784,784,.24,.5,.18],
              [1175,1175,.17,.41,.27],[1046,1046,.43,.64,.39],[523,523,.4,.37,.39]],
    tap:[[720,960,.048,.21]],
    // Rounded mallet attack, a short inharmonic overtone and a soft plucked tail.
    move:[[597,523,.132,.49],[1620,1520,.042,.14],[1046,1046,.085,.085,.005]],
    block:[[160,83,.075,.38]],
    gate:[[660,660,.145,.51],[990,990,.19,.42,.048],[1319,1319,.162,.23,.093]],
    finale:[[523,523,.18,.45],[659,659,.19,.42,.07],[784,784,.23,.4,.14],[1046,1046,.38,.45,.22]]
  };
  const last=Object.create(null);
  let firstTap=false,queued;
  document.addEventListener('pointercancel',()=>{firstTap=false;},true);
  function play(name,depth=1){
    clearTimeout(queued);
    if(armed&&name==='tap'){firstTap=true;return;}
    // The context can still be resuming during the first swipe. Schedule on
    // its audio clock immediately so that the accepted move is not dropped.
    if(!enabled||!level||!ctx||document.hidden)return;
    const now=ctx.currentTime;
    const gap={tap:.062,block:.085,move:.045,gate:.055}[name]||0;
    if(now-(last[name]??-1)<gap)return;
    // Reduced motion makes glides instantaneous. Keep the two cues distinct.
    const at=name==='clear'?Math.max(now,(last.swap??-1)+.09,(last.clear??-1)+.06):now;
    last[name]=at;
    const boost={swap:1.9,clear:1.9,stageWin:2,move:1.7,gate:1.5}[name]||1;
    const pitch=name==='clear'?[1,1.125,1.25,1.5,1.667,2][Math.min(5,depth-1)]:1;
    for(const [from,to,duration,gain,delay=0] of sounds[name]){
      if(active.size>=14){const first=active.values().next().value;first.stop();active.delete(first);}
      const osc=ctx.createOscillator(),env=ctx.createGain(),t=at+delay;
      osc.type=['block','swap','stageWin'].includes(name)?'triangle':'sine';
      osc.frequency.setValueAtTime(from*pitch,t);
      osc.frequency.exponentialRampToValueAtTime(to*pitch,t+duration);
      env.gain.setValueAtTime(0,t);
      env.gain.linearRampToValueAtTime(gain*boost,t+(['move','swap'].includes(name)?.003:.006));
      env.gain.exponentialRampToValueAtTime(.0001,t+duration);
      osc.connect(env);env.connect(effects);active.add(osc);
      osc.onended=()=>{active.delete(osc);osc.disconnect();env.disconnect();};
      osc.start(t);osc.stop(t+duration+.005);
    }
  }
  function setSound(on){
    armed=false;
    try{localStorage.setItem('kaien.sound',on?'on':'off');}catch{}
    if(on)start();else stop();
  }
  button.onclick=()=>setSound(!(enabled||armed));
  listen.onclick=()=>setSound(true);
  // The very first gesture may itself be a request for silence.
  function unlock(e){
    if(!armed||!e.isTrusted||document.hidden||button.contains(e.target)||listen.contains(e.target))return;
    if(e.type==='keydown'&&!['Enter',' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
    start();
    // Touch-down precedes browser activation. A first swipe replaces the
    // queued tap with its own sound during this same pointer-up event.
    if(firstTap){firstTap=false;queued=setTimeout(()=>play('tap'),0);}
  }
  for(const event of ['pointerup','touchend','click','keydown'])document.addEventListener(event,unlock,true);
  update();
  document.querySelector('#volume').oninput=e=>{
    level=Number(e.target.value)/100;
    document.querySelector('#amount').textContent=e.target.value+'%';mix();
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&enabled)stop(true);});
  window.addEventListener('pagehide',()=>{if(enabled)stop(true);});
  song.onpause=()=>{if(enabled&&song.paused)stop(true);};
  return {play,show(on){opening=on;update();}};
})();
