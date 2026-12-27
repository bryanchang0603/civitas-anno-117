import {layers} from '../engine.mjs'
import {guards} from './objective.mjs'
import {residenceBase} from './city.mjs'

// A necessary condition at ONE home, independent of lot geometry. Give the
// home every helpful effect layer for free. Two effects on that same layer
// reach it together, so their bonuses and penalties must be added together.
// Repeated IDs are treated more generously: grant their best contribution
// once and discard any associated penalty before considering the other layers.
export function guardBound(q,pool,tech=[],coverage='radius'){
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
  // Strictly positive guards with integral additions need the next integer
  // above each deficit. Fractional city penalties are already in the base.
  const needed=attrs.reduce((n,k)=>n+Math.floor(-(base[k]||0))+1,0)
  if(available<needed)return {attributes:attrs,needed,available}
 }
 return null
}
