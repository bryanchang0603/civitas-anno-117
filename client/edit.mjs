import {xy,straight} from './engine.mjs'
import {coords,inside,flooded,drainage} from './drainage.mjs'
export const overlaps=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h
export function bounds(x,y,i,j){
 return {x:Math.min(x,i),y:Math.min(y,j),w:Math.abs(x-i)+1,h:Math.abs(y-j)+1}
}
export function lineBounds(x,y,i,j){return bounds(x,y,...straight(x,y,i,j).at(-1))}
export function pick(p,box,drainsOnly=false){
 const inBox=o=>overlaps(box,o),tiles=map=>Object.keys(map||{}).filter(k=>inside(box,...coords(k)))
 const items=drainsOnly?[]:p.items.filter(inBox),gates=(p.gates||[]).filter(inBox)
 const roads=drainsOnly?[]:tiles(p.roads),channels=tiles(p.channels)
 return {items,gates,roads,channels,box,count:items.length+gates.length+roads.length+channels.length}
}
export function subtract(p,s){
 const next={...p,items:p.items.filter(o=>!s.items.includes(o)),roads:{...p.roads}}
 for(const k of s.roads)delete next.roads[k]
 if(p.gates){
  next.gates=p.gates.filter(o=>!s.gates.includes(o))
  next.channels={...p.channels}
  for(const k of s.channels)delete next.channels[k]
 }
 return next
}
export function shift(o,dx,dy){return {...o,x:o.x+dx,y:o.y+dy}}
export function moveArea(plan,s,dx,dy){
 const next=subtract(plan,s),blocks=[...next.items,...(next.gates||[])]
 const occupied=new Set()
 for(const b of blocks)for(let i=0;i<b.w;i++)for(let j=0;j<b.h;j++)occupied.add(xy(b.x+i,b.y+j))
 const dest=k=>{const [x,y]=coords(k);return xy(x+dx,y+dy)}
 for(const k of s.channels){
  const to=dest(k)
  if(occupied.has(to)||next.channels[to]||!plan.marsh[to])return null
  next.channels[to]=true
 }
 for(const k of s.roads){
  const to=dest(k)
  if(occupied.has(to)||next.roads[to])return null
  next.roads[to]=plan.roads[k]
 }
 for(const o of [...s.gates,...s.items]){
  const b=shift(o,dx,dy)
  for(let i=0;i<b.w;i++)for(let j=0;j<b.h;j++){
   const k=xy(b.x+i,b.y+j)
   if(occupied.has(k)||next.roads[k]||next.channels?.[k])return null
  }
  if(o.id===9035)next.gates.push(b)
  else next.items.push(b)
 }
 if(next.marsh&&s.items.length){
  const state=drainage(next)
  if(next.items.slice(-s.items.length).some(o=>flooded(o,state.wet)))return null
 }
 return next
}
