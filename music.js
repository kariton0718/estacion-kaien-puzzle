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
    clear:[[577,523,.13,.52],[1046,1046,.105,.2,.015],[784,784,.14,.28,.042]],
    tap:[[720,960,.048,.21]],
    // Rounded mallet attack, a short inharmonic overtone and a soft plucked tail.
    move:[[597,523,.132,.49],[1620,1520,.042,.14],[1046,1046,.085,.085,.005]],
    block:[[160,83,.095,.68]],
    gate:[[660,660,.145,.51],[990,990,.19,.42,.048],[1319,1319,.162,.23,.093]],
    finale:[[523,523,.18,.45],[659,659,.19,.42,.07],[784,784,.23,.4,.14],[1046,1046,.38,.45,.22]]
  };
  const last=Object.create(null);
  function play(name,depth=1){
    if(!enabled||!level||!ctx||ctx.state!=='running')return;
    const now=ctx.currentTime;
    const gap={clear:.033,tap:.062,block:.085,move:.045,gate:.055,finale:0}[name];
    if(now-(last[name]??-1)<gap)return;
    last[name]=now;
    const pitch=name==='clear'?[1,1.125,1.25,1.5,1.667,2][Math.min(5,depth-1)]:1;
    for(const [from,to,duration,gain,delay=0] of sounds[name]){
      if(active.size>=7){const first=active.values().next().value;first.stop();active.delete(first);}
      const osc=ctx.createOscillator(),env=ctx.createGain(),t=ctx.currentTime+delay;
      osc.type=name==='block'?'triangle':'sine';
      osc.frequency.setValueAtTime(from*pitch,t);
      osc.frequency.exponentialRampToValueAtTime(to*pitch,t+duration);
      env.gain.setValueAtTime(0,t);
      env.gain.linearRampToValueAtTime(gain,t+(name==='move'?.003:.006));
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
