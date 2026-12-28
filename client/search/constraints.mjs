import {isHome} from './tiers.mjs'
// Physical access and coverage belong to each home. Attribute balances
// default to the lot, independently of the population coverage tolerance.
import {excluded} from './selection.mjs'
import {guards} from './objective.mjs'

export function householdChecks(q,attrs,ids,boosts,blocked){
 const failures=q.safetyScope==='home'?guards.filter(k=>!q.allowNegative.includes(k)&&attrs[k]<=0):[]
 const covered=q.required.length?q.required.every(id=>ids.has(id)):q.requireBoosts===false||q.priorities.every(k=>boosts.has(k))
 const safe=!failures.length&&!blocked
 return {failures,safe,covered:safe&&covered}
}

export const withinTolerance=(covered,total,q)=>total>0&&(total-covered)*100<=q.tolerance*total+1e-8
export const fits=(d,q)=>(d.w<=q.width&&d.h<=q.height)||(d.h<=q.width&&d.w<=q.height)
export function withinLimits(plan,q){
 const homes=plan.items.filter(isHome).length
 return (plan.items.length-homes)*(homes+Object.keys(plan.roads).length)<=2_000_000
}

// Coverage is independent of other residences. Retaining a subset requires no rerouting.
function coveredSet(rows,q){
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

// Each residence contributes its attributes once. Integer ten-thousandths
// keep strict positivity stable for fractional city modifiers.
export const units=n=>Math.round(n*10000)
export const activeGuards=q=>guards.filter(k=>!q.allowNegative.includes(k))
export function retain(rows,q){
 const result=coveredSet(rows,q)
 if(!result.kept||q.safetyScope==='home')return result
 const keys=activeGuards(q)
 if(!keys.length)return result
 const kept=result.kept
 const sums=keys.map(k=>kept.reduce((n,r)=>n+units(r.attrs[k]),0))
 if(sums.every(n=>n>0))return result

 // Try to balance the lot by dropping the smallest population that relieves
 // a deficit. Contributions to other binding totals count against removal.
 // The full scorer, never this heuristic, decides whether a result passes.
 const local=()=>coveredSet(rows.filter(r=>keys.every(k=>r.attrs[k]>0)),q)
 if(keys.some(k=>!rows.some(r=>r.attrs[k]>0)))return {reason:'No safe homes found'}
 let total=0,covered=0
 for(const r of kept){total+=r.people;if(r.covered)covered+=r.people}
 const values=kept.map(r=>keys.map(k=>units(r.attrs[k])))
 const removed=[],rowsByIndex=kept.slice()
 while(sums.some(n=>n<=0)){
  let best=-1,high=0
  for(let i=0;i<kept.length;i++){
   const r=kept[i]
   if(!r||r.covered&&covered<=r.people)continue
   let gain=0
   for(let j=0;j<sums.length;j++){
    const debt=Math.max(0,1-sums[j])
    gain+=debt-Math.max(0,1-sums[j]+values[i][j])
   }
   const priority=gain/r.people
   if(priority>high){high=priority;best=i}
  }
  if(best<0)return local()
  const row=kept[best]
  for(let j=0;j<sums.length;j++)sums[j]-=values[best][j]
  total-=row.people
  if(row.covered)covered-=row.people
  removed.push(best);kept[best]=null
 }
 // Some removals can now be reversed with the surplus from the others.
 for(const i of removed.reverse()){
  const r=rowsByIndex[i]
  if(sums.some((n,j)=>n+values[i][j]<=0))continue
  for(let j=0;j<sums.length;j++)sums[j]+=values[i][j]
  kept[i]=r;total+=r.people
  if(r.covered)covered+=r.people
 }
 if(!withinTolerance(covered,total,q))return local()
 return {kept:kept.filter(Boolean)}
}

export function lotChecks(plan,q,analysis,homeCount){
 const missing=q.required.filter(id=>!analysis.types.has(id))
 const outside=[...plan.items,...(plan.gates||[])].some(o=>o.x<0||o.y<0||o.x+o.w>q.width||o.y+o.h>q.height)||
  [...Object.keys(plan.roads),...Object.keys(plan.marsh||{})].some(k=>{const [x,y]=k.split(',').map(Number);return x<0||x>=q.width||y<0||y>=q.height})
 const forbidden=analysis.sources.some(s=>excluded(s.d,q,plan.tech))
 const fits=!forbidden&&!outside&&plan.region===q.region&&analysis.houses.length===homeCount
 return {missing,fits,checks:analysis.state.checks}
}
