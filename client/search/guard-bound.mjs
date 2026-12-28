import {mixed} from './tiers.mjs'
import {layers} from '../engine.mjs'
import {guards} from './objective.mjs'
import {residenceBase} from './city.mjs'

// Optimistically upper-bound each home and thus the district average. Give the
// home every helpful effect layer for free. Two effects on that same layer
// reach it together, so their bonuses and penalties must be added together.
// Repeated IDs are treated more generously: grant their best contribution
// once and discard any associated penalty before considering the other layers.
export function guardBound(q,pool,tech=[],coverage='radius'){
 // A mixed lot can offset deficits between classes. A bound computed
 // for one class alone cannot reject the whole lot.
 if(mixed(q))return null
 const base=residenceBase(q)
 const keys=guards.filter(k=>!q.allowNegative?.includes(k))
 if(!keys.length)return null
 const groups=pool.flatMap(({d})=>layers(d,tech,coverage).map(layer=>
  layer.fx.filter(f=>f.targets.includes(q.home))))
 const count=new Map()
 for(const group of groups)for(const f of group)count.set(f.id,(count.get(f.id)||0)+1)
 for(const mask of [1,2,4,3,5,6,7]){
  if(mask>=2**keys.length)continue
  const attrs=keys.filter((k,i)=>mask&(1<<i))
  const shared=new Map()
  let available=0,integral=true
  for(const group of groups){
   let net=0
   for(const f of group){
    let delta=0
    for(const k of attrs){
     const v=f.attrs[k]||0
     if(!Number.isInteger(v))integral=false
     delta+=v
    }
    if(count.get(f.id)===1)net+=delta
    else shared.set(f.id,Math.max(shared.get(f.id)||0,delta))
   }
   available+=Math.max(0,net)
  }
  for(const n of shared.values())available+=n
  if(!integral)continue
  // Each district sum must be positive. The average of integral bonuses
  // can be fractional, so round once after combining the deficits. Rounding
  // each separately would reject households that offset one another.
  const needed=q.safetyScope==='home'?attrs.reduce((n,k)=>n+Math.floor(-(base[k]||0))+1,0):
   Math.floor(-attrs.reduce((n,k)=>n+(base[k]||0),0)+1e-8)+1
  if(available<needed)return {attributes:attrs,needed,available}
 }
 return null
}
