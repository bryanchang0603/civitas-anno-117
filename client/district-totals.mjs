// Summary for mixed-class, hand-built and optimized layouts. Reuse the
// editor’s reach calculation. None of the per-class views reroute streets.
import {district} from './infrastructure.mjs'
import {residenceBase,roundCity} from './search/city.mjs'
import {empty,add} from './search/effects.mjs'
import {applyHomeEffects} from './search/evaluation.mjs'
import {profiles} from './profiles.mjs'
import {staffing} from './staffing.mjs'

const attributes=()=>({...empty(),Prestige:0})
const column=()=>({...attributes(),Homes:0,Blocked:0,Labor:0,Jobs:0,Balance:0})
const round=n=>Math.round(n*100)/100

export function districtTotals(plan,B,analysis=district(plan,B)){
 const {region}=plan
 const city=plan.objective?.region===region?plan.objective:{region,cityLevel:0}
 const potential=plan.operational===false
 const classes=Object.values(B).filter(d=>d.resident&&d.regions.includes(region))
 const byClass=new Map(classes.map(d=>[d.id,column()]))
 const bases=new Map(classes.map(d=>[d.id,residenceBase({...city,home:d.id})]))
 for(const home of analysis.houses){
  const row=byClass.get(home.id)
  if(!row)continue
  if(analysis.state.blocked.has(home)){
   row.Blocked++
   if(!potential)continue
  }
  const attrs=add(attributes(),bases.get(home.id))
  applyHomeEffects(home,analysis,attrs,null,potential)
  attrs.Population=Math.max(0,attrs.Population)
  add(row,attrs)
  row.Homes++
 }
 // Staffing is a planning requirement. Include jobs even on a site that
 // still needs a road or drainage. Classes never substitute for each other.
 for(const {id} of plan.items){
  const cost=staffing[id]
  if(cost&&byClass.has(cost[0]))byClass.get(cost[0]).Jobs+=cost[1]
 }
 const totals=column()
 for(const [id,row] of byClass){
  roundCity(row)
  row.Labor=round(row.Population*profiles[id].labor)
  row.Balance=round(row.Labor-row.Jobs)
  add(totals,row)
 }
 totals.Labor=round(totals.Labor)
 totals.Balance=round(totals.Balance)
 roundCity(totals)
 return {byClass,totals,potential,cityLevel:city.cityLevel??0}
}
