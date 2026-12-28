// The upgrade graph partitions the provinces. A cap admits the selected
// class and all strictly earlier tiers, including regional branch choices.
// Keep a sibling at the same tier out, e.g. Alderman under a Noble cap.
import {parent,services} from '../rules/data.mjs'
import {steps,supports} from '../rules/catalog.mjs'

export const isHome=o=>Object.hasOwn(services,o.id)
const lower=new Map()
for(const id of Object.keys(services).map(Number)){
 const chain=steps(id)
 const others=Object.keys(parent).map(Number).filter(other=>{
  const path=steps(other)
  return path.length<chain.length&&path[0]===chain[0]&&!chain.includes(other)
 })
 lower.set(id,[id,...chain.reverse(),...others].sort((a,b)=>steps(b).length-steps(a).length))
}
export const mixed=q=>!q.exactTier&&!!parent[q.home]
export const tiers=q=>mixed(q)?lower.get(q.home):[q.home]

// Explore smaller service rosters as well as the full set of upgrade
// providers. Only construction uses the seed class. Scoring always receives
// the original cap, and can promote any plot that qualifies.
export function seedClass(q,index,pool){
 if(!q.buildRules||!mixed(q)||index%4)return q
 const choices=tiers(q)
 // Try the cheapest roster first where a full public core may not fit.
 // Multiples of four also avoid speculative bonuses in automatic mode.
 const requested=pool.filter(({d})=>q.required.includes(d.id)).map(({d})=>d)
 const area=supports(q,requested,pool).reduce((n,d)=>n+d.w*d.h,0)
 // If the upgrade core consumes half the lot, try light starts immediately.
 // Otherwise preserve the first 16 launches of each independent constructor.
 const offset=area*2>=q.width*q.height?0:16
 if(index<offset)return q
 const home=choices[choices.length-1-((index-offset)/4%(choices.length-1))]
 return {...q,home}
}
