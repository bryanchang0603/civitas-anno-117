// Node 22.15+ for registerHooks. The observation hook has no effect on decisions.
// This gives both controls credit for every efficient trial they would discard.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {buildings as B,validate,evaluate} from '../mcp/model.mjs'
import {Frontier} from '../client/frontier/archive.mjs'
import {optimizeFrontier} from '../client/frontier/solver.mjs'
import {trimRoads} from '../client/research/network.mjs'
import {baselineRounds} from '../client/optimizer.mjs'
import {testLot} from './lot.mjs'
import {cases} from './cases.mjs'

const attempts=Number(process.argv[2]||384),seed=Number(process.argv[3]||117)
const seconds=Number(process.argv[4]||0)
assert([0,2,4,10].includes(seconds))
assert(Number.isInteger(attempts)&&attempts>=128&&attempts%2===0)
const hooks=registerHooks({load(url,ctx,next){
 const loaded=next(url,ctx)
 if(!url.endsWith('?observe'))return loaded
 const needle=url.includes('/research/')?'const values=rank(candidate.stats':'const vector=rank(trial.stats'
 const call=url.includes('/research/')?'candidate':'trial'
 const src=loaded.source.toString()
 assert(src.includes(needle))
 return {...loaded,source:src.replace(needle,'globalThis.observe('+call+');'+needle)}
}})
const {optimize}=await import('../client/optimizer.mjs?observe')
const {optimizeResearch}=await import('../client/research/solver.mjs?observe')
hooks.deregister()

function control(run,q){
 const f=new Frontier()
 let used=0
 globalThis.observe=t=>f.consider(t)
 try{
  for(const priorities of [['Money','Labor'],['Labor','Money']]){
   const r=run(B,{...q,priorities,populationFirst:false},seconds?{budgetSeconds:seconds/2,seed}:{extraTrials:attempts/2-(run===optimize?baselineRounds(q):64),seed})
   if(!seconds)assert.equal(r.search.attempts,attempts/2)
   used+=r.search.attempts
   if(r.stats)assert(f.points.some(x=>x.stats.people>=r.stats.people&&x.stats.totals.Money>=r.stats.totals.Money))
  }
 }finally{delete globalThis.observe}
 return {points:f.points,used}
}
function experiment(q,options){
 const r=optimizeFrontier(B,q,seconds?{budgetSeconds:seconds,seed}:{extraTrials:attempts-64,seed,...options})
 if(!seconds)assert.equal(r.search.attempts,attempts)
 return {points:r.alternatives,used:r.search.attempts}
}
const methods={original:q=>control(optimize,q),research:q=>control(optimizeResearch,q),
 frontier:q=>experiment(q),uniform:q=>experiment(q,{adaptive:false}),unguided:q=>experiment(q,{useMargins:false})}
console.log('seed,attempts,region,home,cityLevel,method,points,maxResidents,maxIncome,hypervolume,ms,width,height')
for(const cityLevel of [0,6])for(const {objective:{region,home}} of cases.slice(0,14)){
 const {width,height}=testLot(B,region,home,[],process.argv[5])
 const q={region,home,cityLevel,width,height}
 for(const [method,run] of Object.entries(methods)){
  if(seconds&&['uniform','unguided'].includes(method))continue
  const start=performance.now()
  const {points,used}=run(q)
  const ms=Math.round(performance.now()-start)
  let prev=0,area=0,income=Infinity
  for(const {stats,layout:raw} of points){
   const layout=method==='research'?trimRoads(raw,B):raw
   const test=validate(layout),check=evaluate(layout).objectiveScore
   assert(test.checks.passed&&test.roadNetworks===1&&check.passes)
   assert.deepEqual(check.totals,stats.totals)
   assert.equal(check.people,stats.people)
   assert(check.people>prev&&check.totals.Money<income)
   income=check.totals.Money
   area+=(check.people-prev)*Math.max(0,income)
   prev=check.people
  }
  console.log([seed,used,region,home,cityLevel,method,points.length,prev,
   points[0]?.stats.totals.Money??0,area,ms,width,height].join(','))
 }
}
