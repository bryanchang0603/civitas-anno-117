// Run separately from the fixed-budget sweeps. Warm both versions and rotate
// their execution order. Timers include construction and final archive checks.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {buildings as B,validate,evaluate} from '../mcp/model.mjs'
import {unlock} from '../client/drainage.mjs'
import {optimizeFrontier as current} from '../client/frontier/solver.mjs'
import {testLot} from './lot.mjs'

const {optimizeFrontier:previous}=await import(pathToFileURL(resolve(process.argv[2],'client/frontier/solver.mjs')))
const runs={previous,fast:(B,q,opts)=>current(B,q,{...opts,blocks:false}),current}
const cases=[
 [3087,0],[3141,18],[3145,30],[149684,12],[150585,6],[150586,24],
 [6472,0],[6414,18],[6475,6,'marsh'],[6471,18,'marsh'],[6414,12,'border'],[6514,24,'border']
]
for(const f of [current,previous]){
 f(B,{home:3141,region:'Roman',width:45,height:45,cityLevel:12},{seed:118})
 f(B,{home:6414,region:'Celtic',width:45,height:45,cityLevel:6},{tech:[unlock],terrain:'marsh',seed:118})
}
console.log('region,home,level,terrain,width,height,mode,version,attempts,ms,population,income')
for(const [i,[home,cityLevel,terrain='dry']] of cases.entries()){
 const region=B[home].regions[0],tech=terrain==='dry'?[]:[unlock]
 const {width,height}=testLot(B,region,home,tech)
 const q={region,home,cityLevel,width,height}
 for(const mode of ['fixed','timed']){
  const order=mode==='fixed'?['previous','fast','current']:['previous','current']
  const results={}
  for(let k=0;k<order.length;k++){
   const key=order[(i+k)%order.length]
   const options={seed:118,terrain,tech,...(mode==='fixed'?{extraTrials:128}:{budgetSeconds:1})}
   const start=performance.now()
   const r=runs[key](B,q,options)
   const ms=performance.now()-start
   if(mode==='fixed')assert.equal(r.search.attempts,192)
   results[key]=r.points
   for(const {layout,stats} of new Set([r.alternatives.at(-1),r.alternatives[0]])){
    assert(validate(layout).checks.passed&&stats.passes)
    assert.deepEqual(evaluate(layout).objectiveScore,stats)
   }
   console.log([region,home,cityLevel,terrain,width,height,mode,key,r.search.attempts,ms.toFixed(2),
    r.points.at(-1).population,r.points[0].income].join(','))
  }
  if(mode==='fixed')assert.deepEqual(results.fast,results.previous)
 }
}
