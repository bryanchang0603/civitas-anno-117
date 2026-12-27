import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildings as B,sampleFor} from './model.mjs'
import {districtTotals} from '../client/district-totals.mjs'
import {district} from '../client/infrastructure.mjs'
import {initMarsh} from '../client/drainage.mjs'
import {staffing} from '../client/staffing.mjs'
import {score} from '../client/optimizer.mjs'

const building=(id,x,y)=>({id,x,y,w:B[id].w,h:B[id].h})
function single(home=3087,cityLevel=0){
 const region=B[home].regions[0]
 const plan={region,tech:[],items:[building(home,0,0)],roads:{'0,3':'Dirt Road'},objective:{region,home,cityLevel}}
 initMarsh(plan)
 return plan
}

test('mixed residences reconcile with the visible district and keep class balances separate',()=>{
 const plan=sampleFor('Roman')
 const {byClass,totals}=districtTotals(plan,B,district(plan,B))
 assert.deepEqual([...byClass.values()].map(r=>[r.Homes,r.Population,r.Labor,r.Jobs,r.Balance]),
  [[24,120,60,3,57],[22,286,85.8,12,73.8],[16,304,60.8,0,60.8],[6,162,16.2,0,16.2]])
 assert.deepEqual(totals,{Health:277,FireSafety:-178,Happiness:360,Belief:206,Knowledge:106,
  Money:1725,Population:872,Prestige:452,Homes:68,Blocked:0,Labor:222.8,Jobs:15,Balance:207.8})
})

test('all 14 classes match the optimizer at level zero and with a city modifier',()=>{
 const homes=Object.values(B).filter(d=>d.resident)
 assert.equal(homes.length,14)
 for(const d of homes)for(const cityLevel of [0,3]){
  const plan=single(d.id,cityLevel)
  const {byClass,totals,cityLevel:level}=districtTotals(plan,B)
  assert.equal(level,cityLevel)
  assert.equal(byClass.size,plan.region==='Roman'?4:5)
  assert.equal(totals.Homes,1)
  assert.deepEqual(byClass.get(d.id),totals)
  const stats=score(plan,B,plan.objective)
  for(const [key,n] of Object.entries(stats.totals))assert.equal(totals[key],n,d.name+' '+key)
 }
})

test('workforce costs include placed jobs without matching residents and clear when removed',()=>{
 const counts={}
 for(const [id,[home,jobs]] of Object.entries(staffing)){
  assert.ok(B[home].resident&&B[id].regions.every(r=>B[home].regions.includes(r)))
  assert.ok(Number.isInteger(jobs)&&jobs>0)
  const group=B[id].group
  counts[group]=(counts[group]||0)+1
 }
 assert.deepEqual(counts,{Production:230,Infrastructure:13,Services:18})
 const plan=single()
 plan.items.push(building(3174,8,4))
 const {byClass}=districtTotals(plan,B)
 assert.equal(byClass.get(3141).Balance,-3)
 assert.equal(byClass.get(3087).Balance,2)
 plan.items=[]
 const {totals}=districtTotals(plan,B)
 assert.ok(Object.values(totals).every(n=>n===0))
})

test('blocking homes and sources, changing technology and overlapping effects update totals',()=>{
 const plan=single()
 plan.items.push(building(3527,0,4),building(3527,5,4))
 plan.roads['5,3']='Paved Road'
 const pop=()=>districtTotals(plan,B).totals.Population
 assert.equal(pop(),5)
 plan.tech=['Nomadic Traders']
 assert.equal(pop(),6)
 delete plan.roads['5,3']
 assert.equal(pop(),6)
 plan.roads={'3,0':'Dirt Road'}
 assert.equal(pop(),4)
 plan.roads={}
 assert.equal(pop(),0)
 assert.equal(districtTotals(plan,B).totals.Blocked,1)
 plan.operational=false
 // Street-distance market effects still require a path.
 assert.equal(pop(),4)
 assert.equal(districtTotals(plan,B).potential,true)
})

test('an Albion residence on undrained marsh contributes only in potential mode',()=>{
 const plan=single(6414)
 const dry=districtTotals(plan,B).totals
 assert.ok(dry.Population>0)
 plan.marsh['1,1']=true
 const flooded=districtTotals(plan,B).totals
 assert.deepEqual([flooded.Blocked,flooded.Population,flooded.Labor],[1,0,0])
 plan.operational=false
 assert.equal(districtTotals(plan,B).totals.Population,dry.Population)
})

test('potential coverage previews disconnected radius effects without changing job costs',()=>{
 const plan=single()
 plan.items.push(building(3174,0,4))
 plan.roads={'3,0':'Dirt Road'}
 const live=districtTotals(plan,B).totals
 const preview=districtTotals({...plan,operational:false},B).totals
 assert.deepEqual([live.Money,preview.Money,live.Jobs,preview.Jobs],[5,7,3,3])
})
