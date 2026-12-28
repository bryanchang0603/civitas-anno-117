import test from 'node:test'
import assert from 'node:assert/strict'
import {buildings as B,generate,evaluate,validate} from './model.mjs'
import {district} from '../client/infrastructure.mjs'
import {objective,score} from '../client/optimizer.mjs'
import {trimRoads} from '../client/research/network.mjs'
import {createAlns} from '../client/alns/solver.mjs'
import {reclaim} from '../client/search/road-space.mjs'
import {compactCurrent} from '../client/search/finish.mjs'
import {solve} from '../client/solve.mjs'
import {unlock,upgrade} from '../client/drainage.mjs'

const q={region:'Roman',home:3141,width:24,height:24,priorities:['Money','Labor'],requireBoosts:false}
const street='Paved Road'
const active=(a,h)=>new Set(a.incoming.get(h).flatMap(e=>e.applied.map(f=>f.id)))
function verify(p,r){
 assert.ok(r?.stats?.passes)
 assert.deepEqual(r.layout.items.slice(0,p.items.length),p.items)
 assert.equal(validate(r.layout).roadNetworks,1)
 assert.deepEqual(evaluate(r.layout).objectiveScore,r.stats)
 const a=district(p,B),b=district(r.layout,B)
 for(const h of a.houses)assert.deepEqual(active(b,h),active(a,h))
 for(const k in r.layout.roads)assert.equal(r.layout.roads[k],p.roads[k])
 assert.equal(Object.keys(r.layout.roads).length,r.space.after)
 assert.equal(r.stats.homes-a.houses.length,r.space.added)
 const prev=score(p,B,p.objective)
 assert.ok(r.stats.covered>=prev.covered&&r.stats.people>=prev.people&&r.stats.totals.Money>=prev.totals.Money)
}
test('unused wide streets become housing, with fixed buildings and intact mixed road materials',()=>{
 const roads={}
 for(let x=0;x<18;x++)for(let y=3;y<9;y++)roads[x+','+y]=x%2?'Dirt Road':street
 const plan={region:q.region,objective:objective(q,B),roads,tech:[],items:[0,15].map(x=>({id:3141,x,y:0,w:3,h:3}))}
 const copy=structuredClone(plan)
 const lean=reclaim(plan,B,{fill:false})
 assert.ok(lean.space.after<lean.space.before)
 assert.equal(lean.space.added,0)
 verify(plan,lean)
 const r=compactCurrent(plan,B)
 verify(plan,r)
 assert.ok(r.space.added>0)
 assert.ok(r.layout.items.slice(2).some(h=>plan.roads[h.x+','+h.y]))
 assert.deepEqual(plan,copy)
 assert.equal(reclaim({...plan,roads:{'0,3':street,'17,3':street}},B),null)
})
test('protect only viable entrances and weighted street effects at the range boundary',()=>{
 const market=B[3527]
 const distance=42
 const home={id:3141,x:distance-1,y:0,w:3,h:3}
 const source={id:market.id,x:0,y:4,w:market.w,h:market.h}
 const roads={}
 for(let x=0;x<distance+3;x++)for(let y=3;y<5;y++)if(y===3||x>=market.w)roads[x+','+y]=street
 for(let x=0;x<(market.w-1)*3&&x<distance;x++)roads[x+',3']='Dirt Road'
 const plan={region:q.region,objective:objective({...q,width:50,required:[3527],tolerance:0},B),roads,tech:[],items:[source,home],roadCost:'weighted'}
 const r=reclaim(plan,B,{fill:false})
 verify(plan,r)
 assert.ok(r.space.after<r.space.before)
 assert.ok(r.layout.roads['20,3']||r.layout.roads['20,4'])
})
const point=(id,x,y)=>({x,y,id,w:B[id].w,h:B[id].h})
const unrestricted={...q,home:3087,buildRules:true,allowNegative:['Health','FireSafety','Happiness']}
function ring(right,bottom,roads={}){
 for(let x=0;x<=right;x++)roads[x+',0']=roads[x+','+bottom]='Dirt Road'
 for(let y=1;y<bottom;y++)roads['0,'+y]=roads[right+','+y]='Dirt Road'
 return roads
}
// A detour keeps every front door connected after a cut at (16,0), but
// the trip between facilities becomes too long. The tail is always spare.
function supplyLoop(water){
 const right=water?46:40,bottom=water?76:16
 const supply=water?[point(19753,2,1),point(3617,29,1)]:[point(3174,1,1),point(3310,34,1)]
 const items=[point(3087,16,bottom-3),...supply]
 const roads=ring(right,bottom,{'16,0':'Dirt Road'})
 if(!water)for(let x=11;x<=13;x++)roads[x+',0']='Paved Road'
 for(let x=1;x<=4;x++)roads[right+x+','+bottom]='Dirt Road'
 const settings={...unrestricted,width:right+5,height:bottom+1}
 return {region:q.region,tech:[],coverage:'radius',roadCost:'weighted',items,roads,objective:objective(settings,B)}
}

for(const water of [false,true])test('keep the '+(water?'cistern to Forum':'warehouse to bakery')+' shortcut while deleting other streets',()=>{
 const plan=supplyLoop(water),cut=structuredClone(plan)
 delete cut.roads['16,0']
 const broken=validate(cut)
 assert.equal(broken.roadNetworks,1)
 assert.equal(broken.rules.issues[0].reason,water?'Supplied cistern':'Warehouse')
 if(!water){
  // Three paved tiles put this delivery exactly at the weighted boundary.
  const haul=district(plan,B).state.rules.haul.get(plan.items[1])
  assert.equal(haul.distance,haul.limit)
  assert.equal(validate({...plan,roadCost:'uniform'}).checks.storage,false)
 }
 const r=reclaim(plan,B,{fill:false})
 verify(plan,r)
 for(const candidate of [trimRoads(plan,B),r.layout]){
  assert.equal(candidate.roads['16,0'],'Dirt Road')
  assert.ok(Object.keys(candidate.roads).length<=Object.keys(plan.roads).length-4)
  assert.ok(validate(candidate).checks.passed)
  assert.ok(evaluate(candidate).objectiveScore.passes)
 }
})

test('a second market can take over a required effect when its road is longer but still in range',()=>{
 const home=point(3087,25,10)
 const items=[point(3527,20,1),point(3527,1,7),point(3087,10,1),point(3087,1,1),point(3087,26,1),home]
 const plan={region:q.region,tech:[],coverage:'radius',roadCost:'weighted',items,roads:ring(31,13),
  objective:objective({...unrestricted,width:32,height:14,required:[3527],tolerance:0},B)}
 const keepingNearest=reclaim(plan,B,{fill:false,switchProviders:false})
 const r=reclaim(plan,B,{fill:false})
 verify(plan,r)
 const distances=p=>district(p,B).incoming.get(home).map(e=>e.dist).sort((a,b)=>a-b)
 assert.deepEqual(distances(plan),[21,25])
 assert.deepEqual(distances(r.layout),[25])
 assert.ok(r.space.after<keepingNearest.space.after)
})

test('ALNS recovers street space before the first repair and reports the original baseline even on stop',()=>{
 const current=supplyLoop(false),copy=structuredClone(current)
 const input=Object.keys(current.roads).length
 const search=createAlns(B,q,{current,compactRoads:true})
 assert.ok(search.step())
 const result=search.finish(true)
 assert.equal(result.search.before.roads,input)
 assert.equal(result.search.attempts,1)
 assert.ok(result.search.after.roads<input-4)
 assert.equal(result.space.before,input)
 assert.equal(result.space.after,Object.keys(result.layout.roads).length)
 assert.ok(result.stats.passes)
 assert.deepEqual(current,copy)
})

test('all three web strategies and MCP re-score the returned layouts and frontier',async()=>{
 for(const strategy of ['refine','research','frontier']){
  const options={strategy,compactRoads:true,tech:['Nomadic Traders','Market Forces']}
  const r=await solve(B,q,options,()=>{},new AbortController().signal)
  const saved=generate({objective:q,...options})
  assert.deepEqual(r.layout,saved.layout)
  assert.ok(r.stats?.passes&&r.space.after<=r.space.before)
  assert.deepEqual(r.stats,evaluate(r.layout).objectiveScore)
  assert.equal(r.search.retainedRoads??r.space.after,r.space.after)
  if(strategy==='frontier')for(const [i,p] of r.alternatives.entries()){
   assert.deepEqual(p.stats,evaluate(p.layout).objectiveScore)
   assert.equal(p.stats.people,r.points[i].population)
   assert.equal(p.stats.totals.Money,r.points[i].income)
   assert.equal(p.parts.goods.Money+p.parts.services.Money+p.parts.production.Money,p.stats.totals.Money)
   if(i)assert.ok(r.points[i-1].population<r.points[i].population&&r.points[i-1].income>r.points[i].income)
  }
 }
 const opts={objective:q,strategy:'moveOnly',extraTrials:12}
 assert.deepEqual(generate({...opts,compactRoads:true}).layout,generate(opts).layout)
})
test('all residence classes, marsh and border cleanup retain safety and coverage',()=>{
 for(const d of Object.values(B).filter(d=>d.resident)){
  const settings={...q,home:d.id,region:d.regions[0],width:36,height:28,allowOptional:true,excludeNegative:true}
  const r=generate({objective:settings})
  assert.ok(r.stats?.passes,d.name)
  verify(r.layout,reclaim(r.layout,B,{passes:2}))
 }
 for(const terrain of ['marsh','border']){
  const settings={...q,region:'Celtic',home:6414,width:36,height:28}
  const r=generate({objective:settings,terrain,strategy:'frontier',tech:[unlock,upgrade]})
  assert.ok(r.stats?.passes)
  const next=reclaim(r.layout,B)
  verify(r.layout,next)
  for(const key of ['marsh','gates','channels','tech'])assert.deepEqual(next.layout[key],r.layout[key])
 }
})
