'use strict';
const music=(()=>{
  const button=document.querySelector('#sound'), listen=document.querySelector('#listen');
  const song=new Audio();
  song.preload='none';
  song.loop=true;
  song.setAttribute('playsinline','');
  song.src='./assets/taiyou-no-shizuku.m4a';
  let ctx,master,bed,effects,enabled=false,paused=false,opening=false,level=.52,serial=0;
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
    button.setAttribute('aria-pressed',String(enabled));
    button.setAttribute('aria-label',enabled?'消音する':paused?'音を再開':'音を入れる');
    listen.hidden=enabled||!opening;
    mix();
  }
  function stop(interrupt=false){
    serial++;enabled=false;paused=interrupt;
    for(const node of active) node.stop();
    song.pause();update();
    if(ctx) ctx.suspend().catch(()=>{});
  }
  async function start(){
    const attempt=++serial;
    try{
      setup();enabled=true;paused=false;update();
      await Promise.all([ctx?.resume(),song.play()]);
      if(serial===attempt&&document.hidden) stop(true);
    }catch{
      if(serial===attempt){stop(true);document.querySelector('#message').textContent='音ボタンでもう一度再生できます';}
    }
  }
  const sounds={
    tap:[[720,960,.055,.29]], move:[[495,640,.065,.21]],
    block:[[160,83,.095,.68]],
    gate:[[660,660,.17,.56],[990,990,.24,.46,.065]],
    finale:[[523,523,.18,.45],[659,659,.19,.42,.07],[784,784,.23,.4,.14],[1046,1046,.38,.45,.22]]
  };
  function play(name){
    if(!enabled||!level||!ctx||ctx.state!=='running')return;
    for(const [from,to,duration,gain,delay=0] of sounds[name]){
      if(active.size>=8){const first=active.values().next().value;first.stop();active.delete(first);}
      const osc=ctx.createOscillator(),env=ctx.createGain(),t=ctx.currentTime+delay;
      osc.type=name==='block'?'triangle':'sine';
      osc.frequency.setValueAtTime(from,t);
      osc.frequency.exponentialRampToValueAtTime(to,t+duration);
      env.gain.setValueAtTime(0,t);
      env.gain.linearRampToValueAtTime(gain,t+.006);
      env.gain.exponentialRampToValueAtTime(.0001,t+duration);
      osc.connect(env);env.connect(effects);active.add(osc);
      osc.onended=()=>{active.delete(osc);osc.disconnect();env.disconnect();};
      osc.start(t);osc.stop(t+duration+.005);
    }
  }
  button.onclick=()=>enabled?stop():start();
  listen.onclick=start;
  document.querySelector('#volume').oninput=e=>{
    level=Number(e.target.value)/100;
    document.querySelector('#amount').textContent=e.target.value+'%';mix();
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&enabled)stop(true);});
  window.addEventListener('pagehide',()=>{if(enabled)stop(true);});
  song.onpause=()=>{if(enabled&&song.paused)stop(true);};
  return {play,show(on){opening=on;update();}};
})();
