// Exchange a facility and its catchment as one move. Estimates order the
// proposals only. The solver rebuilds logistics and scores the entire district.
import {edge,layers} from '../engine.mjs'
import {staffing} from '../staffing.mjs'
import {depots,intakes,location,needsStorage,haulRange,cisterns} from '../rules/catalog.mjs'
import {isHome} from '../search/tiers.mjs'
import {mayAdd} from '../search/selection.mjs'
import {insertionGain,margins} from '../frontier/margins.mjs'
import {reclaim} from '../search/road-space.mjs'

const value=(attrs,k)=>attrs[k==='Labor'?'Population':k]||0
const jobs=id=>staffing[id]?.[1]||0
const size=d=>d.w*d.h
const orientations=d=>d.w===d.h?[[d.w,d.h]]:[[d.w,d.h],[d.h,d.w]]

// Sample a bounded set of legal frontages. Favor placements already served
// by a warehouse. equip() can still add a depot if necessary.
function slots(ctx,d,expired,rng){
 const {grid:g,plan,analysis:a,q}=ctx
 const hauling=q.buildRules&&needsStorage(d)
 const depot=hauling&&a.state.rules?.links.find(t=>t.storage)?.streets
 const candidates=[]
 for(const [w,h] of orientations(d)){
  for(let y=0;y+h<=g.h;y++){
   if(y%8===0&&expired())return []
   next:for(let x=0;x+w<=g.w;x++){
    const remove=new Set()
    for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
     const v=g.grid[j*g.w+i]
     if(v<0)continue next
     if(v){
      const o=plan.items[v-1]
      if(!isHome(o))continue next
      remove.add(o)
     }
    }
    const site={x,y,w,h,id:d.id}
    const door=edge(site).filter(k=>a.state.roads[k])
    if(!door.length)continue
    const supplied=!depot||door.some(k=>depot.get(k)<=3*haulRange(d.id))
    candidates.push({site,remove,supplied,shuffle:rng()})
   }
  }
 }
 if(!candidates.length)return []
 // Among inexpensive sites sample different neighborhoods, including sites
 // with a higher up-front housing cost. A larger catchment can repay that cost.
 const street=layers(d,plan.tech,plan.coverage).some(l=>l.road)
 const cap=street?12:96
 if(candidates.length<=cap)return candidates
 candidates.sort((a,b)=>b.supplied-a.supplied||a.remove.size-b.remove.size||a.shuffle-b.shuffle)
 const cheap=candidates.splice(0,cap/2)
 return cheap.concat(candidates.sort((a,b)=>a.shuffle-b.shuffle).slice(0,cap/2))
}

export function facilityRepair(ctx,visit,expired,rng){
 const {plan,q,B,pool,analysis}=ctx
 const {bySite,byHome}=margins(analysis,q)
 const parent={layout:plan,byHome}
 const priority=[...new Set(q.populationFirst?['Population',...q.priorities]:[...q.priorities,'Population'])]
 const cycle=Math.floor(visit/5),mode=visit%5
 const metric=mode===2||mode===3?priority[1+cycle%Math.max(1,priority.length-1)]||priority[0]:priority[0]
 const canAdd=mayAdd(q)
 const candidates=pool.filter(({d})=>(canAdd||q.required.includes(d.id))&&!depots.has(d.id)&&
  !intakes.has(d.id)&&d.id!==cisterns[q.region]&&d.id!==182854)
 const existing=analysis.sources.map(s=>s.o)
 const count=new Map()
 for(const o of existing)count.set(o.id,(count.get(o.id)||0)+1)
 const movable=existing.filter(o=>!location(o.id)&&!depots.has(o.id)&&!intakes.has(o.id)&&
  o.id!==cisterns[q.region]&&o.id!==182854)
 const loss=o=>{
  const m=bySite.get(o)
  return (metric==='Money'?m.income:metric==='Population'||metric==='Labor'?m.people:m.homes)/size(o)
 }
 const weak=movable.filter(o=>!q.required.includes(o.id)||count.get(o.id)>1)
  .sort((a,b)=>bySite.get(a).unsafe-bySite.get(b).unsafe||loss(a)-loss(b))
 const rank=(list,k)=>list.filter(b=>value(b.attrs,k)>0).sort((a,b)=>
  value(b.attrs,k)/size(b.d)-value(a.attrs,k)/size(a.d)||a.d.id-b.d.id)
 const gain=(o,d,k)=>insertionGain(parent,o,d,k)-(k==='Labor'?jobs(d.id):0)
 function backfill(old,k,skip){
  if(!old)return
  const fits=rank(candidates.filter(({d})=>d.id!==skip&&d.id!==old.id&&
   orientations(d).some(([w,h])=>w<=old.w&&h<=old.h)),k)
  let best,high=0
  // Check both orientations against the street edge of the released site.
  for(const {d} of fits.slice(0,8)){
   if(expired())break
   for(const [w,h] of orientations(d)){
    if(w>old.w||h>old.h)continue
    for(const x of new Set([old.x,old.x+old.w-w]))for(const y of new Set([old.y,old.y+old.h-h])){
     const site={id:d.id,x,y,w,h}
     if(!edge(site).some(t=>plan.roads[t]))continue
     const score=gain(site,d,k)
     if(score>high){best=site;high=score}
    }
   }
  }
  return best
 }
 if(mode===4&&weak.length){
  const old=weak[cycle%weak.length]
  const replacement=cycle%2&&backfill(old,metric)
  const kept=plan.items.filter(o=>o!==old)
  if(replacement)return {...plan,items:kept.concat(replacement)}
  const bare={...plan,items:kept}
  return reclaim(bare,B,{passes:0})?.layout??bare
 }
 const group=mode%2?'Services':'Production'
 let choices=rank(candidates.filter(b=>b.d.group===group),metric)
 if(!choices.length)choices=rank(candidates,metric)
 if(!choices.length)return
 const {d}=choices[cycle%choices.length]
 const old=movable.filter(o=>o.id===d.id).sort((a,b)=>loss(a)-loss(b))[0]
 let best,high=-Infinity
 for(const slot of slots(ctx,d,expired,rng)){
  if(expired())return
  const score=gain(slot.site,d,metric)
  if(score>high){high=score;best=slot}
 }
 if(!best)return
 const {remove,site}=best
 const add=[site]
 // Move a weak duplicate and spend its old plot on the next objective.
 // Alternate with pure insertions so useful copies can remain in place.
 if(old&&cycle%2===0){
  remove.add(old)
  const other=priority.find(k=>k!==metric)??metric
  const replacement=backfill(old,other,d.id)
  if(replacement)add.push(replacement)
 }
 return {...plan,items:plan.items.filter(o=>!remove.has(o)).concat(add)}
}
