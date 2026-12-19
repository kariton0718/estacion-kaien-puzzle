'use strict';
const Puzzle = (() => {
  // Positions are row-major. A negative position means the player reached the stage.
  const levels = [
    ['はじめの一歩', ['#...', '....', '.#..', '...#'], [0,5,4], [5,6,10], [1,3,12]],
    ['十字路の出会い', ['##.##','.....','##.##','##.##','##.##'], [2,3,6,5], [6,8,7,17], [9,5,2,22]],
    ['まわり道のリズム', ['##.##','.....','.#.#.','.....','##.##'], [0,2,4,5,6], [19,7,17,8,6], [5,9,2,22,15]],
    ['舞台裏の待ち合わせ', ['.#.##','.....','##.##','.....','##.#.'], [0,1,2,3,5,6], [17,12,18,16,6,8], [9,15,2,24,0,22]],
    ['みんなで、開演！', ['#...#','.....','##.##','.....','##.##'], [0,1,2,3,4,5,6], [6,18,12,7,17,8,16], [5,9,15,19,1,22,3]],
    ['交差点をゆずって', ['...#.','##.#.','.....','.#.##','.#...'], [0,1,2,4,5,6], [20,12,0,22,11,17], [24,10,9,4,14,23]],
    ['袖でひと休み', ['.###.','.###.','.....','#.#.#','..#..'], [1,0,4,3,5,6], [12,16,9,21,11,10], [20,5,24,14,0,13]],
    ['二つの花道', ['#...#','#.#.#','..#..','.#.#.','.....'], [0,1,2,3,4,5,6], [6,10,19,24,13,1,3], [8,2,17,22,11,23,15]],
    ['出番の順番', ['..#..','#...#','##.##','.....','.#.#.'], [0,1,2,3,4,5,6], [17,12,7,0,22,16,6], [3,1,20,24,8,19,4]],
    ['千秋楽の大合奏', ['....#','.#.##','##...','##.#.','...#.'], [0,1,2,3,4,5,6], [21,22,20,13,12,17,2], [1,3,5,0,24,19,14]]
  ].map(([name,map,kinds,start,goals],index) => {
    const size = map.length;
    const roads = map.join('').split('').map((cell,p) => {
      const row = Math.floor(p/size), col = p%size;
      return [[-1,0],[0,1],[1,0],[0,-1]].map(([dy,dx]) =>
        cell === '.' && map[row+dy]?.[col+dx] === '.' ? p+dy*size+dx : -1);
    });
    // Exact distance for each piece alone. Their sum never overestimates a solution.
    const distance = goals.map(g => {
      const cost = Array(roads.length).fill(Infinity), queue = [g];
      cost[g]=0;
      for(const p of queue) for(const n of roads[p]) {
        if(n >= 0 && cost[n] === Infinity) { cost[n]=cost[p]+1; queue.push(n); }
      }
      return cost;
    });
    const budget=[10,15,25,32,39,42,41,50,49,55][index];
    return {name,budget,map,size,roads,kinds,start,goals,distance};
  });

  function step(level,positions,piece,dir) {
    const dest=level.roads[positions[piece]]?.[dir];
    if(dest == null || dest < 0 || positions.includes(dest)) return null;
    const next=positions.slice();
    next[piece]=level.goals[piece] === dest ? -1 : dest;
    return next;
  }

  // A* with integral priorities. Within one cost bucket, try the newest route first.
  function solve(level,positions,limit=90000) {
    const cost=s=>s.reduce((sum,p,i)=>p<0 ? sum : sum+level.distance[i][p],0);
    const key=s=>s.reduce((v,p)=>v*26+p+1,0);
    const lower=cost(positions), buckets=[], seen=new Map();
    let lowest=lower, total=0, visited=0;
    function push(s,g,parent,action) {
      const id=key(s);
      if(seen.has(id) && seen.get(id)<=g) return;
      seen.set(id,g);
      const f=g+cost(s);
      (buckets[f]??=[]).push({s,g,parent,action,id});
      lowest=Math.min(lowest,f);
      total++;
    }
    push(positions,0,null,null);
    while(total && visited<limit) {
      while(!buckets[lowest]?.length) lowest++;
      let node=buckets[lowest].pop();
      total--;
      if(seen.get(node.id)!==node.g) continue;
      visited++;
      if(node.s.every(p=>p<0)) {
        const path=[];
        while(node.parent) {path.push(node.action); node=node.parent;}
        return {path:path.reverse(),lower,visited};
      }
      for(let i=0;i<node.s.length;i++) {
        if(node.s[i]<0) continue;
        for(let d=0;d<4;d++) {
          const next=step(level,node.s,i,d);
          if(next) push(next,node.g+1,node,[i,d]);
        }
      }
    }
    return {path:null,lower,visited};
  }
  return {levels,step,solve};
})();
if(typeof module!=='undefined') module.exports=Puzzle;
