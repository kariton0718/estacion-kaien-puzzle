'use strict';
// Six by six. A tile is its cast index + 7 * power (0, row, column, cross).
const Match = (() => {
  const N=6, size=N*N, K=7;
  // Keep the stage art indices and power encoding. Star (4) is stage-only.
  const cast=[0,1,2,3,5,6];
  const kind=t=>t%K, power=t=>Math.floor(t/K), x=i=>i%N, y=i=>Math.floor(i/N);
  const adjacent=(a,b)=>a>=0&&b>=0&&a<size&&b<size&&Math.abs(x(a)-x(b))+Math.abs(y(a)-y(b))===1;
  const swap=(b,i,j)=>{[b[i],b[j]]=[b[j],b[i]];};
  function runs(b){
    const lines=[];
    for(const step of [1,N]){
      for(let line=0;line<N;line++){
        const start=step===1?line*N:line;
        for(let a=0,end;a<N;a=end){
          const pos=start+a*step;
          end=a+1;
          while(end<N&&kind(b[start+end*step])===kind(b[pos]))end++;
          if(end-a>=3)lines.push({axis:step===1?1:2,cells:Array.from({length:end-a},(_,i)=>pos+i*step)});
        }
      }
    }
    return lines;
  }
  function move(b,a,c){
    if(!adjacent(a,c))return null;
    const next=b.slice();swap(next,a,c);
    const fire=[a,c].filter(i=>power(next[i]));
    const lines=runs(next);
    if(!fire.length&&!lines.some(l=>l.cells.includes(a)||l.cells.includes(c)))return null;
    return {next,fire,lines,priority:[c,a]};
  }
  function moves(b,first=false){
    const list=[];
    for(let i=0;i<size;i++)for(const j of [i+1,i+N]){
      const m=move(b,i,j);
      if(m){
        list.push([i,j,m]);
        if(first)return list;
      }
    }
    return list;
  }
  const random=limit=>Math.floor(Math.random()*limit);
  function fresh(){
    for(;;){
      const b=[];
      for(let i=0;i<size;i++){
        const pool=cast.filter(k=>
          !(x(i)>1&&b[i-1]===k&&b[i-2]===k)&&!(y(i)>1&&b[i-N]===k&&b[i-2*N]===k));
        b.push(pool[random(pool.length)]);
      }
      if(new Set(b).size!==cast.length)continue;
      const opts=moves(b);
      if(opts.length>=4&&opts.some(([a,c,m])=>m.lines.some(l=>l.cells.length>=4)))return b;
    }
  }
  function shuffle(b){
    const order=b.map((_,i)=>i);
    for(let attempt=0;attempt<200;attempt++){
      for(let i=size-1;i>0;i--)swap(order,i,random(i+1));
      const next=order.map(i=>b[i]);
      if(!runs(next).length&&moves(next,true).length)return {next,order};
    }
    return {next:fresh(),order:null};
  }
  // Resolve a wave simultaneously. An existing special can ignite another, but
  // newly made specials survive the current wave and settle along with the cast.
  function wave(b,lines,fire=[],priority=[],depth=1){
    const hit=new Set(fire), invented=new Map(), blasts=new Map();
    const groups=[];
    for(const {cells,axis} of lines){
      cells.forEach(i=>hit.add(i));
      const same=groups.filter(g=>cells.some(i=>g.all.has(i)));
      const all=new Set(cells),joints=[];
      for(const g of same){
        groups.splice(groups.indexOf(g),1);
        for(const i of g.all){if(all.has(i))joints.push(i);all.add(i);}
      }
      groups.push({all,axis,joints});
    }
    for(const {all,axis,joints} of groups){
      if(all.size<4)continue;
      const spots=[...all];
      const at=[...priority,...joints,spots[Math.floor(spots.length/2)],...spots].find(i=>all.has(i)&&!power(b[i]));
      if(at!==undefined)invented.set(at,kind(b[at])+K*(all.size>=5?3:axis));
    }
    for(const i of hit){
      const p=power(b[i]);
      if(!p)continue;
      blasts.set(i,p);
      for(let j=0;j<size;j++)if(((p&1)&&y(j)===y(i))||((p&2)&&x(j)===x(i)))hit.add(j);
    }
    const points=(hit.size*10+invented.size*40+blasts.size*60+Math.max(0,lines.length-1)*30)*depth;
    const next=[],origin=[];
    for(let col=0;col<N;col++){
      let dest=col+size-N;
      for(let i=dest;i>=0;i-=N){
        if(hit.has(i)&&!invented.has(i))continue;
        next[dest]=invented.get(i)??b[i];origin[dest]=i;dest-=N;
      }
      const distance=dest+N-col;
      for(;dest>=0;dest-=N){next[dest]=cast[random(cast.length)];origin[dest]=dest-distance;}
    }
    return {points,hit,blasts,invented,next,origin};
  }
  return {N,size,cast,kind,power,x,y,adjacent,runs,move,moves,fresh,shuffle,wave};
})();
if(typeof module!=='undefined')module.exports=Match;
