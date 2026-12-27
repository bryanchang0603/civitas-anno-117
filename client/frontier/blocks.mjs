// Fit services into the same bands as residences. Only the building footprints
// are fixed here. Free cells become potential roads, with excess streets
// removed after scoring. Short-reach sites get first choice of central plots.
import {layers,speed} from '../engine.mjs'
import {initMarsh} from '../drainage.mjs'
import {openNetwork} from '../research/network.mjs'
import {guards} from '../search/objective.mjs'
import {residenceBase} from '../search/city.mjs'
import {add,empty} from '../search/effects.mjs'
import {supportRoster} from './support.mjs'

export function makeBlocks(q,pool,base,land){
 const {width:w,height:h}=q,area=w*h
 const {road,tech,coverage,roadCost}=base
 const factor=roadCost==='uniform'?1:speed(road)
 const types=new Map(pool.map(({d,attrs})=>{
  const scopes=layers(d,tech,coverage).filter(l=>l.fx.some(f=>f.targets.includes(q.home)))
  const reach=Math.min(...scopes.map(l=>l.r*(l.road?factor:1)))
  return [d.id,{d,attrs,reach,ids:scopes.flatMap(l=>l.fx.filter(f=>f.targets.includes(q.home)).map(f=>f.id))}]
 }))
 const safe=guards.filter(k=>!q.allowNegative.includes(k))
 let core
 function roster(index){
  core??=supportRoster(q,pool,tech)||[]
  if(!core.length)return []
  const list=core.map(id=>types.get(id)),used=new Set()
  const total=add(empty(),residenceBase(q))
  function include(b){add(total,b.attrs);for(const id of b.ids)used.add(id)}
  list.forEach(include)
  // Add slack when losing just one effect would make the outer rows unsafe.
  // In manual mode only safety support may supplement the required types.
  const goal=[2,3,1,4][index%4]
  for(let n=0;n<8;n++){
   let extra,high=0
   for(const b of types.values()){
    if(b.ids.every(id=>used.has(id)))continue
    const benefit=safe.reduce((v,k)=>v+Math.min(Math.max(0,goal-total[k]),b.attrs[k]),0)
    const quality=benefit/(b.d.w*b.d.h)
    if(quality>high){extra=b;high=quality}
   }
   if(!extra)break
   list.push(extra);include(extra)
  }
  if(!q.required.length||q.allowOptional){
   const metric=index%2?'Money':'Population'
   const value=b=>b.attrs[metric]/(b.d.w*b.d.h)
   const choices=[...types.values()].filter(b=>value(b)>0).sort((a,b)=>value(b)-value(a))
   let added=0
   for(const b of choices){
    if(b.ids.every(id=>used.has(id))||q.safetyScope==='home'&&safe.some(k=>total[k]+b.attrs[k]<=0))continue
    list.push(b);include(b)
    if(++added>=2+index%4)break
   }
  }
  return list
 }
 const reserved=new Uint8Array(area),gates=land?.gates??[]
 function mark(grid,o){
  for(let j=o.y;j<o.y+o.h;j++)grid.fill(1,j*w+o.x,j*w+o.x+o.w)
 }
 for(const gate of gates)mark(reserved,gate)
 for(const key in land?.channels){
  const [x,y]=key.split(',').map(Number)
  reserved[y*w+x]=1
 }
 return function blocks(index){
  // On lots just beyond one service district, also test two elongated
  // districts. Duplicating the whole roster four times leaves few homes.
  const span=48
  let nx=Math.max(1,Math.round(w/span)),ny=Math.max(1,Math.round(h/span))
  if(index>=2&&nx*ny===1&&Math.max(w,h)>span){
   if(w>=h)nx++
   else ny++
   index-=2
  }
  const list=roster(index)
  if(!list.length)return
  const cells=reserved.slice(),items=[],homes=[]
  if(nx*ny*list.reduce((sum,b)=>sum+b.d.w*b.d.h,0)+10>area)return
  const axis=index%2,flip=(index>>1)%2
  // Each lane serves two rows of 3x3 homes. Alternate offsets and orientation.
  const offsetX=axis?3:flip?0:3,offsetY=land?0:axis&&flip?0:3
  const lane=(i,offset)=>(i+7-offset)%7===0
  const crosses=(i,length,offset)=>Math.floor((i-1-offset)/7)!==Math.floor((i+length-1-offset)/7)
  function free(x,y,a,b){
   for(let j=y;j<y+b;j++)for(let i=x;i<x+a;i++)if(cells[j*w+i])return false
   return true
  }
  // Plan the largest footprints first, then order by actual effect reach.
  const large=b=>Math.max(b.d.w,b.d.h)>6
  list.sort((a,b)=>Number(large(b))-Number(large(a))||a.reach-b.reach||b.d.w*b.d.h-a.d.w*a.d.h)
  for(let u=0;u<nx;u++)for(let v=0;v<ny;v++){
   const cx=(u+.5)*w/nx,cy=(v+.5)*h/ny
   const left=Math.floor(u*w/nx),right=Math.floor((u+1)*w/nx)
   const top=Math.floor(v*h/ny),bottom=Math.floor((v+1)*h/ny)
   for(const {d,reach} of list){
    let best,cost=Infinity
    // Long-range, oversized buildings can sit outside the central blocks.
    const target=Math.max(d.w,d.h)>6?Math.min(Math.min(w/nx,h/ny)/2,Math.max(0,reach-(span/2+1))):0
    for(const [a,b] of [[d.w,d.h],[d.h,d.w]]){
     for(let y=top;y<=bottom-b;y++)for(let x=left;x<=right-a;x++){
      const nearX=lane(x-1,offsetX)||lane(x+a,offsetX)
      const nearY=lane(y-1,offsetY)||lane(y+b,offsetY)
      if(!nearX&&!nearY)continue
      if(a<=6&&crosses(x,a,offsetX))continue
      if(b<=6&&crosses(y,b,offsetY))continue
      const dx=x+a/2-cx,dy=y+b/2-cy
      const delta=Math.abs(Math.hypot(dx,dy)-target)
      const price=delta+Number(!nearX||!nearY)*2+(axis?a:b)*.02
      if(price>=cost||!free(x,y,a,b))continue
      best={x,y,id:d.id,w:a,h:b};cost=price
     }
     if(d.w===d.h)break
    }
    if(!best)return
    mark(cells,best);items.push(best)
   }
  }
  for(let y=0;y<=h-3;y++)for(let x=0;x<=w-3;x++){
   if(!lane(y-1,offsetY)&&!lane(y+3,offsetY))continue
   if(!lane(x-1,offsetX)&&!lane(x+3,offsetX))continue
   if(!free(x,y,3,3))continue
   const o={x,y,id:q.home,w:3,h:3}
   mark(cells,o);homes.push(o)
  }
  const net=openNetwork(q,items.concat(gates),homes,road)
  if(!net)return
  const layout={region:q.region,objective:q,items:net.items.filter(o=>o.id!==9035),roads:net.roads,
   coverage,roadCost,tech,name:base.name,operational:true,scopeVersion:2}
  initMarsh(layout)
  return layout
 }
}
