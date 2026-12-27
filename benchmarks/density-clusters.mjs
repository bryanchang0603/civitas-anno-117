// A separate seed checks the effect of allowing an elongated pair of clusters.
// Import the old single-cluster schedule in isolation for a matched comparison.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {buildings as B,validate,evaluate} from '../mcp/model.mjs'
import {optimizeFrontier as current} from '../client/frontier/solver.mjs'

const hook=registerHooks({load(url,ctx,next){
 const result=next(url,ctx)
 if(url.endsWith('/frontier/solver.mjs?single')){
  const src=result.source.toString()
  assert(src.includes("'./blocks.mjs'"))
  return {...result,source:src.replace("'./blocks.mjs'","'./blocks.mjs?single'")}
 }
 if(url.endsWith('/frontier/blocks.mjs?single')){
  const src=result.source.toString(),when='index>=2&&nx*ny===1&&Math.max(w,h)>span'
  assert(src.includes(when))
  return {...result,source:src.replace(when,'false')}
 }
 return result
}})
const {optimizeFrontier:single}=await import('../client/frontier/solver.mjs?single')
hook.deregister()
const rows=readFileSync(new URL('./density-levels.csv',import.meta.url),'utf8').trim().split('\n')
 .map(r=>r.split(',')).filter(r=>r[0]==='Egyptian')
console.log('region,home,level,terrain,width,height,seed,attempts,singlePopulation,singleIncome,population,income')
for(const [region,id,level,terrain,w,h] of rows){
 const q={region,home:+id,cityLevel:+level,width:+w,height:+h},seed=118
 const values=[single,current].flatMap(solve=>{
  const r=solve(B,q,{seed,terrain})
  assert.equal(r.search.attempts,64)
  for(const {layout,stats} of new Set([r.alternatives.at(-1),r.alternatives[0]])){
   assert(validate(layout).checks.passed&&stats.passes)
   assert.deepEqual(evaluate(layout).objectiveScore,stats)
  }
  return [r.points.at(-1).population,r.points[0].income]
 })
 console.log([region,id,level,terrain,w,h,seed,64,...values].join(','))
}
