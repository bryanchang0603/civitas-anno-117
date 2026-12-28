import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import {buildings as B,evaluate,validate,generate} from './model.mjs'
import {objective,better,rank} from '../client/search/objective.mjs'
import {district} from '../client/infrastructure.mjs'
import {geometry,house,cells} from '../client/alns/grid.mjs'
import {binaryPack,integerRepair} from '../client/alns/integer.mjs'
import {stripRepair} from '../client/alns/strips.mjs'
import {networkRepair} from '../client/alns/network.mjs'
import {createAlns,runAlns} from '../client/alns/solver.mjs'
import {solve} from '../client/solve.mjs'
import {unlock,upgrade} from '../client/drainage.mjs'

const road='Paved Road'
const q={buildRules:true,region:'Roman',home:3087,width:28,height:12,priorities:['Money','Labor','Belief','Knowledge'],
 requireBoosts:false,allowNegative:['Health','FireSafety','Happiness'],tolerance:20}
const rect=(x,y,w,h)=>cells({x,y,w,h})
const streets=list=>Object.fromEntries(list.map(k=>[k,road]))
const context=plan=>{
 const analysis=district(plan,B),grid=geometry(plan,plan.objective,analysis.state.water)
 return {plan,q:plan.objective,B,road,analysis,grid,gaps:grid.gaps()}
}
const strip=()=>({region:'Roman',tech:[],coverage:'radius',operational:true,roadCost:'weighted',objective:objective(q,B),
 items:Array.from({length:9},(_,i)=>house(3087,i*3,6)),roads:streets(rect(0,9,28,1))})
function checked(r){
 const v=validate(r.layout)
 assert.ok(r.stats.passes&&v.validGeometry&&v.checks.passed)
 assert.equal(v.roadNetworks,1)
 assert.deepEqual(evaluate(r.layout).objectiveScore,r.stats)
 assert.equal(r.coveredKeys.length,r.stats.coveredHomes)
 assert.equal(r.search.after.homes,r.stats.homes)
 assert.equal(r.search.after.roads,v.roads)
}

test('0/1 packing enforces shared frontage, capacity, unreachable pockets and a node limit',()=>{
 const roads=streets(['6,3'])
 const result=binaryPack(rect(0,0,6,7),roads,3087)
 assert.equal(result.complete,true)
 assert.equal(result.add.length,4)
 const plan={region:'Roman',items:result.add,roads:{...roads,...streets(result.streets)},tech:[]}
 assert.equal(validate(plan).roadNetworks,1)
 assert.ok(validate(plan).checks.passed)
 // With only six rows, four houses would occupy every possible street.
 assert.ok(binaryPack(rect(0,0,6,6),roads,3087).add.length<4)
 assert.equal(binaryPack(rect(1,1,3,3),roads,3087).add.length,0)
 assert.equal(binaryPack(rect(0,0,6,7),roads,3087,{limit:1}).complete,false)
})

test('opening a landlocked pocket by removing one home gains four more',()=>{
 // A road above three homes. The remaining 9 × 7 tiles have no frontage.
 const plan={region:'Roman',tech:[],objective:objective({...q,width:9,height:11},B),
  items:[0,3,6].map(x=>house(q.home,x,1)),roads:streets(rect(0,0,9,1))}
 const ctx=context(plan)
 assert.equal(ctx.gaps[0].open,false)
 const candidate=integerRepair(ctx,0,()=>false)
 assert.equal(candidate.items.length,7)
 assert.equal(plan.items.filter(o=>!candidate.items.includes(o)).length,1)
 assert.ok(validate(candidate).checks.passed&&evaluate(candidate).objectiveScore.passes)
 assert.equal(validate(candidate).roadNetworks,1)
})

test('strip DP repacks a residential boundary in either orientation',()=>{
 for(const swap of [false,true]){
  const plan=strip()
  if(swap){
   Object.assign(plan.objective,{width:12,height:28})
   plan.items=plan.items.map(({x,y})=>house(3087,y,x))
   plan.roads=streets(rect(9,0,1,28))
  }
  const c=stripRepair(context(plan),0,()=>false)
  assert.ok(c.items.length>plan.items.length)
  assert.equal(validate(c).roadNetworks,1)
  assert.ok(evaluate(c).objectiveScore.passes)
 }
})

test('a service can move to connect a previously isolated southern plot',()=>{
 const plan={region:'Roman',objective:objective({...q,width:10,height:10},B),tech:[],
  roads:streets([...rect(6,0,1,10),'5,3']),items:[{id:3527,x:0,y:1,w:5,h:6},house(3087,3,7)]}
 const before=structuredClone(plan)
 const candidate=networkRepair(context(plan),0,()=>false,()=>.5)
 assert.deepEqual(plan,before)
 assert.equal(candidate.items.find(o=>o.id===3527).y,0)
 assert.ok(candidate.items.some(o=>o.id===3087&&o.x===0&&o.y===7))
 assert.ok(validate(candidate).checks.passed&&evaluate(candidate).objectiveScore.passes)
})

test('web and MCP rebuild the same saved plan without mutating it, and respect the stop signal',async()=>{
 const current=strip(),copy=structuredClone(current)
 const opts={strategy:'alns',current,seed:412,compactRoads:true}
 const a=generate(opts),b=await solve(B,q,opts,()=>{},new AbortController().signal)
 checked(a);checked(b)
 assert.deepEqual(current,copy)
 assert.deepEqual(a.layout,b.layout)
 const before=evaluate(current).objectiveScore
 assert.ok(better(rank(a.stats,current.objective,0),rank(before,current.objective,0)))
 assert.deepEqual(a.search.operators,b.search.operators)
 assert.equal(a.search.attempts,64)
 assert.ok(a.search.operators.every(o=>o.attempts>0))
 assert.ok(a.search.operators.some(o=>o.weight!==1))
 assert.ok(a.search.after.homes>a.search.before.homes)
 const abort=new AbortController()
 abort.abort()
 const stopped=await runAlns(B,q,opts,()=>{},abort.signal)
 assert.ok(stopped.search.stopped)
 assert.deepEqual(stopped.layout,copy)
 const timer={ms:0}
 const run=createAlns(B,q,{...opts,budgetSeconds:1},()=>timer.ms)
 timer.ms=1000
 assert.equal(run.step(),false)
 assert.equal(run.finish().search.attempts,0)
})

test('seeded ALNS retains the requested coverage, city, technology, facility and priority rules',()=>{
 const params={objective:{region:'Roman',home:3141,cityLevel:3,width:30,height:26,required:[3527],excluded:[3174],
  allowOptional:true,excludeNegative:true,priorities:['Money','Labor','Belief','Knowledge'],populationFirst:false},
  seed:17,strategy:'alns',compactRoads:true,tech:['Nomadic Traders'],road:'Dirt Road',coverage:'road',extraTrials:3}
 const r=generate(params)
 checked(r)
 assert.equal(r.search.attempts,67)
 assert.equal(r.layout.objective.populationFirst,false)
 assert.equal(r.stats.city.level,3)
 assert.ok(r.layout.items.some(o=>o.id===3527)&&r.layout.items.every(o=>o.id!==3174))
 assert.deepEqual(r.layout.tech,params.tech)
 assert.ok(Object.values(r.layout.roads).every(t=>t==='Dirt Road'))
 assert.ok(r.stats.missedPercent<=10&&['Health','FireSafety','Happiness'].every(k=>r.stats.totals[k]>0))
 assert.equal(r.layout.coverage,'road')
 assert.deepEqual(generate(params).layout,r.layout)
})

test('all 14 residence classes, including Albion dry land, marsh and border lots, re-evaluate identically',()=>{
 let count=0
 for(const d of Object.values(B).filter(d=>d.resident)){
  for(const terrain of d.regions[0]==='Celtic'?['dry','marsh','border']:['dry']){
   const settings={...q,region:d.regions[0],home:d.id,width:36,height:28,allowNegative:[],allowOptional:true,excludeNegative:true}
   const r=generate({strategy:'alns',terrain,objective:settings,tech:terrain==='dry'?[]:[unlock,upgrade],compactRoads:true})
   checked(r);count++
   if(terrain!=='dry'){
    assert.ok(validate(r.layout).drainage.active>0)
    if(terrain==='border'){
     const homes=r.layout.items.filter(o=>B[o.id].resident)
     assert.ok(homes.every(o=>o.id===d.id||B[o.id].resident.tier<d.resident.tier))
     assert.ok(homes.some(o=>o.x>=18)&&homes.some(o=>o.x+3<=18))
    }
   }
  }
 }
 assert.equal(count,24)
})

test('invalid budgets, inaccessible current lots and incompatible options are rejected',()=>{
 assert.throws(()=>generate({strategy:'alns',objective:q,budgetSeconds:1,extraTrials:1}))
 assert.throws(()=>generate({strategy:'alns',objective:q,seed:0}))
 assert.throws(()=>generate({strategy:'alns',objective:q,minPopulation:10}))
 assert.throws(()=>generate({strategy:'refine',current:strip()}))
 assert.throws(()=>generate({strategy:'alns',current:strip(),terrain:'dry'}))
 assert.equal(generate({strategy:'alns',current:{...strip(),roads:{}}}).reason,'Check layout')
 assert.equal(generate({strategy:'alns',current:{...strip(),operational:false}}).reason,'Check layout')
 assert.equal(generate({strategy:'alns',current:{...strip(),roads:{...strip().roads,'0,0':road}}}).reason,'Check layout')
})

test('every language has the controls and operator breakdown',()=>{
 const dir=new URL('../client/locale/',import.meta.url)
 for(const f of readdirSync(dir).filter(f=>f.endsWith('.json'))){
  const {ui}=JSON.parse(readFileSync(new URL(f,dir)))
  for(const key of ['Improve current layout','Rebuild neighborhoods','Integer programming','Strip packing',
   'Roads and buildings','Improvements','Before / after','Uses the saved objective and selected budget. Roads, homes and facilities may move.',
   'Rebuilds small gaps, long strips and road networks. Keeps the best valid layout found.'])assert.ok(ui[key],f+' '+key)
 }
})
