import {mixed} from '../search/tiers.mjs'
// Insert working infrastructure before accepting a layout. Never cut
// existing streets, terrain, gates or nonresidential sites to make room.
import {xy,edge,center} from '../engine.mjs'
import {inspectInfrastructure} from '../infrastructure.mjs'
import {logistics} from './checks.mjs'
import {waterNetworks} from './water.mjs'
import {storage,intakes,wells,cisterns,depots,needsStorage,waterUse,supports} from './catalog.mjs'

function insert(plan,B,id,target,state,permit=()=>true){
 const {width,height}=plan.objective,d=B[id]
 if(!d)return
 const [cx,cy]=target?center(target):[width/2,height/2]
 const grid=new Int32Array(width*height)
 const anchor=intakes.has(id)
 const block=(o,v)=>{
  for(let y=o.y;y<o.y+o.h;y++)for(let x=o.x;x<o.x+o.w;x++)grid[y*width+x]=v
 }
 plan.items.forEach((o,i)=>block(o,B[o.id].resident?i+1:-1))
 for(const o of plan.gates||[])block(o,-1)
 for(const map of [plan.channels,plan.roads])for(const k in map){
  const [x,y]=k.split(',').map(Number)
  grid[y*width+x]=-1
 }
 if(state.water?.wetCount)for(const k in plan.marsh)if(state.water.wet(k)){
  const [x,y]=k.split(',').map(Number)
  grid[y*width+x]=-1
 }
 const options=[]
 for(const [w,h] of d.w===d.h?[[d.w,d.h]]:[[d.w,d.h],[d.h,d.w]]){
  for(let y=0;y+h<=height;y++)slot:for(let x=0;x+w<=width;x++){
   const dist=Math.abs(x+w/2-cx)+Math.abs(y+h/2-cy)
   const remove=new Set()
   for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
    const v=grid[j*width+i]
    if(v<0)continue slot
    if(v>0)remove.add(plan.items[v-1])
   }
   const o={x,y,w,h,id}
   if(!anchor&&!edge(o).some(k=>state.roads[k]))continue
   options.push({o,remove,cost:dist+remove.size*(anchor?2:3)})
  }
 }
 options.sort((a,b)=>a.cost-b.cost)
 for(const {o,remove} of options.slice(0,12)){
  const result={...plan,items:plan.items.filter(t=>!remove.has(t)).concat(o)}
  if(permit(result))return result
 }
}

function feedWater(plan,B){
 let state=inspectInfrastructure(plan)
 const terminals=plan.items.filter(o=>o.id===cisterns[plan.region]||o.id===182854)
 if(!terminals.length)return plan
 let remaining=terminals.length
 while(remaining-->0){
  const water=waterNetworks(plan,state,B)
  if(!water.failed.size)return plan
  // Releasing a row of homes can create a corridor to an existing source.
  const homes=new Set(plan.items.filter(o=>B[o.id].resident))
  const alternative=waterNetworks(plan,state,B,homes)
  if(alternative.failed.size<water.failed.size){
   const items=plan.items.filter(o=>{
    if(!homes.has(o))return true
    for(let y=o.y;y<o.y+o.h;y++)for(let x=o.x;x<o.x+o.w;x++)if(alternative.tiles.has(xy(x,y)))return false
    return true
   })
   if(items.length<plan.items.length){
    plan={...plan,items}
    state=inspectInfrastructure(plan)
    if(!waterNetworks(plan,state,B).failed.size)return plan
   }
  }
  const [o]=waterNetworks(plan,state,B).failed.keys()
  if(!o||waterUse[o.id])return plan
  if(o.id!==182854&&plan.objective.edgeWater!==false){
   // A redundant unrouteable outlet must never keep a fictitious effect.
   // Only remove a copy if another working cistern of this type remains.
   if(!water.paths.some(p=>p.outlet.id===o.id)){
    // A sole cistern may be boxed in by sites. Try another frontage
    // before declaring the lot unrepairable.
    const bare={...plan,items:plan.items.filter(t=>t!==o)}
    const moved=insert(bare,B,o.id,o,state,next=>{
     const last=next.items.at(-1)
     return (last.x!==o.x||last.y!==o.y)&&!waterNetworks(next,state,B).failed.has(last)
    })
    if(!moved)break
    plan=moved
    state=inspectInfrastructure(plan)
    continue
   }
   plan={...plan,items:plan.items.filter(t=>t!==o)}
   state=inspectInfrastructure(plan)
   continue
  }
  const id=o.id===182854?153010:wells[plan.region]
  const candidate=insert(plan,B,id,o,state,next=>{
   const available=new Set(next.items.filter(t=>B[t.id].resident))
   return !waterNetworks(next,state,B,available).failed.has(o)
  })
  if(!candidate)break
  plan=candidate
  state=inspectInfrastructure(plan)
  const cut=waterNetworks(plan,state,B,new Set(plan.items.filter(t=>B[t.id].resident)))
  if(cut.tiles.size)plan={...plan,items:plan.items.filter(t=>{
   if(!B[t.id].resident)return true
   for(let y=t.y;y<t.y+t.h;y++)for(let x=t.x;x<t.x+t.w;x++)if(cut.tiles.has(xy(x,y)))return false
   return true
  })}
 }
 return plan
}
export function equip(layout,B,q,pool,full=false){
 if(!layout||!q.buildRules)return layout
 let plan={...layout,objective:q}
 if(plan.region!==q.region||plan.items.some(o=>o.x<0||o.y<0||o.x+o.w>q.width||o.y+o.h>q.height))return
 const state=inspectInfrastructure(plan)
 if(!state.checks.passed)return
 const selected=plan.items.filter(o=>!B[o.id].resident).map(o=>B[o.id])
 const required=supports(q,selected,pool,full||!mixed(q)).slice(selected.length)
 for(const d of required)if(!depots.has(d.id)){
  plan=insert(plan,B,d.id,null,state)
  if(!plan)return
 }
 if(selected.some(needsStorage)){
  let missing=logistics(plan,B,state).missing
  // Each inserted warehouse must serve at least one previously unserved site.
  while(missing.length){
   const target=missing[0],id=storage[q.region]
   const next=insert(plan,B,id,target,state,p=>!logistics(p,B,state).missing.includes(target))
   if(!next)return
   plan=next
   missing=logistics(plan,B,state).missing
  }
 }
 if(plan.items.some(o=>o.id===cisterns[plan.region]||o.id===182854))plan=feedWater(plan,B)
 return plan
}
