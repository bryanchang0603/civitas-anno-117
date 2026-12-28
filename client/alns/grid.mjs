import {isHome} from '../search/tiers.mjs'
// Shared geometry for the three reconstruction operators. A channel can carry
// an existing road, but never a new building. Drainage infrastructure stays fixed.
import {xy,edge} from '../engine.mjs'
export const STREET=-1,RESERVED=-2
export const house=(id,x,y)=>({id,x,y,w:3,h:3})
export const near=([x,y])=>[[x-1,y],[x+1,y],[x,y-1],[x,y+1]]
export function cells(o){
 const a=[]
 for(let y=o.y;y<o.y+o.h;y++)for(let x=o.x;x<o.x+o.w;x++)a.push(xy(x,y))
 return a
}
export function geometry(plan,q,water,conduits=[]){
 const {width:w,height:h}=q
 const keys=Array.from({length:w*h},(_,i)=>xy(i%w,Math.floor(i/w)))
 const grid=new Int32Array(w*h)
 const index=(x,y)=>x<0||x>=w||y<0||y>=h?-1:y*w+x
 const parse=k=>index(...k.split(',').map(Number))
 const at=(x,y)=>grid[index(x,y)]??RESERVED
 for(const o of plan.gates||[])for(const k of cells(o))grid[parse(k)]=RESERVED
 for(const k in plan.channels){
  const i=parse(k)
  if(i<0)return
  grid[i]=RESERVED
 }
 for(const k in plan.marsh)if(water?.wet(k))grid[parse(k)]=RESERVED
 for(const k of conduits)grid[parse(k)]=RESERVED
 for(const k in plan.roads){
  const i=parse(k)
  if(i<0)return
  grid[i]=STREET
 }
 for(let j=0;j<plan.items.length;j++){
  const o=plan.items[j]
  if(o.x<0||o.y<0||o.x+o.w>w||o.y+o.h>h)return
  for(let y=o.y;y<o.y+o.h;y++)for(let x=o.x;x<o.x+o.w;x++){
   const i=y*w+x
   if(grid[i]&&!(grid[i]===RESERVED&&water?.wet(keys[i])&&!isHome(o)))return
   grid[i]=j+1
  }
 }
 const neighbors=i=>{
  const x=i%w
  return [x?i-1:-1,x+1<w?i+1:-1,i>=w?i-w:-1,i+w<w*h?i+w:-1].filter(j=>j>=0)
 }
 const free=(x,y)=>at(x,y)===0
 function gaps(){
  const seen=new Uint8Array(w*h),out=[]
  for(let i=0;i<grid.length;i++)if(!seen[i]&&!grid[i]){
   const patch=[i],homes=new Set(),sites=new Set(),slots=[]
   let open=false
   seen[i]=1
   for(const u of patch){
    const x=u%w,y=Math.floor(u/w)
    if(free(x+2,y+2)&&free(x+1,y)&&free(x+2,y)&&free(x,y+1)&&free(x+1,y+1)&&
       free(x+2,y+1)&&free(x,y+2)&&free(x+1,y+2))slots.push(house(q.home,x,y))
    for(const j of neighbors(u)){
     const v=grid[j]
     if(v===STREET)open=true
     else if(v>0){
      const o=plan.items[v-1]
      ;(isHome(o)?homes:sites).add(o)
     }else if(!v&&!seen[j]){patch.push(j);seen[j]=1}
    }
   }
   if(patch.length>=3)out.push({patch,slots,open,homes:[...homes],sites:[...sites]})
  }
  return out.sort((a,b)=>b.slots.length-a.slots.length||b.patch.length-a.patch.length)
 }
 return {w,h,keys,at,parse,grid,neighbors,gaps}
}

// Connect each missing frontage to a single rooted network, sharing paths.
// A failed flood on a partial packing proves that adding more houses cannot
// rescue it. This is also the connectivity oracle for binary set packing.
export function connector(area,roads){
 const available=new Set(area),adj=new Map(),roots=[]
 for(const k of available){
  const ns=near(k.split(',').map(Number)).map(t=>t.join(','))
  adj.set(k,ns.filter(t=>available.has(t)))
  if(ns.some(t=>roads[t]))roots.push(k)
 }
 return function connect(blocked,doors){
  const pending=doors.filter(door=>!door.some(k=>roads[k]))
  if(!pending.length)return []
  const used=new Set()
  while(pending.length){
   const queue=[],prev=new Map()
   function put(k,parent){
    if(!blocked.has(k)&&!prev.has(k)){queue.push(k);prev.set(k,parent)}
   }
   for(const k of used)put(k,null)
   for(const k of roots)put(k,null)
   let end
   for(const k of queue){
    if(pending.some(group=>group.includes(k))){end=k;break}
    for(const n of adj.get(k))put(n,k)
   }
   if(end===undefined)return null
   for(let k=end;k!==null;k=prev.get(k))used.add(k)
   for(let j=pending.length-1;j>=0;j--)if(pending[j].some(k=>used.has(k)))pending.splice(j,1)
  }
  return [...used]
 }
}
export function replace(plan,remove,add,streets,road,cut=[]){
 const roads={...plan.roads}
 for(const k of cut)delete roads[k]
 for(const k of streets)roads[k]??=road
 return {...plan,items:plan.items.filter(o=>!remove.has(o)).concat(add),roads}
}
export const hasAccess=(o,roads)=>edge(o).some(k=>roads[k])
