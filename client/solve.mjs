// Load only the requested search implementation in the worker. The optional
// street cleanup runs on its results and never calls another search.
export async function solve(B,q,options,update,signal){
 q={buildRules:true,...q}
 if(options.current?.objective){
  const saved=options.current
  options={...options,current:{...saved,objective:{buildRules:true,...saved.objective}}}
 }
 if(options.strategy==='pipeline')return (await import('./pipeline.mjs')).runPipeline(B,q,options,update,signal)
 if(options.strategy==='alns')return (await import('./alns/solver.mjs')).runAlns(B,q,options,update,signal)
 if(options.current)return (await import('./search/finish.mjs')).compactCurrent(options.current,B)
 const run=options.strategy==='frontier'?(await import('./frontier/solver.mjs')).runFrontier:
  options.strategy==='research'?(await import('./research/solver.mjs')).runResearch:
  (await import('./optimizer.mjs')).runSearch
 const result=await run(B,q,options,update,signal)
 if(!options.compactRoads||signal.aborted)return result
 return (await import('./search/finish.mjs')).compactResult(result,B,options)
}
