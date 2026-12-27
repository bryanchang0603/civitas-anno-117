// Shared by the editor, MCP, the baseline search and refinement.
import {cityStatus,residenceBase,roundCity} from './city.mjs'
import {profiles} from '../profiles.mjs'
import {xy} from '../engine.mjs'
import {district} from '../infrastructure.mjs'
import {objective,guards} from './objective.mjs'
import {activeGuards,householdChecks,withinTolerance,lotChecks,retain} from './constraints.mjs'

import {empty,add,gain} from './effects.mjs'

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
function summarize(rows,q){
 const totals=empty(),minimum={},violations={}
 let people=0,covered=0,coveredHomes=0,unsafe=0
 for(const k of guards){minimum[k]=null;violations[k]=0}
 for(const row of rows){
  add(totals,row.attrs)
  people+=row.people
  if(row.covered){covered+=row.people;coveredHomes++}
  if(!row.safe)unsafe++
  for(const k of guards){
   minimum[k]=Math.min(minimum[k]??Infinity,row.attrs[k])
   if(row.attrs[k]<=0)violations[k]++
  }
 }
 if(q.cityLevel)roundCity(totals)
 totals.Labor=Math.round(people*profiles[q.home].labor*100)/100
 const failedGuards=activeGuards(q).filter(k=>q.safetyScope==='home'?violations[k]>0:totals[k]<=0)
 // Keep the historical count of affected homes for diagnostics. A low local
 // score alone never invalidates a district with positive balances.
 if(q.safetyScope!=='home'&&failedGuards.length)unsafe=rows.filter(r=>!r.safe||failedGuards.some(k=>r.attrs[k]<=0)).length
 const missed=people-covered
 return {...(q.cityLevel?{city:cityStatus(q)}:{}),homes:rows.length,coveredHomes,people,covered,missed,missedPercent:people?100*missed/people:100,
  minimum,violations,unsafe,failedGuards,totals,passes:!unsafe&&!failedGuards.length&&withinTolerance(covered,people,q)}
}
export function score(plan,B,raw,analysis=district(plan,B)){
 const q=objective(raw,B)
 const base=residenceBase(q)
 const rows=analysis.houses.filter(h=>h.id===q.home).map(h=>household(h,analysis,q,base))
 const stats=summarize(rows,q)
 const {missing,fits,checks}=lotChecks(plan,q,analysis,rows.length)
 return {...stats,missing,fits,checks,passes:stats.passes&&fits&&!missing.length&&checks.passed}
}

export function evaluateTrial(plan,B,q,a=district(plan,B)){
 if(!a.houses.length)return null
 if(q.buildRules&&a.state.rules?.failedUpgrades){
  // Failed upgrades never consume the coverage allowance. Leave the plot
  // empty, then check service paths again on the actual retained layout.
  const items=plan.items.filter(o=>o.id!==q.home||!a.state.rules.stages.get(o)?.some(t=>!t.met))
  if(items.length>=plan.items.length)return null
  return evaluateTrial({...plan,items},B,q)
 }
 if(!a.state.checks.passed)return null
 const base=residenceBase(q)
 const rows=a.houses.map(home=>household(home,a,q,base))
 const {kept,reason}=retain(rows,q)
 if(!kept)return {reason}
 const stats=summarize(kept,q)
 const homes=new Set(kept.map(row=>row.home))
 const layout={...plan,items:plan.items.filter(o=>o.id!==q.home||homes.has(o))}
 if(q.buildRules){
  const actual=district(layout,B),verified=score(layout,B,q,actual)
  if(!verified.passes||actual.net.count!==1)return null
  return {stats:verified,layout,sources:actual.sources.length,coveredKeys:actual.houses.filter(h=>household(h,actual,q,base).covered).map(h=>xy(h.x,h.y))}
 }
 return {stats,layout,sources:a.sources.length,coveredKeys:kept.filter(row=>row.covered).map(r=>xy(r.home.x,r.home.y))}
}
