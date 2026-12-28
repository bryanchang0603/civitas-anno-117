import test from 'node:test'
import assert from 'node:assert/strict'
import {buildings as B,generate,validate,evaluate} from './model.mjs'
import {district} from '../client/infrastructure.mjs'
import {stageChecks} from '../client/rules/catalog.mjs'
import {districtTotals} from '../client/district-totals.mjs'
import {eligible} from '../client/search/effects.mjs'
const point=(id,x,y)=>({x,y,id,w:B[id].w,h:B[id].h})
const row=(n,y=0,road='Dirt Road')=>Object.fromEntries(Array.from({length:n},(_,x)=>[x+','+y,road]))
const input=(items,roads,region='Roman')=>({buildRules:true,region,tech:[],items,roads})
const base={region:'Roman',home:3087,height:28,width:36,buildRules:true,requireBoosts:false,tolerance:20,
 priorities:['Money','Labor','Belief','Knowledge'],excludeNegative:true,allowOptional:true}
test('factory effects require a reachable warehouse even inside the effect radius',()=>{
 const plan=input([point(3174,0,1),point(3087,5,1),point(3310,32,1)],row(39))
 const measure=()=>evaluate(plan,[3174])
 assert.equal(measure().matched,1)
 delete plan.roads['12,0']
 assert.equal(measure().matched,0)
 assert.equal(measure().rules.missingWarehouse,1)
 plan.roads=row(50)
 plan.items[2]=point(3310,33,1)
 assert.equal(measure().rules.issues[0].distance,31)
 assert.ok(!measure().checks.passed)
 plan.roads['9,0']=plan.roads['10,0']=plan.roads['11,0']='Paved Road'
 assert.equal(measure().matched,1)
 plan.items.pop()
 assert.equal(measure().checks.storage,false)
 assert.equal(evaluate({...plan,operational:false},[3174]).operationalMatched,0)
})
test('a real channel or an edge route powers a cistern, then road distance supplies a Forum or Baths',()=>{
 for(const id of [3617,3620]){
  const plan={...input([point(19753,1,1),point(id,8,1)],row(32)),objective:base}
  let v=validate(plan)
  assert.equal(v.checks.water,true)
  assert.deepEqual(v.rules.routes[0].edge,[0,1])
  assert.equal(v.rules.networks[0].used,id===3617?25:35)
  plan.objective={...base,edgeWater:false}
  assert.equal(validate(plan).checks.water,false)
  plan.items.push(point(19691,0,8))
  assert.equal(validate(plan).checks.water,true)
  delete plan.roads['6,0']
  assert.equal(validate(plan).rules.issues[0].reason,'Supplied cistern')
 }
})
test('a ring of buildings blocks an edge feed, and a dry cistern gives no bonus',()=>{
 const plan={...input([point(19753,4,4),point(3087,1,4),point(3087,7,4),
  point(3087,4,8),point(3087,4,1)],{'4,7':'Paved Road','5,7':'Paved Road','6,7':'Paved Road'}),objective:base}
 const result=evaluate(plan,[19753])
 assert.equal(result.checks.water,false)
 assert.equal(result.matched,0)
})
test('Egyptian irrigation is independent of aqueducts and the border shortcut',()=>{
 const plan={...input([point(182854,2,1)],row(24),'Egyptian'),objective:{...base,region:'Egyptian',home:149684}}
 assert.equal(validate(plan).checks.water,false)
 plan.items.push(point(149791,10,4))
 assert.equal(validate(plan).checks.water,false)
 plan.items.push(point(153010,1,8))
 assert.ok(validate(plan).checks.passed)
 assert.equal(validate(plan).rules.routes[0].source,2)
})
test('separate upgrade thresholds count distinct services at each earlier tier and respect branches',()=>{
 const steps=(id,...products)=>stageChecks(id,new Set(products)).map(s=>s.met)
 assert.deepEqual(steps(3087),[])
 assert.deepEqual(steps(3142,2680,2679),[false,true])
 assert.deepEqual(steps(3145,2671,2680,31757),[true,true,false])
 assert.deepEqual(steps(3145,2671,2680,31757,2681),[true,true,true])
 assert.deepEqual(steps(6472,2671,6707),[true,true])
 assert.deepEqual(steps(6514,2671,6707),[true,false])
 assert.deepEqual(steps(150585,151674,151675),[true,true])
 assert.deepEqual(steps(150587,151674,151675),[true,false])
 assert.deepEqual(steps(150587,151674,2680),[true,true])
 const plan=input([point(3142,8,1),point(3527,1,1),point(3527,12,1)],row(23))
 assert.equal(validate(plan).rules.failedUpgrades,1)
 assert.equal(districtTotals(plan,B).totals.Population,0)
 plan.items[2]=point(3616,12,1)
 assert.equal(validate(plan).rules.failedUpgrades,0)
 assert.ok(districtTotals(plan,B).totals.Population>0)
 delete plan.roads['11,0']
 assert.equal(validate(plan).rules.failedUpgrades,1)
})
test('shared shrine allowance, duplicate monuments and special sites are checked',()=>{
 const p={...input([point(80710,0,1),point(81021,4,1)],row(10)),shrineLimit:1}
 assert.equal(validate(p).checks.limits,false)
 p.shrineLimit=2
 assert.equal(validate(p).checks.limits,true)
 assert.equal(validate(input([point(31032,0,1),point(31032,50,1)],row(90))).checks.limits,false)
 const hasMill=q=>eligible(B,'Roman',3087,[],q).some(b=>b.d.id===3075)
 assert.equal(hasMill(base),false)
 assert.equal(hasMill({...base,assumeSites:true}),true)
})
test('all engines build warehouses for a required factory and enforce each residence upgrade',()=>{
 for(const strategy of ['refine','research','frontier','alns']){
  const q={...base,home:3142,exactTier:true,required:[3174],shrineLimit:0,tolerance:100}
  const r=generate({strategy,objective:q,compactRoads:true})
  assert.ok(r.stats?.passes,strategy)
  const v=validate(r.layout)
  assert.ok(v.checks.passed&&v.checks.storage&&v.checks.upgrades)
  assert.ok(r.layout.items.some(o=>o.id===3310))
  assert.equal(v.rules.shrines,0)
  assert.ok([...district(r.layout,B).state.rules.stages.values()].every(stages=>stages.length===2&&stages.every(t=>t.met)))
  assert.deepEqual(evaluate(r.layout).objectiveScore,r.stats)
 }
})
test('Egyptian granaries are storage and cannot substitute for a general warehouse',()=>{
 const granary=point(152969,0,1)
 const p=input([granary],row(30),'Egyptian')
 assert.equal(validate(p).checks.storage,true)
 p.items.push(point(152012,8,1))
 assert.equal(validate(p).rules.missingWarehouse,1)
 p.items.push(point(149842,21,1))
 assert.equal(validate(p).checks.storage,true)
})
test('a source has a finite budget and unused water on a disconnected line does not count',()=>{
 const p=input([point(19691,-5,5),point(19691,-28,5),point(19753,0,1),point(3620,4,1),
  point(3620,15,1),point(3620,26,1),point(3620,37,1)],row(50,0,'Paved Road'))
 const v=validate(p)
 assert.deepEqual(v.rules.networks.map(n=>n.used).sort((a,b)=>a-b),[0,85])
 assert.equal(v.rules.issues[0].reason,'Water capacity')
 assert.equal(v.checks.water,false)
})
test('ALNS repairs missing storage on a saved lot and leaves its source unchanged',()=>{
 const p=input([point(3174,0,1),point(3087,7,1),point(3087,10,1),point(3087,13,1)],row(30))
 p.objective={...base,allowNegative:['Health','Happiness','FireSafety'],required:[3174]}
 const original=structuredClone(p)
 assert.equal(validate(p).rules.missingWarehouse,1)
 const r=generate({strategy:'alns',current:p})
 assert.deepEqual(p,original)
 assert.ok(r.stats?.passes&&r.search.repairedInput)
 assert.equal(validate(r.layout).rules.missingWarehouse,0)
 assert.deepEqual(r.stats,evaluate(r.layout).objectiveScore)
})
