// Load only the requested search implementation in the worker. No retries
// through the other optimizer, no shared incumbent and no silent fallback.
export async function solve(B,q,options,update,signal){
 if(options.strategy==='frontier')return (await import('./frontier/solver.mjs')).runFrontier(B,q,options,update,signal)
 const run=options.strategy==='research'
  ?(await import('./research/solver.mjs')).runResearch
  :(await import('./optimizer.mjs')).runSearch
 return run(B,q,options,update,signal)
}
