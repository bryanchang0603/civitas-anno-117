import {layers,routes,distance} from '../engine.mjs'
import {residenceBase} from '../search/city.mjs'
import {profiles} from '../profiles.mjs'
import {guards} from '../search/objective.mjs'
import {empty,add} from '../search/effects.mjs'

// One pass over actual incoming effects. Removing a site only loses effects for
// which no other copy reaches that home. Keep roads and home positions fixed
// here. Every rebuilt proposal is subsequently rescored with its new geometry.
export function margins(analysis,q){
 const bases=new Map()
 const byHome=new Map(),balances=empty(),losses=new Map()
 const bySite=new Map(analysis.sources.map(s=>[s.o,{people:0,income:0,unsafe:0,homes:0}]))
 const parts={goods:empty(),services:empty(),production:empty()}
 for(const home of analysis.houses){
  if(!bases.has(home.id))bases.set(home.id,residenceBase({...q,home:home.id}))
  const providers=new Map(),total=add(empty(),bases.get(home.id))
  add(parts.goods,profiles[home.id].goods)
  for(const {s,applied} of analysis.incoming.get(home)){
   if(analysis.state.blocked.has(s.o))continue
   for(const f of applied){
    const previous=providers.get(f.id)
    if(previous){
     if(previous.site!==s.o)previous.shared=true
     continue
    }
    providers.set(f.id,{site:s.o,attrs:f.attrs})
    add(total,f.attrs)
    add(s.d.group==='Services'?parts.services:parts.production,f.attrs)
   }
  }
  add(balances,total)
  byHome.set(home,{total,seen:new Set(providers.keys()),edges:analysis.adjacent.get(home)})
  const lost=new Map()
  for(const {site,attrs,shared} of providers.values())if(!shared){
   if(!lost.has(site))lost.set(site,empty())
   add(lost.get(site),attrs)
  }
  for(const [site,attrs] of lost){
   const m=bySite.get(site)
   m.homes++
   m.income+=attrs.Money
   m.people+=Math.max(0,total.Population)-Math.max(0,total.Population-attrs.Population)
   if(q.safetyScope==='home'){
    if(guards.some(k=>!q.allowNegative.includes(k)&&total[k]-attrs[k]<=1e-8))m.unsafe++
   }else{
    if(!losses.has(site))losses.set(site,empty())
    add(losses.get(site),attrs)
   }
  }
 }
 for(const [site,loss] of losses){
  bySite.get(site).unsafe=Number(guards.some(k=>!q.allowNegative.includes(k)&&balances[k]-loss[k]<=1e-8))
 }
 return {parts,bySite,byHome}
}

// Delta on the connected incumbent street graph. Connected production radii
// agree with ordinary radii here because every entrance shares this component.
// Track the changed balances after displaced homes and incoming effects.
// The final trial also checks coverage tolerance and newly packed residences.
export function insertionGain({layout,byHome},site,d,metric,net){
 const {objective:q,tech,coverage,roadCost,roads}=layout
 const effects=net?net.source(site):layers(d,tech,coverage).map(layer=>{
  const paths=layer.road?routes(site,roads,layer.r,roadCost):null
  return {fx:layer.fx,
   reaches:(h,edges)=>paths?edges.some(k=>paths.has(k)):distance(site,h)<=layer.r+1e-6}
 })
 const amount=(attrs,h)=>metric==='Labor'?attrs.Population*profiles[h.id].labor:attrs[metric]
 let change=0
 const balances=q.safetyScope==='home'?null:empty()
 for(const [h,{total,seen,edges}] of byHome){
  if(h.x<site.x+site.w&&site.x<h.x+h.w&&h.y<site.y+site.h&&site.y<h.y+h.h){
   change-=amount(total,h);continue
  }
  if(balances)add(balances,total)
  let delta,applied
  const adj=net?net.entrances(h):edges
  for(const {fx,reaches} of effects){
   if(!reaches(h,adj))continue
   for(const f of fx){
    if(!f.targets.includes(h.id)||seen.has(f.id)||applied?.has(f.id))continue
    ;(applied??=new Set()).add(f.id)
    add(delta??=empty(),f.attrs)
   }
  }
  if(delta&&balances)add(balances,delta)
  if(delta)change+=!balances&&guards.some(k=>!q.allowNegative.includes(k)&&total[k]+delta[k]<=1e-8)?-amount(total,h):amount(delta,h)
 }
 if(balances&&change>0&&guards.some(k=>!q.allowNegative.includes(k)&&balances[k]<=1e-8))return 0
 return change
}
