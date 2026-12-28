import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildings as B,generate,validate,evaluate} from './model.mjs'
import {cityStatus,impacts,cultures,residenceBase} from '../client/search/city.mjs'
import {profiles} from '../client/profiles.mjs'
import {eligible,objective,score,guards} from '../client/optimizer.mjs'
import {district} from '../client/infrastructure.mjs'
import {drainage,unlock,upgrade} from '../client/drainage.mjs'
import {Frontier,locate} from '../client/frontier/archive.mjs'
import {createFrontier,optimizeFrontier,runFrontier} from '../client/frontier/solver.mjs'
import {margins,insertionGain} from '../client/frontier/margins.mjs'
import {makeTerrain} from '../client/frontier/terrain.mjs'
import {solve} from '../client/solve.mjs'

const base={region:'Roman',home:3087,width:36,height:28}
const fen={...base,home:6414,region:'Celtic'}
const limits={Roman:40,Celtic:25,Egyptian:35}
const emptyPlan=q=>({items:[{x:0,y:0,id:q.home,w:3,h:3}],region:q.region,objective:q,
 roads:{'0,3':'Paved Road'},tech:[],marsh:{},gates:[],channels:{}})

test('all residences, levels, impacts and provincial cultures use the same fixed per-home rules',()=>{
 let checks=0
 for(const d of Object.values(B).filter(b=>b.resident)){
  const region=d.regions[0],home=d.id,raw={...base,region,home}
  const q=objective(raw,B),plan=emptyPlan(q)
  assert.equal(q.cityLevel,0)
  assert.deepEqual(residenceBase(q),profiles[home].goods)
  assert.deepEqual(score(plan,B,raw),score(plan,B,q))
  assert.deepEqual(cityStatus(q).effects,{Health:0,FireSafety:0,Happiness:0,Belief:0,Knowledge:0,Prestige:0})
  assert.throws(()=>objective({...q,cityLevel:limits[region]+1},B))
  for(const romanisation of region==='Roman'?['Roman']:cultures){
   let last=-1
   for(let cityLevel=0;cityLevel<=limits[region];cityLevel++){
    const normal=cityStatus({region,cityLevel,romanisation})
    if(cityLevel){assert(normal.threshold>last);last=normal.threshold}
    for(const cityImpact of impacts){
     const settings={...q,cityLevel,romanisation,cityImpact}
     const stats=score(plan,B,settings)
     assert.equal(stats.people,profiles[home].goods.Population)
     assert.equal(stats.totals.Money,profiles[home].goods.Money)
     for(const key of [...guards,'Belief','Knowledge']){
      const scaled=normal.effects[key]*(guards.includes(key)?cityImpact/100:1)
      const expected=Math.round(((profiles[home].goods[key]||0)+scaled)*10000)/10000
      assert.equal(stats.totals[key],expected)
      if(guards.includes(key))assert.equal(stats.violations[key],Number(expected<=0))
     }
     checks++
    }
   }
  }
 }
 assert.equal(checks,4376)
})
test('fractional effects hit strict zero, mixed Albion and Egypt differ, and invalid values are rejected',()=>{
 const raw={...base,home:3141}
 const s=score(emptyPlan(raw),B,{...raw,cityLevel:4})
 assert.equal(s.minimum.FireSafety,0)
 assert.equal(s.unsafe,1)
 assert.equal(score(emptyPlan(raw),B,{...raw,cityLevel:4,allowNegative:['FireSafety']}).unsafe,0)
 assert.deepEqual(cityStatus({...fen,cityLevel:11}).effects,
  {Happiness:-13.5,Health:-7,FireSafety:-2.9,Belief:13.5,Knowledge:12,Prestige:7})
 assert.equal(cityStatus({region:'Egyptian',cityLevel:35,cityImpact:125,romanisation:'Regional'}).effects.FireSafety,-3.1875)
 assert.equal(cityStatus({...base,cityLevel:3,cityImpact:150}).effects.FireSafety,-.75)
 for(const props of [{cityLevel:-1},{cityLevel:1.2},{cityLevel:'4'},{cityImpact:110},{romanisation:'Mixed'}]){
  assert.throws(()=>objective({...base,...props},B))
 }
 assert.throws(()=>validate({...emptyPlan(fen),objective:{...fen,cityLevel:26}}))
})
test('archive rejects dominated, unsafe and invalid replacements, and selects the income maximum for a floor',()=>{
 const a=new Frontier()
 const point=(people,Money,passes=true,covered=people)=>({stats:{people,covered,totals:{Money},passes},sources:1})
 assert(a.consider(point(20,10)))
 assert(a.consider(point(10,20)))
 assert(!a.consider(point(10,10)))
 assert(!a.consider(point(21,22,false)))
 assert(!a.consider(point(22,22),()=>null))
 assert(!a.consider(point(20,10)))
 assert(a.consider(point(15,21)))
 assert.deepEqual(a.points.map(p=>p.stats.people),[15,20])
 assert.equal(locate(a.points,15),0)
 assert.equal(locate(a.points,16),1)
 assert.equal(locate(a.points,21),-1)
})
test('a mandatory list allows only requested buildings and safety support',()=>{
 const q={...base,required:[3174,3187,3199,4831],cityLevel:3}
 const allowed=eligible(B,q.region,q.home).filter(b=>guards.some(k=>b.attrs[k]>0)).map(b=>b.d.id)
 const r=optimizeFrontier(B,q,{extraTrials:100})
 assert(r.points.length>0)
 for(const {layout,stats} of r.alternatives){
  assert(stats.passes&&stats.missed*10<=stats.people)
  assert(q.required.every(id=>layout.items.some(o=>o.id===id)))
  assert(layout.items.every(o=>o.id===q.home||q.required.includes(o.id)||allowed.includes(o.id)))
 }
})
test('portable choices and breakdowns respect city status, roads, guards and tolerance',()=>{
 const q={...base,buildRules:true,cityLevel:3}
 const opts={seed:117,extraTrials:100}
 const r=optimizeFrontier(B,q,opts)
 assert(r.points.length>1)
 assert.equal(r.search.attempts,164)
 assert.equal(r.search.operators.reduce((n,e)=>n+e.attempts,r.search.starts),164)
 assert(r.search.operators.some(e=>e.weight!==1))
 for(const [i,{layout,stats,parts}] of r.alternatives.entries()){
  assert(stats.passes&&stats.missed*10<=stats.people&&stats.unsafe===0)
  assert.equal(validate(layout).roadNetworks,1)
  assert.deepEqual(evaluate(JSON.parse(JSON.stringify(layout))).objectiveScore,stats)
  if(i)assert(r.points[i-1].population>0&&r.points[i-1].population<stats.people&&r.points[i-1].income>stats.totals.Money)
  for(const k of ['Population','Money'])assert.equal(parts.goods[k]+parts.services[k]+parts.production[k],stats.totals[k])
 }
 const target=r.points.at(-1).population
 const result=generate({objective:q,strategy:'frontier',minPopulation:target,...opts})
 assert(!('alternatives' in result))
 assert.deepEqual(result.points,r.points)
 assert.deepEqual(result.layout,r.alternatives.at(-1).layout)
 const miss=generate({objective:q,strategy:'frontier',minPopulation:target+1,...opts})
 assert.equal(miss.layout,null)
 assert.equal(miss.reason,'Minimum population not reached')
 assert.equal(miss.selectedIndex,-1)
 assert.throws(()=>generate({objective:q,minPopulation:1}))
})
test('duplicate services lose no unique effect and insertion agrees with actual street coverage',()=>{
 const q=objective({...base,priorities:['Money','Labor'],allowNegative:['Health','FireSafety']},B)
 const market={id:3527,x:0,y:3,w:5,h:6},copy={...market,x:5}
 const h={id:3087,x:10,y:3,w:3,h:3}
 const roads=Object.fromEntries(Array.from({length:14},(_,x)=>[x+',2','Paved Road']))
 const layout={...emptyPlan(q),items:[market,copy,h],roads,coverage:'road'}
 const m=margins(district(layout,B),q)
 assert.equal(m.bySite.get(market).people,0)
 assert.equal(m.bySite.get(copy).people,0)
 assert.equal(m.parts.services.Population,1)
 const prior={...layout,items:[h]}
 const parent={layout:prior,...margins(district(prior,B),q)}
 assert.equal(insertionGain(parent,market,B[3527],'Population'),1)
 assert.equal(insertionGain({...m,layout},market,B[3527],'Population'),0)
 assert.equal(insertionGain(parent,{...market,x:10},B[3527],'Population'),-4)
})
test('Albion marsh and border reserve working drainage and fail when gates or research disappear',()=>{
 for(const terrain of ['dry','marsh','border']){
  const q={...fen,cityLevel:5}
  const r=generate({objective:q,strategy:'frontier',terrain,tech:terrain==='dry'?[]:[unlock]})
  assert(r.stats.passes)
  const p=r.layout
  assert.deepEqual(evaluate(p).objectiveScore,r.stats)
  const v=validate(p)
  assert(v.checks.passed&&v.roadNetworks===1)
  if(terrain==='dry'){assert.equal(v.drainage.total,0);continue}
  assert(v.drainage.active===v.drainage.total&&v.drainage.wet===0&&v.drainage.active>0)
  assert(!validate({...p,tech:[]}).checks.drainage)
  assert(validate({...p,gates:[]}).floodedItems.length>0)
  const houses=p.items.filter(o=>o.id===q.home)
  if(terrain==='border')assert(houses.some(o=>o.x+3<=18)&&houses.some(o=>o.x>=18))
 }
 assert.throws(()=>generate({objective:fen,strategy:'frontier',terrain:'marsh'}))
 assert.throws(()=>generate({objective:base,strategy:'frontier',terrain:'border'}))
 assert.throws(()=>generate({objective:fen,strategy:'research',terrain:'border'}))
 for(const [width,height] of [[8,8],[36,28],[79,31],[128,128]])for(const tech of [[unlock],[unlock,upgrade]]){
  const q={...fen,width,height}
  const land=makeTerrain(q,'marsh',tech,'Paved Road')
  const w=drainage({...land,region:q.region,tech,items:[]})
  assert.equal(w.wetCount,0)
  assert.equal(w.total,w.active.size)
  assert.equal(w.excess,0)
  assert.equal(land.gates.length,Math.ceil(height/15)*(width>78&&tech.length===1?2:1))
 }
})
test('worker, cancellation and budget validation are independent of other solvers',async()=>{
 const r=await solve(B,base,{strategy:'frontier'},()=>{},new AbortController().signal)
 assert.equal(r.search.strategy,'frontier')
 assert.equal(r.search.attempts,64)
 assert(r.points.length>0)
 const c=new AbortController()
 c.abort()
 const stopped=await runFrontier(B,base,{},()=>{},c.signal)
 assert(stopped.search.stopped&&!stopped.layout)
 let t=0
 const run=createFrontier(B,base,{budgetSeconds:1},()=>t)
 t=1001
 assert(!run.step())
 assert.equal(run.finish().reason,'Search timed out')
 for(const opts of [{budgetSeconds:1,extraTrials:1},{seed:0},{minPopulation:-1}])assert.throws(()=>createFrontier(B,base,opts))
})
test('new optimizer labels exist in all supported locales',()=>{
 const keys=['Safety limit unreachable','City level','City status impact','Effect per Residence','Romanisation',...cultures,'Pareto frontier',
  'Compare population and gross income. Automatic coverage requires a boost to both.','Easy','Normal','Advanced','Hard',
  'Minimum population','Minimum population not reached','Layouts','Layout','Terrain','Dry land and marsh',
  'Adds Marsh Drainage and reserves space for gates and channels.','Marshland','Solid land','Total',
  'Assumes full goods supply, shoreline gates and no advisors. Labor is gross workforce.']
 for(const id of 'en de es fr it pt-BR pl ru ja ko zh-CN zh-TW'.split(' ')){
  const {ui,terms}=JSON.parse(readFileSync(new URL('../client/locale/'+id+'.json',import.meta.url)))
  for(const k of keys)assert.ok(ui[k]||terms[k],id+' '+k)
 }
})
test('city bounds distinguish individual and joint shortages without dropping a safety rule',()=>{
 const make=(cityLevel,allowNegative=[])=>generate({objective:{...base,buildRules:false,cityLevel,allowNegative,safetyScope:'home'},strategy:'frontier'})
 // The published per-house bound stays reproducible. It would be too
 // strong for district totals, where individual contributions can offset.
 const pooled=generate({objective:{...base,buildRules:false,cityLevel:24},strategy:'frontier'})
 assert.equal(pooled.bound,null)
 assert.ok(pooled.search.attempts>0)
 const at23=make(23)
 assert.equal(at23.bound,null)
 assert(at23.stats.passes)
 assert.deepEqual(make(24).bound,{attributes:['Health','Happiness'],needed:28,available:27})
 assert.deepEqual(make(28).bound,{attributes:['Happiness'],needed:15,available:14})
 assert.equal(make(28).layout,null)
 assert.equal(make(28,['Happiness']).bound,null)
 const high=generate({extraTrials:192,objective:{...fen,cityLevel:25},tech:[unlock],strategy:'frontier',terrain:'border'})
 assert(high.stats.passes)
 assert(high.layout.items.some(o=>o.id===fen.home&&o.x+o.w<=18))
 assert(high.layout.items.some(o=>o.id===fen.home&&o.x>=18))
})

test('benchmark sides use the largest applicable radius, rounded up, separately from street range',async()=>{
 const {testLot}=await import('../benchmarks/lot.mjs')
 const expected={Roman:[45,105],Celtic:[45,102],Egyptian:[53,138]}
 for(const d of Object.values(B).filter(b=>b.resident)){
  const region=d.regions[0]
  const [radius,range]=expected[region]
  assert.deepEqual(testLot(B,region,d.id),{width:radius,height:radius})
  assert.deepEqual(testLot(B,region,d.id,[],'range'),{width:range,height:range})
  assert.equal(objective({region,home:d.id,width:range,height:range},B).width,range)
 }
 const d={...B[3177],tech:[{name:'extension',pct:15,effects:[]}]}
 const mock={...B,3177:d}
 assert.equal(testLot(mock,'Roman',3087,['extension']).width,52)
 assert.equal(testLot(mock,'Roman',3087).width,45)
 assert.equal(testLot(B,'Celtic',6414,[unlock]).width,45)
 assert.throws(()=>testLot(B,'Celtic',6414,[],'other'))
})
