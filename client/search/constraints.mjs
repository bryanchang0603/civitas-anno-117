// Eligibility is per household. Tolerance applies to people across the entire lot.
import {guards} from './objective.mjs'

export function householdChecks(q,attrs,ids,boosts,blocked){
 const failures=guards.filter(k=>!q.allowNegative.includes(k)&&attrs[k]<=0)
 const covered=q.required.length?q.required.every(id=>ids.has(id)):q.priorities.every(k=>boosts.has(k))
 const safe=!failures.length&&!blocked
 return {failures,safe,covered:safe&&covered}
}

export const withinTolerance=(covered,total,q)=>total>0&&(total-covered)*100<=q.tolerance*total+1e-8
export const fits=(d,q)=>(d.w<=q.width&&d.h<=q.height)||(d.h<=q.width&&d.w<=q.height)
export function withinLimits(plan,q){
 const homes=plan.items.filter(o=>o.id===q.home).length
 return (plan.items.length-homes)*(homes+Object.keys(plan.roads).length)<=2_000_000
}

// Coverage is independent of other residences. Retaining a subset requires no rerouting.
export function retain(rows,q){
 const safe=rows.filter(r=>r.safe&&r.people>0)
 if(!safe.length)return {reason:'No safe homes found'}
 const kept=safe.filter(r=>r.covered)
 const covered=kept.reduce((n,r)=>n+r.people,0)
 if(!covered)return {reason:'No shared coverage found'}
 let total=covered
 for(const row of safe.filter(r=>!r.covered).sort((a,b)=>b.people-a.people)){
  if(withinTolerance(covered,total+row.people,q)){kept.push(row);total+=row.people}
 }
 return {kept}
}

export function lotChecks(plan,q,analysis,homeCount){
 const missing=q.required.filter(id=>!analysis.types.has(id))
 const outside=[...plan.items,...(plan.gates||[])].some(o=>o.x<0||o.y<0||o.x+o.w>q.width||o.y+o.h>q.height)||
  [...Object.keys(plan.roads),...Object.keys(plan.marsh||{})].some(k=>{const [x,y]=k.split(',').map(Number);return x<0||x>=q.width||y<0||y>=q.height})
 const fits=!outside&&plan.region===q.region&&analysis.houses.length===homeCount
 return {missing,fits,checks:analysis.state.checks}
}
