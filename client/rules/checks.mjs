import {routes,edge} from '../engine.mjs'
import {wells,depots,cisterns,waterUse,haulRange,needsStorage,requirement,stageChecks,isShrine,location,intakes} from './catalog.mjs'
import {waterNetworks} from './water.mjs'

export function logistics(plan,B,state){
 const missing=[]
 const storage=plan.items.filter(o=>depots.has(o.id)&&!state.blocked.has(o))
 const factories=plan.items.filter(o=>needsStorage(B[o.id]))
 // One multi-source search also reports the true distance of out-of-range factories.
 const distances=factories.length&&storage.length?
  routes(null,state.roads,Infinity,plan.roadCost,storage.flatMap(edge)):new Map()
 const haul=new Map()
 for(const o of factories){
  const limit=haulRange(o.id),distance=Math.min(...edge(o).map(t=>distances.get(t)??Infinity))/3
  haul.set(o,{distance:Number.isFinite(distance)?distance:null,limit})
  if(distance>limit)missing.push(o)
 }
 return {haul,missing,storage,distances}
}

export function checkServices(plan,B,state){
 const {items,region}=plan,q=plan.objective||plan
 const issues=new Map(),reviews=new Map(),stages=new Map(),next=new Map()
 const reject=(o,key)=>{issues.set(o,key);state.blocked.add(o)}
 const {missing,haul,storage,distances}=logistics(plan,B,state)
 for(const o of missing)reject(o,'Warehouse')
 const hasWater=items.some(o=>intakes.has(o.id)||o.id===cisterns[region]||o.id===182854||waterUse[o.id])
 const water=hasWater?waterNetworks(plan,state,B):{failed:new Map(),networks:[],paths:[],tiles:new Set()}
 for(const [o,reason] of water.failed)reject(o,reason)
 const counts=new Set()
 let shrines=0
 for(const o of items){
  if([3621,152714,31032,31050,149838].includes(o.id)){
   if(counts.has(o.id))reject(o,'Island limit')
   counts.add(o.id)
  }
  if(isShrine(B[o.id])&&++shrines>(q.shrineLimit??Infinity))reject(o,'Shrine permits')
  const site=location(o.id)
  if(site)reviews.set(o,site)
  if(intakes.has(o.id))reviews.set(o,o.id===wells.Egyptian||o.id===153010?'River slot':'Mountain slot')
 }
 // Road simplification must preserve operational routes even when a factory
 // only emits radial effects. Use the same entrance sets and weighted fields
 // as the validator. All limits here are in integer thirds of a dirt tile.
 const links=[]
 if(haul.size)links.push({storage:true,starts:storage.flatMap(o=>state.adjacent.get(o)),streets:distances,
  targets:Array.from(haul,([o,t])=>({ends:state.adjacent.get(o),limit:3*t.limit}))})
 for(const [outlet,link] of water.supply??[]){
  links.push({starts:state.adjacent.get(outlet),streets:link.streets,
   targets:link.targets.map(({o,limit})=>({ends:state.adjacent.get(o),limit}))})
 }
 const rules={issues,reviews,stages,next,haul,water,links,shrines,missing:missing.length,failedUpgrades:0}
 state.rules=rules
 Object.assign(state.checks,{storage:!missing.length,water:!water.failed.size,
  limits:![...issues.values()].some(k=>k==='Island limit'||k==='Shrine permits'),upgrades:true})
 if(issues.size)state.checks.passed=false
 return rules
}

export function checkPromotions(a,state,operational){
 const rules=state.rules
 const waiting=new Set()
 for(const o of a.houses){
  const products=new Set()
  for(const {s,applied} of a.incoming.get(o)){
   if(state.blocked.has(s.o))continue
   for(const f of applied)if(f.product)products.add(f.product)
  }
  const needed=stageChecks(o.id,products)
  rules.stages.set(o,needed);rules.next.set(o,requirement(o.id,products))
  if(needed.some(t=>!t.met)){
   state.blocked.add(o);waiting.add(o)
   rules.issues.set(o,'Residence upgrade')
   if(operational)for(const {s} of a.incoming.get(o)){
    s.hits.delete(o);a.types.get(s.d.id).hits.delete(o)
   }
   if(operational)a.incoming.set(o,[])
  }
 }
 rules.failedUpgrades=waiting.size
 if(waiting.size)state.checks.upgrades=state.checks.passed=false
}
export function ruleReport(plan,state){
 const data=state.rules
 if(!data)return
 const index=new Map(plan.items.map((o,i)=>[o,i]))
 const origin=o=>o.boundary?{edge:[o.x,o.y]}:{source:index.get(o)}
 return {missingWarehouse:data.missing,failedUpgrades:data.failedUpgrades,shrines:data.shrines,
  issues:[...data.issues].map(([o,reason])=>({item:index.get(o),reason,...data.haul.get(o),
   ...(data.stages.has(o)?{steps:data.stages.get(o).filter(t=>!t.met)}:{})})),
  verifyOnIsland:[...data.reviews].map(([o,reason])=>({item:index.get(o),reason})),
  networks:data.water.networks.map(n=>({...origin(n.o),used:n.used,capacity:n.capacity,tiles:n.tiles.size})),
  routes:data.water.paths.map(p=>({...origin(p.source),outlet:index.get(p.outlet),path:p.route}))}
}
