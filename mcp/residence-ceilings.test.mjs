import test from 'node:test'
import assert from 'node:assert/strict'
import {buildings as B,generate,evaluate,validate} from './model.mjs'
import {objective,score} from '../client/optimizer.mjs'
import {tiers} from '../client/search/tiers.mjs'
import {evaluateTrial} from '../client/search/evaluation.mjs'
import {reclaim} from '../client/search/road-space.mjs'
import {districtTotals} from '../client/district-totals.mjs'
import {district} from '../client/infrastructure.mjs'
import {solve} from '../client/solve.mjs'
import {margins} from '../client/frontier/margins.mjs'

const defaults={region:'Celtic',home:6514,buildRules:true,width:54,height:12,
 required:[6727],tolerance:20,priorities:['Money','Labor','Belief','Knowledge']}
const placed=(id,x,y=4)=>({id,x,y,w:B[id].w,h:B[id].h})
function street(options={}){
 const q=objective({...defaults,...options},B)
 // Grammaticus reaches the western homes, Bardic Hearth reaches farther
 // east, and the last plot qualifies only for a Wader. All have access.
 return {region:q.region,tech:[],gates:[],marsh:{},channels:{},roadCost:'uniform',
  roads:Object.fromEntries(Array.from({length:54},(_,i)=>[i+',3','Paved Road'])),objective:q,
  items:[placed(6730,0),placed(6727,10),placed(30769,16),...[1,7,17,23,35,48].map(x=>placed(q.home,x,0))]}
}
const trial=plan=>evaluateTrial(plan,B,plan.objective)
function verify({layout,stats}){
 const copy=JSON.parse(JSON.stringify(layout))
 assert.ok(stats.passes&&validate(copy).checks.passed)
 assert.equal(validate(copy).roadNetworks,1)
 assert.deepEqual(evaluate(copy).objectiveScore,stats)
 const {totals}=districtTotals(copy,B)
 for(const k in stats.totals)assert.equal(stats.totals[k],totals[k],k)
 const {parts}=margins(district(copy,B),copy.objective)
 for(const k of ['Population','Money'])assert.equal(parts.goods[k]+parts.production[k]+parts.services[k],totals[k])
}
test('every class admits strictly lower provincial tiers and excludes peers and higher tiers',()=>{
 const homes=Object.values(B).filter(d=>d.resident)
 assert.equal(homes.length,14)
 for(const d of homes){
  const q=objective({region:d.regions[0],home:d.id},B)
  assert.equal(q.exactTier,false)
  assert.deepEqual(tiers({...q,exactTier:true}),[d.id])
  for(const h of homes)assert.equal(tiers(q).includes(h.id),
   h.id===d.id||h.regions.includes(q.region)&&h.resident.tier<d.resident.tier,h.name)
 }
 assert.throws(()=>objective({...defaults,exactTier:1},B))
})
test('a fixed street retains all qualifying houses with population-weighted coverage and class labor',()=>{
 const result=trial(street())
 verify(result)
 assert.deepEqual(result.stats.classes,{
  6514:{homes:4,people:68,covered:68,labor:13.6},
  6475:{homes:1,people:13,covered:13,labor:3.9},
  6414:{homes:1,people:2,covered:0,labor:1}
 })
 assert.equal(result.stats.totals.Labor,18.5)
 assert.equal(result.stats.totals.Money,179)
 assert.equal(result.stats.covered,81)
 assert.equal(result.coveredKeys.length,5)
 assert.ok(!score(result.layout,B,{...result.layout.objective,home:6475}).fits)
 assert.ok(!score(result.layout,B,{...result.layout.objective,home:6472}).fits)
 assert.ok(!score(result.layout,B,{...result.layout.objective,exactTier:true}).fits)
 const strict=trial(street({tolerance:0}))
 verify(strict)
 assert.equal(strict.stats.people,81)
 assert.equal(strict.stats.homes,5)
 const exact=trial(street({exactTier:true}))
 verify(exact)
 assert.equal(exact.stats.homes,4)
 assert.equal(exact.stats.people,68)
})
test('eligible alternatives are ranked by the requested objective and share island effects',()=>{
 const result=trial(street({populationFirst:false,priorities:['Labor'],cityLevel:1}))
 verify(result)
 assert.equal(result.stats.classes[6475].homes,5)
 assert.ok(!result.stats.classes[6514])
 const faith=trial(street({populationFirst:false,priorities:['Belief']}))
 verify(faith)
 assert.ok(faith.stats.classes[6471])
})
test('a switch to a lower tier repairs a zero district balance without evicting a household',()=>{
 const p=street()
 p.items=p.items.slice(0,7)
 p.items[2]=placed(71267,16)
 const r=trial(p)
 verify(r)
 assert.equal(r.stats.homes,4)
 assert.equal(r.stats.classes[6514].homes,3)
 assert.equal(r.stats.classes[6475].homes,1)
 assert.equal(r.stats.totals.FireSafety,1)
})
test('road reclamation and ALNS can reuse a saved mixed district without a forced upgrade',()=>{
 const initial=trial(street())
 const partial={...initial.layout,items:initial.layout.items.filter(o=>o.id!==6414)}
 const added=reclaim(partial,B,{passes:0})
 verify(added)
 assert.ok(added.stats.classes[6414]?.homes>0)
 const updated=generate({strategy:'alns',current:initial.layout,compactRoads:true})
 verify(updated)
 assert.ok(updated.stats.covered>=initial.stats.covered)
 assert.equal(updated.search.before.homes,initial.stats.homes)
})
test('all four strategies find lower homes on a tiny lot and never require a token Noble',async()=>{
 const q={...defaults,width:8,height:8,required:[],allowOptional:true,excludeNegative:true,requireBoosts:false}
 for(const strategy of ['refine','research','frontier','alns']){
  const options={strategy,compactRoads:true}
  const result=generate({objective:q,...options})
  verify(result)
  assert.equal(result.layout.objective.home,6514)
  assert.equal(result.stats.classes[6414].homes,result.stats.homes)
  const browser=await solve(B,q,options,()=>{},new AbortController().signal)
  assert.deepEqual(browser.stats,result.stats)
  assert.equal(generate({...options,objective:{...q,exactTier:true}}).layout,null)
 }
})
test('rebuilding with a lower ceiling replaces over-tier homes without changing the saved input',()=>{
 const {layout}=trial(street())
 const original=structuredClone(layout)
 const r=generate({current:layout,strategy:'alns',objective:{...layout.objective,home:6475}})
 verify(r)
 assert.ok(r.layout.items.every(o=>!B[o.id].resident||[6475,6414].includes(o.id)))
 assert.equal(r.layout.objective.home,6475)
 assert.deepEqual(layout,original)
})
