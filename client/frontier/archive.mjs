// Two objectives, both maximized. Equal scores retain a single representative.
// Keep all observed efficient pairs in increasing population / decreasing income order.
export const dominates=(a,b)=>a.people>=b.people&&a.totals.Money>=b.totals.Money&&
 (a.people>b.people||a.totals.Money>b.totals.Money)

export function locate(points,minimum){
 return points.findIndex(p=>p.stats.people>=minimum)
}

export class Frontier {
 points=[]
 consider(candidate,prepare=x=>x){
  const {stats:s}=candidate
  if(!s?.passes)return false
  let equal
  for(const p of this.points){
   const old=p.stats
   if(dominates(old,s))return false
   if(old.people===s.people&&old.totals.Money===s.totals.Money){
    if(old.covered>s.covered||old.covered===s.covered&&p.sources<=candidate.sources)return false
    equal=p
   }
  }
  // Never discard a verified result before its replacement passes final checks.
  const point=prepare(candidate)
  if(!point)return false
  this.points=this.points.filter(p=>p!==equal&&!dominates(s,p.stats))
  this.points.push(point)
  this.points.sort((a,b)=>a.stats.people-b.stats.people)
  return equal?'tie':'new'
 }
}
