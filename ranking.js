'use strict';
const Ranking=(()=>{
  const service='https://estacion-kaien-ranking.y-miura790744.chatgpt.site';
  const $=id=>document.getElementById(id), entry=$('entry'),leaders=$('leaders'),field=$('nickname');
  const fmt=n=>n.toLocaleString('ja-JP');
  let current=null,sending=false,reading=false;
  function newId(){
    if(crypto.randomUUID)return crypto.randomUUID();
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    bytes[6]=bytes[6]&15|64;bytes[8]=bytes[8]&63|128;
    return Array.from(bytes,(n,i)=>([4,6,8,10].includes(i)?'-':'')+n.toString(16).padStart(2,'0')).join('');
  }
  async function request(payload){
    if(!service)throw new Error('offline');
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),7500);
    try{
      const opts={credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal};
      if(payload)Object.assign(opts,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const res=await fetch(service+'/v1/ranking',opts);
      if(!res.ok)throw new Error(String(res.status));
      return await res.json();
    }finally{clearTimeout(timeout);}
  }
  function ask(run,score){
    current={run,score};field.value='';field.readOnly=false;
    $('askRank').hidden=false;$('retry').hidden=true;$('savedRank').hidden=true;
  }
  function done(text){
    current=null;entry.close();field.value='';
    $('askRank').hidden=true;$('savedRank').hidden=false;$('savedRank').textContent=text;
    $('retry').hidden=false;$('retry').focus({preventScroll:true});
  }
  $('decline').onclick=()=>done('登録しませんでした');
  $('accept').onclick=()=>{
    if(!current)return;
    $('entryStatus').textContent=fmt(current.score)+' 点';
    $('submitRank').textContent='公開する';
    $('cancelEntry').textContent='やめる';
    entry.showModal();
  };
  field.oninput=()=>{if(current&&!sending)$('entryStatus').textContent=fmt(current.score)+' 点';};
  entry.oncancel=e=>{e.preventDefault();if(!sending)$('cancelEntry').click();};
  $('cancelEntry').onclick=()=>{
    if(!sending)done(field.readOnly?'送信結果は未確認です':'登録しませんでした');
  };
  $('entryForm').onsubmit=async e=>{
    e.preventDefault();
    if(sending||!current||!entry.open)return;
    const name=field.value.normalize('NFKC').trim();
    if(!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _・ー-]{0,11}$/u.test(name)||/\p{N}{7}/u.test(name)){
      $('entryStatus').textContent='文字か数字で始まる12文字以内の名前にしてください。長い数字列は使えません。';return;
    }
    sending=true;field.value=name;field.readOnly=true;
    $('submitRank').disabled=$('cancelEntry').disabled=true;
    $('entryStatus').textContent='登録中…';
    try{
      const response=await request({...current,name,consent:true});
      if(response.saved!==true)throw new Error();
      done('登録しました　✦　'+name);
    }catch(err){
      const rejected=['400','403','409','429'].includes(err.message);
      field.readOnly=!rejected;
      $('entryStatus').textContent=({'400':'名前や得点を確認してください。','403':'このページからは登録できません。','409':'このプレイは登録済みです。','429':'混み合っています。1分後に再送してください。'})[err.message]||'登録を確認できません。同じ内容で再送できます。';
      $('submitRank').textContent='再送する';
      $('cancelEntry').textContent='閉じる';
    }finally{sending=false;$('submitRank').disabled=$('cancelEntry').disabled=false;}
  };
  async function show(){
    if(!leaders.open)leaders.showModal();
    if(reading)return;
    reading=true;$('reloadRanks').disabled=true;
    const list=$('rankList'),status=$('rankStatus');
    list.replaceChildren();status.textContent='読み込み中…';
    try{
      const {entries}=await request();
      if(!Array.isArray(entries))throw new Error();
      const frag=document.createDocumentFragment();
      for(const row of entries.slice(0,20)){
        const li=document.createElement('li');
        if(!Number.isInteger(row.rank)||!Number.isInteger(row.score)||typeof row.name!=='string')throw new Error();
        for(const value of [row.rank+'位',row.name,fmt(row.score)+' 点']){
          const span=document.createElement('span');span.textContent=value;li.append(span);
        }
        if(row.rank<=3)li.className='podium';
        frag.append(li);
      }
      list.append(frag);
      status.textContent=entries.length?'':'まだ登録はありません。';
    }catch{status.textContent='ランキングを読み込めません。ゲームはそのまま遊べます。';}
    finally{reading=false;$('reloadRanks').disabled=false;}
  }
  $('ranking').onclick=$('reloadRanks').onclick=show;
  $('closeRanks').onclick=()=>leaders.close();
  return {ask,newId};
})();
