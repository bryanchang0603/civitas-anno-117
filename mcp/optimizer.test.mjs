import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildings as B,generate,validate,evaluate} from './model.mjs'
import {score,eligible,objective} from '../client/optimizer.mjs'
import {profiles} from '../client/profiles.mjs'

const standard={region:'Roman',home:3087,width:36,height:28}
test('all 14 classes produce legal, connected lots and portable scores',()=>{
 const homes=Object.values(B).filter(d=>d.resident)
 assert.equal(homes.length,14)
 for(const d of homes){
  const region=d.regions[0],q={...standard,home:d.id,region,exactTier:true}
  const r=generate({objective:q})
  assert.ok(r.stats?.passes,d.name)
  assert.equal(r.stats.unsafe,0)
  assert.equal(r.layout.objective.tolerance,10)
  assert.deepEqual(r.layout.objective.priorities,['Belief','Knowledge','Money','Labor'])
  assert.equal(r.layout.items.filter(o=>B[o.id].resident&&o.id!==d.id).length,0)
  assert.ok(r.stats.missed*10<=r.stats.people)
  assert.ok(['Health','Happiness','FireSafety'].every(k=>r.stats.totals[k]>0))
  const historical=generate({objective:{...q,safetyScope:'home'}})
  assert.ok(Object.values(historical.stats.minimum).every(n=>n>0))
  assert.equal(r.stats.totals.Labor,Math.round(r.stats.people*profiles[d.id].labor*100)/100)
  assert.equal(validate(r.layout).roadNetworks,1)
  assert.equal(r.eligible,eligible(B,region,d.id,[],r.layout.objective).length)
  assert.deepEqual(evaluate(JSON.parse(JSON.stringify(r.layout))).objectiveScore,r.stats)
 }
})
test('mandatory buildings, safety support, negative exceptions and zero tolerance',()=>{
 const q={...standard,home:3142,required:[3174,3527],tolerance:0}
 const r=generate({objective:q})
 assert.ok(r.stats.passes)
 assert.equal(r.stats.missed,0)
 assert.ok(q.required.every(id=>r.layout.items.some(o=>o.id===id)))
 assert.ok(r.layout.items.some(o=>![q.home,...q.required].includes(o.id)))
 const relaxed=generate({objective:{...q,allowNegative:['FireSafety']}})
 assert.ok(relaxed.stats.passes)
 assert.ok(relaxed.stats.minimum.FireSafety<0)
 assert.ok(relaxed.stats.minimum.Health>0&&relaxed.stats.minimum.Happiness>0)
 assert.equal(score(relaxed.layout,B,q).passes,false)
 assert.equal(validate(relaxed.layout).checks.passed,true)
})
test('tolerance uses population, not building count, and stacking does not duplicate effects',()=>{
 // Nine homes receive +1 each, one does not. 4 of 49 people miss the market.
 const items=[{id:3527,x:0,y:3,w:5,h:6},{id:3527,x:5,y:3,w:5,h:6}]
 const roads={}
 for(let i=0;i<=26;i++)roads[i+',2']='Paved Road'
 roads['50,2']='Dirt Road'
 for(const x of [0,3,6,9,12,15,18,21,24,50])items.push({x,y:-1,w:3,h:3,id:3087})
 // Shift the entire test into the lot.
 for(const o of items)o.y++
 const layout={items,region:'Roman',roads:Object.fromEntries(Object.entries(roads).map(([k,v])=>[k.replace(',2',',3'),v])),tech:[]}
 const q={...standard,width:56,required:[3527],allowNegative:['FireSafety','Health'],tolerance:9}
 const s=score(layout,B,q)
 assert.deepEqual([s.coveredHomes,s.homes,s.covered,s.people,s.passes],[9,10,45,49,true])
 assert.equal(score(layout,B,{...q,tolerance:8}).passes,false)
 assert.equal(score(layout,B,{...q,allowNegative:['Health']}).passes,false)
 assert.equal(score({...layout,tech:['Nomadic Traders']},B,q).people,58)
})
test('reordering objectives changes the target and the search stays reproducible',()=>{
 const run=priorities=>generate({objective:{...standard,populationFirst:false,priorities}})
 const f=run(['Belief','Knowledge']),k=run(['Knowledge','Belief'])
 assert.ok(f.stats.totals.Belief>k.stats.totals.Belief)
 assert.ok(k.stats.totals.Knowledge>f.stats.totals.Knowledge)
 assert.deepEqual(run(['Belief','Knowledge']).layout,f.layout)
})
test('large lots use repeated blocks and recheck all effects after combining',()=>{
 const q={...standard,width:96,height:96}
 const r=generate({objective:q})
 assert.ok(r.stats.passes&&r.stats.homes>300)
 assert.equal(validate(r.layout).roadNetworks,1)
 assert.deepEqual(evaluate(r.layout).objectiveScore,r.stats)
})
test('invalid and impossible settings never return an applicable result',()=>{
 for(const changes of [{width:0},{height:139},{home:6414},{allowNegative:['Money']},{priorities:[]},{tolerance:-1},{required:[3527,3527]}])
  assert.throws(()=>objective({...standard,...changes},B))
 assert.throws(()=>generate({objective:{...standard,required:[5570]}}))
 assert.throws(()=>generate({objective:standard,tech:['Marsh Drainage']}))
 const huge=Object.values(B).find(b=>b.name==='Temple'&&b.regions.includes('Roman'))
 assert.equal(generate({objective:{...standard,width:8,height:8,required:[huge.id]}}).layout,null)
})
