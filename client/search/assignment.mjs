import {household} from './households.mjs'
// Streets, service distances and terrain are independent of which 3x3 home
// occupies a plot. Reuse one reach calculation for all classes. Cache only
// within one proposal, keyed by the exact ordered list of effect layers.
import {tiers} from './tiers.mjs'
import {profiles} from '../profiles.mjs'
import {stageChecks} from '../rules/catalog.mjs'
import {residenceBase} from './city.mjs'
import {rank,better} from './objective.mjs'
import {activeGuards,units} from './constraints.mjs'

export function choicesFor(q){
 const bases=tiers(q).map(id=>[id,residenceBase({...q,home:id})])
 const indices=new Map(),cache=new Map()
 const analysis={incoming:new Map(),state:{blocked:new Set()}}
 function assess(reached){
  const rows=[]
  for(const [id,base] of bases){
   const home={id},products=new Set(),incoming=[]
   for(const {s,layer} of reached){
    const applied=layer.fx.filter(f=>f.targets.includes(id))
    if(!applied.length)continue
    incoming.push({s,applied})
    if(q.buildRules)for(const f of applied)if(f.product)products.add(f.product)
   }
   if(q.buildRules&&stageChecks(id,products).some(t=>!t.met))continue
   analysis.incoming.set(home,incoming)
   const r=household(home,analysis,q,base)
   analysis.incoming.delete(home)
   if(!r.safe||!r.people||(!q.tolerance&&!r.covered))continue
   const totals={...r.attrs,Labor:r.people*profiles[id].labor}
   r.vec=rank({totals,people:r.people,covered:r.covered?r.people:0,homes:1},q,0)
   rows.push(r)
  }
  return rows.sort((a,b)=>better(b.vec,a.vec)?1:better(a.vec,b.vec)?-1:0)
 }
 return (plot,reached=[])=>{
  let key=''
  for(const {layer} of reached){
   if(!indices.has(layer))indices.set(layer,indices.size)
   key+=indices.get(layer)+','
  }
  if(!cache.has(key))cache.set(key,assess(reached))
  return cache.get(key).map(r=>({...r,home:plot.id===r.home.id?plot:{...plot,id:r.home.id}}))
 }
}

// Before sacrificing a whole plot to an aggregate deficit, try a different
// class there. Each pass can change a plot once. Only accept net reductions
// in the sum of violated balances. The full evaluator checks the result.
export function assignPlots(groups,q){
 const keys=q.safetyScope==='home'?[]:activeGuards(q)
 const selected=groups.map(rows=>rows[0])
 if(!selected.length)return selected
 const sum=keys.map(k=>selected.reduce((n,r)=>n+units(r.attrs[k]),0))
 if(sum.some(n=>n<=0)){
  const debt=n=>Math.max(0,1-n)
  const changes=[]
  for(const [i,rows] of groups.entries()){
   const top=rows[0]
   for(const r of rows.slice(1)){
    const diff=keys.map(k=>units(r.attrs[k])-units(top.attrs[k]))
    const relief=sum.reduce((a,n,j)=>a+debt(n)-debt(n+diff[j]),0)
    if(relief<=0)continue
    const loss=Math.max(0,top.vec[0]-r.vec[0])
    changes.push({i,r,diff,cost:loss/relief})
   }
  }
  changes.sort((a,b)=>a.cost-b.cost)
  for(const {i,r,diff} of changes){
   if(selected[i]!==groups[i][0])continue
   if(sum.reduce((a,n,j)=>a+debt(n)-debt(n+diff[j]),0)<=0)continue
   selected[i]=r
   for(let j=0;j<sum.length;j++)sum[j]+=diff[j]
   if(sum.every(n=>n>0))break
  }
 }
 // Prefer a covered alternative over dropping the entire plot. In the
 // remaining uncovered allowance a smaller household may fit where a
 // larger one cannot. Retain() enforces the final, population-weighted cap.
 if(!q.required.length&&!q.requireBoosts)return selected
 let slack=selected.reduce((a,r)=>a+r.people*(r.covered?q.tolerance:q.tolerance-100),0)
 if(slack>=0)return selected
 for(const [i,rows] of groups.entries()){
  const old=selected[i]
  if(old.covered)continue
  const replacement=rows.find(r=>r.covered)
  if(!replacement)continue
  selected[i]=replacement
  slack+=replacement.people*q.tolerance+old.people*(100-q.tolerance)
  if(slack>=0)return selected
 }
 let remaining=selected.reduce((a,r)=>a+(r.covered?r.people*q.tolerance:0),0)
 const order=selected.map((r,i)=>i).filter(i=>!selected[i].covered).sort((a,b)=>selected[b].people-selected[a].people)
 for(const i of order){
  const r=groups[i].find(t=>t.people*(100-q.tolerance)<=remaining+1e-8)
  if(!r)continue
  selected[i]=r
  remaining-=r.people*(100-q.tolerance)
 }
 return selected
}
