import {empty,add,gain} from './effects.mjs'
import {roundCity} from './city.mjs'
import {householdChecks} from './constraints.mjs'

// The live editor and optimizer use the same effect identity and reach rules.
// A preview can include inactive sources, but validation always skips them.
export function applyHomeEffects(home,analysis,attrs,coverage,includeBlocked=false){
 const seen=new Set()
 for(const {s,applied} of analysis.incoming.get(home)){
  if(!includeBlocked&&analysis.state.blocked.has(s.o))continue
  coverage?.ids.add(s.d.id)
  for(const f of applied){
   if(seen.has(f.id))continue
   seen.add(f.id)
   add(attrs,f.attrs)
   if(coverage)for(const k of coverage.priorities)if(gain(f.attrs,k)>0)coverage.boosts.add(k)
  }
 }
 return attrs
}

export function household(home,analysis,q,base){
 const ids=new Set(),boosts=new Set()
 const attrs=applyHomeEffects(home,analysis,add(empty(),base),{ids,boosts,priorities:q.priorities})
 if(q.cityLevel)roundCity(attrs)
 return {home,attrs,people:Math.max(0,attrs.Population),
  ...householdChecks(q,attrs,ids,boosts,analysis.state.blocked.has(home))}
}
