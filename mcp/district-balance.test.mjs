import test from 'node:test'
import assert from 'node:assert/strict'
import {buildings as B,generate,evaluate} from './model.mjs'
import {objective,score} from '../client/optimizer.mjs'
import {evaluateTrial} from '../client/search/evaluation.mjs'
import {retain} from '../client/search/constraints.mjs'
import {district} from '../client/infrastructure.mjs'

const base={home:3141,region:'Roman',width:54,height:36,priorities:['Money','Labor'],requireBoosts:false}
const home=(x,y=0)=>({id:base.home,x,y,w:3,h:3})
const bakery={id:3174,x:0,y:4,w:4,h:5}
const layout={region:'Roman',roads:Object.fromEntries(Array.from({length:45},(_,x)=>[x+',3','Paved Road'])),
 items:[bakery,home(0),home(35),home(39)],tech:[],objective:base}
test('one negative home is valid at +1 district fire safety, zero fails, exceptions are per attribute',()=>{
 const q=objective(base,B)
 const s=score(layout,B,q)
 assert.equal(q.safetyScope,'district')
 assert.equal(s.minimum.FireSafety,-1)
 assert.equal(s.violations.FireSafety,1)
 assert.equal(s.totals.FireSafety,1)
 assert.deepEqual(s.failedGuards,[])
 assert.ok(s.passes&&s.coveredHomes===3)
 assert.equal(evaluateTrial(layout,B,q).layout.items.length,4)
 assert.equal(score(layout,B,{...base,safetyScope:'home'}).passes,false)
 const zero={...layout,items:layout.items.slice(0,3)}
 const ss=score(zero,B,q)
 assert.equal(ss.totals.FireSafety,0)
 assert.equal(ss.passes,false)
 assert.deepEqual(ss.failedGuards,['FireSafety'])
 assert.equal(score(zero,B,{...base,allowNegative:['Health']}).passes,false)
 assert.equal(score(zero,B,{...base,allowNegative:['FireSafety']}).passes,true)
 assert.throws(()=>objective({...q,safetyScope:'unknown'},B))
 const disconnected={...layout,roads:{'0,3':'Paved Road'}}
 assert.equal(score(disconnected,B,q).passes,false)
})
test('each attribute has a separate balance across covered and uncovered homes',()=>{
 const q=objective({...base,exactTier:true,required:[3174],tolerance:67},B)
 const s=score(layout,B,q)
 assert.equal(s.coveredHomes,1)
 assert.equal(s.passes,true)
 assert.equal(score(layout,B,{...q,tolerance:66}).passes,false)
 // No home meets all three limits in isolation.
 const a=district(layout,B)
 const deltas=[[-4,0,-2],[-2,-2,-5],[-2,0,-4]]
 for(const [i,h] of a.houses.entries()){
  const [Health,FireSafety,Happiness]=deltas[i]
  a.incoming.set(h,[{s:a.sources[0],applied:[{id:1,attrs:{Health,FireSafety,Happiness}}]}])
 }
 const result=evaluateTrial(layout,B,q,a)
 assert.deepEqual(result.stats.minimum,{Health:-1,FireSafety:-1,Happiness:-1})
 for(const key of ['Health','FireSafety','Happiness'])assert.equal(result.stats.totals[key],1)
 assert.ok(result.stats.passes&&result.stats.homes===3)
})
test('district repair retains helpful homes, strict fractional zero is never rounded up',()=>{
 const q=objective(base,B)
 const row=Health=>({people:12,safe:true,covered:true,attrs:{Health,FireSafety:1,Happiness:1}})
 const rows=[row(.1),row(.2),row(-.3)]
 assert.equal(retain(rows,q).kept.length,2)
 assert.equal(retain([...rows,row(.0001)],q).kept.length,4)
})
test('all optimizers keep negative local values when the three city-level-adjusted totals pass',()=>{
 for(const strategy of ['refine','research','frontier']){
  const r=generate({strategy,objective:{...base,cityLevel:10,excludeNegative:true,allowOptional:true},compactRoads:true})
  assert.ok(r.stats.passes)
  assert.ok(Object.values(r.stats.minimum).some(v=>v<0),strategy)
  for(const k of ['Health','Happiness','FireSafety'])assert.ok(r.stats.totals[k]>0)
  assert.deepEqual(evaluate(r.layout).objectiveScore,r.stats)
 }
})
