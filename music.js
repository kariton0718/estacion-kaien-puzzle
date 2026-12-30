'use strict';
const music=(()=>{
  const $=id=>document.getElementById(id);
  const button=$('sound'),listen=$('listen'),panel=$('playlist'),menu=$('bgm');
  // Add only approved local files here. Keep IDs stable across releases.
  const tracks=[
    {id:'taiyou',title:'太陽の雫',src:'./assets/taiyou-no-shizuku.m4a',db:0},
    {id:'terminal',title:'ターミナル',src:'./assets/terminal.mp3',db:-2.5},
    {id:'kimihare',title:'君晴レ',src:'./assets/kimihare.mp3?v=1eeb55cf4a91',db:-0.7},
  ];
  let selected=tracks[0],armed=true;
  try{
    armed=localStorage.getItem('kaien.sound')!=='off';
    const id=localStorage.getItem('kaien.bgm');
    selected=id==='off'?null:tracks.find(t=>t.id===id)||tracks[0];
  }catch{}
  const song=new Audio();
  song.preload='none';song.loop=true;song.setAttribute('playsinline','');
  let ctx,master,bed,effects,source,enabled=false,paused=false,opening=false,level=.52;
  // Match integrated levels to the original track (-15.1 LUFS), without
  // rewriting the audio. Apply the new trim before starting the next file.
  const trim=()=>10**((selected?.db??0)/20);
  let serial=0,playing=false,failed=false;
  const active=new Set();
  function setup(){
    if(ctx)return;
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)return;
    ctx=new AC();
    master=ctx.createGain();master.gain.value=level;
    // Unity at normal levels. Round only high peaks when effects coincide.
    const guard=ctx.createWaveShaper(),curve=new Float32Array(2049);
    for(let i=0;i<curve.length;i++){
      const x=i/1024-1;
      curve[i]=Math.abs(x)<=.82?x:Math.sign(x)*(.82+.14*Math.tanh((Math.abs(x)-.82)/.14));
    }
    guard.curve=curve;
    master.connect(guard);guard.connect(ctx.destination);
    bed=ctx.createGain();bed.gain.value=trim()*(opening?1:.78);bed.connect(master);
    effects=ctx.createGain();effects.gain.value=.055;effects.connect(master);
    try{source=ctx.createMediaElementSource(song);source.connect(bed);}catch{}
    ctx.onstatechange=()=>{if(enabled&&ctx.state==='interrupted')stop(true);};
  }
  function mix(){
    if(!source)song.volume=level*trim()*(opening?1:.78);
    if(!ctx)return;
    master.gain.setTargetAtTime(enabled?level:0,ctx.currentTime,.012);
    bed.gain.setTargetAtTime(trim()*(opening?1:.78),ctx.currentTime,.12);
  }
  function update(){
    const on=enabled||armed;
    button.setAttribute('aria-pressed',String(on));
    button.setAttribute('aria-label',on?'消音する':paused?'音を再開':'音を入れる');
    $('muteAll').textContent=on?'すべて消音':'音を入れる';
    menu.setAttribute('aria-label','BGMを選ぶ、'+(selected?.title||'BGMなし'));
    for(const b of $('tracks').children)b.setAttribute('aria-pressed',String(b.value===(selected?.id||'off')));
    const note=!on?'消音中です。':!level?'音量が0％です。':failed?'再生できませんでした。曲を押して再試行できます。':!selected?'効果音だけが鳴ります。':'';
    $('audioStatus').textContent=note;$('audioStatus').hidden=!note;
    listen.hidden=on||!opening||!selected;
    if(selected)listen.textContent='♪ '+selected.title+'を聴く';
    mix();
  }
  function pauseTrack(){
    ++serial;playing=false;
    song.pause();
  }
  function stop(interrupt=false){
    enabled=false;paused=interrupt;pauseTrack();
    clearTimeout(queued);firstTap=false;
    for(const node of active)node.stop();
    active.clear();
    for(const key in last)delete last[key];
    update();
    if(ctx)ctx.suspend().catch(()=>{});
  }
  function start(){
    if(document.hidden)return;
    armed=false;enabled=true;paused=false;
    try{setup();}catch{}
    update();
    // The trusted gesture starts both paths synchronously. A missing track
    // must not disable the synthesis bus or resurrect a previous selection.
    if(ctx&&ctx.state!=='running')ctx.resume().catch(()=>{});
    if(!selected||playing)return;
    if(song.error||song.getAttribute('src')!==selected.src)song.src=selected.src;
    const attempt=++serial;
    playing=true;
    function reject(){
      if(attempt!==serial)return;
      playing=false;failed=true;update();
    }
    try{song.play()?.catch(reject);}catch{reject();}
  }
  function choose(track){
    if(selected!==track){
      pauseTrack();selected=track;
      if(bed)bed.gain.setValueAtTime(trim()*(opening?1:.78),ctx.currentTime);
    }
    failed=false;
    try{localStorage.setItem('kaien.bgm',selected?.id||'off');}catch{}
    if(enabled||armed)start();else update();
  }
  for(const t of [...tracks,null]){
    const b=document.createElement('button');
    b.value=t?.id||'off';b.textContent=t?.title||'BGMなし';
    b.onclick=()=>choose(t);$('tracks').append(b);
  }
  menu.onclick=()=>{panel.showModal();$('tracks').querySelector('[aria-pressed=true]').focus();};
  $('closeBgm').onclick=()=>panel.close();
  const sounds={
    // Two low wooden notes on the outbound glide, then a higher bell per wave.
    swap:[[392,330,.104,.74],[784,660,.058,.16],[494,523,.080,.46,.034]],
    clear:[[784,784,.16,.59],[1568,1568,.09,.13],[1175,1175,.14,.39,.04]],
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
    const boost={swap:3.95,clear:3.85,stageWin:2,move:3.45,gate:1.5}[name]||1;
    const pitch=name==='clear'?[1,1.125,1.25,1.5,1.667,2][Math.min(5,depth-1)]:1;
    for(const [from,to,duration,gain,delay=0] of sounds[name]){
      if(active.size>=14){const first=active.values().next().value;first.stop();active.delete(first);}
      const osc=ctx.createOscillator(),env=ctx.createGain(),t=at+delay;
      osc.type=['block','swap','stageWin'].includes(name)?'triangle':'sine';
      osc.frequency.setValueAtTime(from*pitch,t);
      osc.frequency.exponentialRampToValueAtTime(to*pitch,t+duration);
      env.gain.setValueAtTime(0,t);
      env.gain.linearRampToValueAtTime(gain*boost*(name==='clear'&&from===1568?1/pitch:1),t+(['move','swap'].includes(name)?.003:.006));
      env.gain.exponentialRampToValueAtTime(.0001,t+duration);
      osc.connect(env);env.connect(effects);active.add(osc);
      osc.onended=()=>{active.delete(osc);osc.disconnect();env.disconnect();};
      osc.start(t);osc.stop(t+duration+.005);
    }
  }
  function setSound(on){
    armed=false;
    try{localStorage.setItem('kaien.sound',on?'on':'off');}catch{}
    if(on){failed=false;start();}else stop();
  }
  button.onclick=$('muteAll').onclick=()=>setSound(!(enabled||armed));
  listen.onclick=()=>setSound(true);
  // The very first gesture may itself be a request for silence.
  function unlock(e){
    if((!armed&&!(enabled&&ctx?.state==='suspended'))||!e.isTrusted||document.hidden||button.contains(e.target)||listen.contains(e.target)||menu.contains(e.target)||panel.contains(e.target))return;
    if(e.type==='keydown'&&!['Enter',' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
    start();
    // Touch-down precedes browser activation. A first swipe replaces the
    // queued tap with its own sound during this same pointer-up event.
    if(firstTap){firstTap=false;queued=setTimeout(()=>play('tap'),0);}
  }
  for(const event of ['pointerup','touchend','click','keydown'])document.addEventListener(event,unlock,true);
  function volume(e){
    level=Number(e.target.value)/100;
    $('volume').value=$('mixLevel').value=e.target.value;
    $('amount').textContent=$('mixAmount').textContent=e.target.value+'%';
    update();
  }
  $('volume').oninput=$('mixLevel').oninput=volume;
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&enabled)stop(true);});
  window.addEventListener('pagehide',()=>{if(enabled)stop(true);});
  song.onpause=()=>{if(enabled&&playing&&song.paused&&!song.error)stop(true);};
  update();
  return {play,show(on){opening=on;update();}};
})();
