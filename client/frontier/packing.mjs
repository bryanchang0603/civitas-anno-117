import {choicesFor} from '../search/assignment.mjs'
import {isHome,mixed} from '../search/tiers.mjs'
// Optimize 3x3 residences on an incumbent road network. All sites are fixed.
// Within each row choose non-overlapping 3-wide intervals, then combine rows
// at least 3 apart. Repeat transposed. Each strip problem is exact. The full
// 2D problem can have staggered homes, so add those in a final gap pass.
import {residenceBase} from '../search/city.mjs'
import {household} from '../search/evaluation.mjs'
import {withinLimits} from '../search/constraints.mjs'

function intervals(values){
 const best=new Float64Array(values.length+3),chosen=[]
 for(let i=0;i<values.length;i++)best[i+3]=Math.max(best[i+2],best[i]+values[i])
 for(let i=values.length-1;i>=0;i--){
  if(best[i+3]===best[i+2])continue
  chosen.push(i);i-=2
 }
 return {value:best.at(-1),chosen}
}

export function strips(candidates,w,h,swap){
 const width=swap?h:w,height=swap?w:h
 const bands=Array.from({length:height-2},()=>Array(width-2))
 for(const row of candidates){
  const {x,y}=row.home
  bands[swap?x:y][swap?y:x]=row
 }
 const rows=bands.map(band=>intervals(Array.from(band,r=>r?.value??0)))
 const {chosen}=intervals(rows.map(r=>r.value))
 return chosen.flatMap(y=>rows[y].chosen.map(x=>bands[y][x]))
}

export function makePacking(q,screen){
 const {width:w,height:h}=q,base=residenceBase(q)
 const tried=new WeakMap()
 return function repack(parent,metric){
  const {layout}=parent
  // Each metric has only one deterministic repack per immutable incumbent.
  const bit=metric==='Money'?1:2
  if(tried.get(parent)&bit)return
  tried.set(parent,(tried.get(parent)||0)|bit)
  const net=screen.network(layout)
  if(!net)return
  const sites=layout.items.filter(o=>!isHome(o))
  const occupied=new Uint8Array(w*h)
  const mark=(grid,o)=>{
   for(let y=o.y;y<o.y+o.h;y++)grid.fill(1,y*w+o.x,y*w+o.x+o.w)
  }
  for(const o of sites)mark(occupied,o)
  for(const o of layout.gates??[])mark(occupied,o)
  for(const keys of [layout.channels,layout.roads])for(const key in keys){
   const [x,y]=key.split(',').map(Number)
   occupied[y*w+x]=1
  }
  function free(cells,{x,y}){
   for(let i=y*w+x;i<(y+3)*w+x;i+=w)if(cells[i]||cells[i+1]||cells[i+2])return false
   return true
  }
  const slots=[]
  for(let y=0;y<=h-3;y++)for(let x=0;x<=w-3;x++){
   const home={x,y,id:q.home,w:3,h:3}
   if(free(occupied,home)&&net.entrances(home).length)slots.push(home)
  }
  // These hypothetical slots may overlap each other. Homes do not emit any
  // effects. Check each slot independently and only submit a disjoint subset.
  const probe={...layout,items:sites.concat(slots)}
  if(!withinLimits(probe,q))return
  const analysis=screen.analyze(probe)
  if(!analysis)return
  const rows=[]
  const assess=mixed(q)?choicesFor({...q,populationFirst:metric==='Population'}):null
  for(const home of slots){
   const row=assess?assess(home,analysis.reached.get(home))[0]:household(home,analysis,q,base)
   if(row?.safe&&row.people>0)rows.push({home:row.home,covered:row.covered,value:row.attrs[metric]})
  }
  const covered=rows.filter(r=>r.covered).sort((a,b)=>b.value-a.value)
  const extra=rows.filter(r=>!r.covered).sort((a,b)=>b.value-a.value)
  function fill(order){
   const cells=occupied.slice(),items=sites.slice()
   let value=0
   for(const group of [order,covered,extra])for(const r of group)if(free(cells,r.home)){
    mark(cells,r.home);items.push(r.home)
    if(r.covered)value+=r.value
   }
   return {value,items}
  }
  const a=fill(strips(covered,w,h,false)),b=fill(strips(covered,w,h,true))
  return {...layout,items:(a.value>=b.value?a:b).items}
 }
}
