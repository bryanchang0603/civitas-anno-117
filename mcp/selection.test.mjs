import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {buildings as B,technologies,generate,evaluate,validate} from './model.mjs'
import {layers} from '../client/engine.mjs'
import {eligible,objective,score} from '../client/optimizer.mjs'
import {residenceEffects} from '../client/search/selection.mjs'
import {needGroups} from '../client/catalog.mjs'

const base={region:'Roman',home:3141,width:24,height:24,priorities:['Money','Labor']}
const strategies=['refine','research','frontier']
const ids=rows=>rows.map(x=>x.d.id)
const all=ids(eligible(B,base.region,base.home))

test('catalog paths cover unique eligible IDs across all classes and tech states',()=>{
 const homes=Object.values(B).filter(d=>d.resident)
 assert.equal(homes.length,14)
 for(const d of homes)for(const tech of [[],Object.keys(technologies)]){
  const home=d.id,region=d.regions[0],q=objective({region,home,excludeNegative:true},B)
  const raw=eligible(B,region,home,tech)
  const pool=eligible(B,region,home,tech,q)
  assert.deepEqual(ids(pool),ids(raw).filter(id=>{
   const values=layers(B[id],tech).flatMap(l=>l.fx.filter(f=>f.targets.includes(home)).flatMap(f=>Object.values(f.attrs)))
   return !values.some(n=>n<0)||values.some(n=>n>0)
  }))
  const groups=needGroups(pool.map(x=>x.d))
  assert.deepEqual(new Set(groups.flatMap(g=>[...g.ids])),new Set(ids(pool)))
 }
})
test('classification keeps mixed effects and distinguishes research, class and Prestige',()=>{
 const home=149684,region='Egyptian',q=objective({home,region,excludeNegative:true},B)
 const id=152012,tech=['Kamel Wazaars']
 assert.equal(residenceEffects(B[id],home).penaltyOnly,true)
 assert.ok(!ids(eligible(B,region,home,[],q)).includes(id))
 assert.ok(ids(eligible(B,region,home,[],{...q,required:[id]})).includes(id))
 const entry=eligible(B,region,home,tech,q).find(b=>b.d.id===id)
 assert.deepEqual([entry.attrs.Health,entry.attrs.Money,entry.attrs.Population],[-2,2,1])
 assert.ok(!ids(eligible(B,region,home,tech,{...q,excluded:[id]})).includes(id))
 assert.ok(residenceEffects(B[2793],3141).penaltyOnly)
 assert.ok(!residenceEffects(B[3174],3141).penaltyOnly)
 const scoped={...B[2793],effects:[...B[2793].effects,{attrs:{Prestige:2},targets:[3087]}]}
 assert.ok(residenceEffects(scoped,3141).penaltyOnly)
 assert.ok(!residenceEffects(scoped,3087).penaltyOnly)
 assert.deepEqual([[],['Market Forces']].map(t=>layers(B[3527],t)[0].r),[28,35])
})
test('reject contradictory settings and keep old coverage defaults',()=>{
 const legacy=objective(base,B)
 assert.deepEqual([legacy.allowOptional,legacy.requireBoosts,legacy.excludeNegative],[false,true,false])
 for(const patch of [{required:[3527],excluded:[3527]},{excluded:[3141]},{excluded:[152012]},
    {excluded:[3527,3527]},{allowOptional:0},{excludeNegative:1},{requireBoosts:null}])
  assert.throws(()=>generate({objective:{...base,...patch}}))
})
for(const strategy of strategies){
 test(strategy+' can omit every source while enforcing guards and bans',()=>{
  const q={...base,requireBoosts:false,excluded:all,excludeNegative:true,allowOptional:true}
  // A Plebeian cannot be upgraded if every first-tier service is banned.
  assert.equal(generate({strategy,objective:q}).layout,null)
  q.buildRules=false // Replay the previous, score-only control below.
  const run=patch=>generate({strategy,objective:{...q,...patch}})
  const r=run({})
  assert.ok(r.stats?.passes)
  assert.ok(r.layout.items.every(o=>o.id===q.home))
  assert.equal(validate(r.layout).roadNetworks,1)
  assert.equal(run({requireBoosts:true}).layout,null)
  const unsafe={home:3087,excluded:ids(eligible(B,'Roman',3087))}
  assert.equal(run(unsafe).layout,null)
 })
 test(strategy+' combines mandatory types, optional boosts and research without bypassing exclusions',()=>{
  const q={...base,exactTier:true,required:[3527],excluded:[3174],excludeNegative:true,tolerance:0}
  const tech=['Nomadic Traders','Market Forces']
  const run=(objective,tech=[])=>generate({strategy,objective,tech})
  const plain=run(q),active=run(q,tech)
  assert.equal(active.stats.people/active.stats.homes,plain.stats.people/plain.stats.homes+1)
  const r=run({...q,allowOptional:true},tech)
  assert.ok(r.stats?.passes)
  assert.equal(r.stats.missed,0)
  assert.ok(r.layout.items.some(o=>o.id===3527))
  assert.ok(!r.layout.items.some(o=>o.id===3174))
  assert.deepEqual(r.layout.tech,tech)
  assert.deepEqual(evaluate(JSON.parse(JSON.stringify(r.layout))).objectiveScore,r.stats)
  const placed=r.layout.items.find(o=>o.id!==3527&&o.id!==q.home)
  assert.ok(placed)
  assert.ok(!score(r.layout,B,{...q,excluded:[placed.id]}).passes)
 })
}
test('optimizer strings exist in all supported locales',()=>{
 const dir=new URL('../client/locale/',import.meta.url)
 const files=readdirSync(dir).filter(s=>s.endsWith('.json'))
 assert.equal(files.length,12)
 for(const f of files){
  const {ui}=JSON.parse(readFileSync(new URL(f,dir)))
  for(const k of ['Auto','Required','Excluded','Require a boost to every priority','Allow other beneficial buildings',
   'Exclude penalty-only buildings','Required building unavailable','Optional bonuses','Remove spare roads and fill gaps',
   'Reclaim roads in current layout'])assert.ok(ui[k],f+' '+k)
 }
})
