importScripts('./rules.js?v=340');
onmessage=({data:{level,state}})=>postMessage(Puzzle.solve(Puzzle.levels[level],state).path);
