import {mixed,tiers,isHome} from './tiers.mjs'
import {choicesFor,assignPlots} from './assignment.mjs'
// Shared by the editor, MCP, the baseline search and refinement.
import {cityStatus,residenceBase,roundCity} from './city.mjs'
import {profiles} from '../profiles.mjs'
import {xy} from '../engine.mjs'
import {district} from '../infrastructure.mjs'
import {objective,guards} from './objective.mjs'
import {activeGuards,withinTolerance,lotChecks,retain} from './constraints.mjs'

import {household} from './households.mjs'
export {household,applyHomeEffects} from './households.mjs'
import {empty,add} from './effects.mjs'

function summarize(rows,q){
 const totals=empty(),minimum={},violations={},classes={}
 let people=0,covered=0,coveredHomes=0,unsafe=0
 for(const k of guards){minimum[k]=null;violations[k]=0}
 for(const row of rows){
  add(totals,row.attrs)
  const id=row.home.id
  const group=classes[id]??={homes:0,people:0,covered:0}
  group.homes++;group.people+=row.people
  if(row.covered)group.covered+=row.people
  people+=row.people
  if(row.covered){covered+=row.people;coveredHomes++}
  if(!row.safe)unsafe++
  for(const k of guards){
   minimum[k]=Math.min(minimum[k]??Infinity,row.attrs[k])
   if(row.attrs[k]<=0)violations[k]++
  }
 }
 if(q.cityLevel)roundCity(totals)
 let labor=0
 for(const [id,group] of Object.entries(classes)){
  const amount=Math.round(group.people*profiles[id].labor*100)
  group.labor=amount/100
  labor+=amount
 }
 totals.Labor=labor/100
 const failedGuards=activeGuards(q).filter(k=>q.safetyScope==='home'?violations[k]>0:totals[k]<=0)
 // Keep the historical count of affected homes for diagnostics. A low local
 // score alone never invalidates a district with positive balances.
 if(q.safetyScope!=='home'&&failedGuards.length)unsafe=rows.filter(r=>!r.safe||failedGuards.some(k=>r.attrs[k]<=0)).length
 const missed=people-covered
 return {...(q.cityLevel?{city:cityStatus(q)}:{}),homes:rows.length,coveredHomes,people,covered,missed,missedPercent:people?100*missed/people:100,
  classes,minimum,violations,unsafe,failedGuards,totals,passes:!unsafe&&!failedGuards.length&&withinTolerance(covered,people,q)}
}
export function homeRows(a,q){
 const bases=new Map()
 return a.houses.map(h=>{
  if(!bases.has(h.id))bases.set(h.id,residenceBase({...q,home:h.id}))
  return household(h,a,q,bases.get(h.id))
 })
}
export function score(plan,B,raw,analysis=district(plan,B)){
 const q=objective(raw,B)
 const allowed=tiers(q)
 const rows=homeRows(analysis,q).filter(r=>allowed.includes(r.home.id))
 const stats=summarize(rows,q)
 const {missing,fits,checks}=lotChecks(plan,q,analysis,rows.length)
 return {...stats,missing,fits,checks,passes:stats.passes&&fits&&!missing.length&&checks.passed}
}

export function evaluateTrial(plan,B,q,a,keepAnalysis=false){
 const mix=mixed(q)
 if(!a||mix&&!a.reached||q.buildRules&&!a.state.rules)a=district(plan,B,undefined,mix)
 if(!a.houses.length)return null
 if(!mix&&q.buildRules&&a.state.rules?.failedUpgrades){
  // Failed upgrades never consume the coverage allowance. Leave the plot
  // empty, then check service paths again on the actual retained layout.
  const items=plan.items.filter(o=>o.id!==q.home||!a.state.rules.stages.get(o)?.some(t=>!t.met))
  if(items.length>=plan.items.length)return null
  return evaluateTrial({...plan,items},B,q,undefined,keepAnalysis)
 }
 if(!a.state.checks.passed&&!(mix&&a.state.rules?.failedUpgrades))return null
 let rows
 if(mix){
  const assess=choicesFor(q)
  const groups=a.houses.map(plot=>assess(plot,a.reached.get(plot))).filter(opts=>opts.length)
  rows=assignPlots(groups,q)
 }else rows=homeRows(a,q)
 const {kept,reason}=retain(rows,q)
 if(!kept)return {reason}
 const homes=new Map(kept.map(row=>[xy(row.home.x,row.home.y),row.home]))
 const items=[]
 for(const o of plan.items){
  const chosen=isHome(o)?homes.get(xy(o.x,o.y)):o
  if(chosen)items.push(chosen)
 }
 const layout={...plan,items}
 if(q.buildRules||mix){
  const unchanged=items.length===plan.items.length&&items.every((o,i)=>o===plan.items[i])
  // A compact frontage screen has no full network or operating checks.
  const actual=unchanged&&a.net?a:district(layout,B)
  const verified=score(layout,B,q,actual)
  if(!verified.passes||actual.net.count!==1)return null
  return {stats:verified,layout,sources:actual.sources.length,...(keepAnalysis?{analysis:actual}:{}),
   coveredKeys:kept.filter(r=>r.covered).map(r=>xy(r.home.x,r.home.y))}
 }
 return {stats:summarize(kept,q),layout,sources:a.sources.length,coveredKeys:kept.filter(row=>row.covered).map(r=>xy(r.home.x,r.home.y))}
}
