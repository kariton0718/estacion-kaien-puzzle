importScripts('./rules.js?v=330');
onmessage=({data:{level,state}})=>postMessage(Puzzle.solve(Puzzle.levels[level],state).path);
