import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {buildings as B,generate,evaluate,validate} from './model.mjs'
import {openNetwork,trimRoads} from '../client/research/network.mjs'
import {createResearch,optimizeResearch,runResearch} from '../client/research/solver.mjs'
import {objective,score,optimize} from '../client/optimizer.mjs'
import {cases} from '../benchmarks/cases.mjs'

const {objective:q,coverage}=cases[0]
test('original search stays at 7c3b28a except for shared city and building selection inputs and runs independently',()=>{
 for(const [file,digest] of Object.entries({
  'optimizer.mjs':'b8815a7440efb8b2b245723fcb34d5cac69b90c4f08e90fbef831d215c340f41',
  'search/candidates.mjs':'ffdef1f26252e0a1e48f9c3d5797cf837f2b454f53556a4ea86d2699d46b9487'
 })){
  const text=readFileSync(new URL('../client/'+file,import.meta.url),'utf8').replaceAll('\r\n','\n')
  // Reverse only the shared city/selection inputs and empty-roster guard.
  // The reference digests still protect all independent search mechanics.
  const baseline=text
   .replace("import {isHome,seedClass} from './tiers.mjs'\n","")
   .replace('choose(seedClass(q,t,pool),pool,t,random)','choose(q,pool,t,random)')
   .replace('!isHome(o)','o.id!==q.home').replace('isHome(o)','o.id===q.home')
   .replace("import {supports} from '../rules/catalog.mjs'\n","")
   .replace('return supports(q,chosen.map(b=>b.d),pool)','return chosen.map(b=>b.d)')
   .replace("import {equip} from './rules/construction.mjs'\n","")
   .replace("  if(q.buildRules&&(strategy!=='moveOnly'||t<rounds))plan=equip(plan,B,q,choices)\n","")
  const original=file==='search/candidates.mjs'?baseline
   .replace("import {residenceBase} from './city.mjs'","import {profiles} from '../profiles.mjs'")
   .replace('residenceBase(q)','profiles[q.home].goods')
   .replace("import {tryBonuses,partialStart} from './selection.mjs'\n","")
   .replace("&&(!partialStart(q,trial)||!(residenceBase(q)[k]>0))","")
   .replace("if(tryBonuses(q,trial)){","if(!q.required.length){")
   .replace(" if(!sources.length)return\n const original=pick(sources)"," const original=pick(sources)")
   :baseline.replace('eligible(B,q.region,q.home,base.tech,q)','eligible(B,q.region,q.home,base.tech)')
  assert.equal(createHash('sha256').update(original).digest('hex'),digest)
 }
 const previous=optimize(B,q,{coverage,extraTrials:12})
 const a=optimizeResearch(B,q,{coverage,seed:218})
 const b=optimize(B,q,{coverage,extraTrials:12})
 assert.deepEqual(b.layout,previous.layout)
 assert.deepEqual(a.layout,optimizeResearch(B,q,{coverage,seed:218}).layout)
 assert.equal(a.search.attempts,64)
 assert.equal(a.search.baselineCovered,null)
 assert.equal(a.search.baselineComplete,false)
 assert.ok(a.search.retainedRoads<a.search.potentialRoads)
 assert.deepEqual(a.stats,evaluate(a.layout).objectiveScore)
 assert.equal(validate(a.layout).roadNetworks,1)
})
test('empty cells form roads only where every source can reach one component',()=>{
 const full={width:12,height:10}
 const barrier={x:4,y:0,w:3,h:10}
 const house={x:8,y:1,w:3,h:3}
 const left={x:0,y:0,w:2,h:2}
 const right={x:8,y:7,w:2,h:2}
 assert.equal(openNetwork(full,[barrier,left,right],[house],'Dirt Road'),undefined)
 const v=openNetwork(full,[barrier,right],[house],'Dirt Road')
 assert.equal(Object.keys(v.roads).length,50-4-9)
 assert.equal(v.roads['0,0'],undefined)
 assert.equal(v.roads['7,1'],'Dirt Road')
 assert.equal(openNetwork(full,[barrier],[{...house,x:5}],'Paved Road'),undefined)
})
test('road removal preserves positive and negative street effects and a single network',()=>{
 const settings=objective({...q,required:[3174],allowNegative:['Health','FireSafety']},B)
 const {width,height}=settings
 const bakery={id:3174,x:1,y:1,w:5,h:4}
 const first={id:q.home,x:11,y:7,w:3,h:3}
 const last={...first,x:18,y:13}
 const plan={objective:settings,coverage:'road',tech:[],region:q.region,roadCost:'weighted',
  ...openNetwork({width,height},[bakery],[first,last],'Paved Road')}
 const original=score(plan,B,settings)
 assert.ok(original.passes&&original.totals.FireSafety<0)
 const small=trimRoads(plan,B)
 assert.ok(Object.keys(small.roads).length<Object.keys(plan.roads).length)
 assert.equal(validate(small).roadNetworks,1)
 assert.deepEqual(score(small,B,settings),original)
})
test('research honors mandatory types, zero tolerance, province, materials and goal order',()=>{
 for(const i of [15,16,18,9]){
  const {objective,coverage}=cases[i]
  const r=generate({objective:{...objective,tolerance:0,populationFirst:false},coverage,
   strategy:'research',extraTrials:12,road:'Dirt Road',seed:117})
  assert.ok(r.stats?.passes,'case '+(i+1))
  assert.equal(r.stats.missed,0)
  assert.equal(r.search.attempts,76)
  assert.deepEqual(r.stats.missing,[])
  assert.ok(Object.values(r.layout.roads).every(s=>s==='Dirt Road'))
  assert.equal(validate(r.layout).roadNetworks,1)
  assert.deepEqual(evaluate(r.layout).objectiveScore,r.stats)
 }
})
test('failed, expired and cancelled searches never run the other engine',async()=>{
 assert.throws(()=>createResearch(B,q,{budgetSeconds:5,extraTrials:2}))
 assert.throws(()=>createResearch(B,q,{seed:0}))
 assert.throws(()=>generate({objective:q,seed:1}))
 const impossible=optimizeResearch(B,{...q,width:8,height:8,required:[3620]})
 assert.equal(impossible.layout,null)
 assert.equal(impossible.search.attempts,0)
 let t=0
 const search=createResearch(B,q,{budgetSeconds:1},()=>t)
 t=1000
 assert.equal(search.step(),false)
 assert.equal(search.finish().reason,'Search timed out')
 const c=new AbortController()
 const r=await runResearch(B,q,{budgetSeconds:5},s=>{if(s.bestCovered!==null)c.abort()},c.signal)
 assert.ok(r.search.stopped&&r.stats.passes)
 assert.deepEqual(evaluate(r.layout).objectiveScore,r.stats)
})
