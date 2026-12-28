// Horizontal route feasibility on the editable lot. Elevation, physical river
// and mountain slots must be checked against the actual island.
import {edge,xy,routes,spec} from '../engine.mjs'
import {cisterns,wells,waterUse} from './catalog.mjs'
const directions=[[1,0],[-1,0],[0,1],[0,-1]]
const around=(o,fn)=>{
 for(let y=o.y;y<o.y+o.h;y++)for(let x=o.x;x<o.x+o.w;x++)fn(x,y)
}
const compare=(a,b)=>a.y-b.y||a.x-b.x||a.id-b.id
function channel(plan,blocked,free,source,terminal,taken,network){
 const q=plan.objective
 const minX=q?0:Math.min(source.x,terminal.x)-10,minY=q?0:Math.min(source.y,terminal.y)-10
 const maxX=q?q.width:Math.max(source.x+source.w,terminal.x+terminal.w)+10
 const maxY=q?q.height:Math.max(source.y+source.h,terminal.y+terminal.h)+10
 const goals=new Set(edge(terminal)),crossInto=new Map(),prev=new Map(),queue=[]
 for(const [dx,dy] of directions)for(const tile of goals){
  if(!plan.roads[tile]||blocked.has(tile)||taken.has(tile))continue
  const [x,y]=tile.split(',').map(Number),i=x-dx,j=y-dy
  if(i<terminal.x||i>=terminal.x+terminal.w||j<terminal.y||j>=terminal.y+terminal.h)continue
  if(plan.roads[xy(x+dy,y+dx)]||plan.roads[xy(x-dy,y-dx)])crossInto.set(xy(x+dx,y+dy),tile)
 }
 function add(x,y,parent,cross=null){
  if(x<minX||y<minY||x>=maxX||y>=maxY)return
  const k=xy(x,y)
  if(prev.has(k)||blocked.has(k)||taken.has(k)&&!network.has(k)||plan.roads[k]||!free(k))return
  prev.set(k,[parent,cross]);queue.push([x,y,k])
 }
 if(source.boundary){
  if(network.size===0){
   for(let x=0;x<maxX;x++){add(x,0,null);add(x,maxY-1,null)}
   for(let y=1;y<maxY-1;y++){add(0,y,null);add(maxX-1,y,null)}
  }
 }else for(const k of edge(source))add(...k.split(',').map(Number),null)
 for(const k of network)if(!plan.roads[k])add(...k.split(',').map(Number),null)
 for(let i=0;i<queue.length&&i<24000;i++){
  const [x,y,k]=queue[i]
  if(goals.has(k)||crossInto.has(k)){
   const path=goals.has(k)?[]:[crossInto.get(k)]
   for(let t=k;t;){
    const [p,cross]=prev.get(t)
    path.push(t)
    if(cross)path.push(cross)
    t=p
   }
   return path.reverse()
  }
  for(const [dx,dy] of directions){
   const u=x+dx,v=y+dy,t=xy(u,v)
   if(!plan.roads[t]){add(u,v,k);continue}
   // One straight arch over a perpendicular street. No bends, branches
   // or aqueduct endpoints on a road, and no sharing across water sources.
   if(!blocked.has(t)&&!taken.has(t)&&!network.has(t)&&!plan.roads[xy(u+dx,v+dy)]&&
      (plan.roads[xy(u+dy,v+dx)]||plan.roads[xy(u-dy,v-dx)]))add(u+dx,v+dy,k,t)
  }
 }
}
export function waterNetworks(plan,state,B,ignorable=new Set()){
 const {items,region}=plan
 const active=new Map(),blocked=new Set(Object.keys(plan.channels||{})),taken=new Set()
 const failed=new Map(),paths=[],networks=[]
 for(const o of [...items,...(plan.gates||[])])if(!ignorable.has(o))around(o,(x,y)=>blocked.add(xy(x,y)))
 const free=k=>!state.water?.wet(k)
 for(const [origin,outlet] of [[wells[region],cisterns[region]],...(region==='Egyptian'?[[153010,182854]]:[])]){
  const lines=items.filter(o=>o.id===origin).sort(compare)
   .map(o=>({o,tiles:new Set(),used:0,capacity:origin===153010?null:100}))
  const allowEdge=plan.objective&&plan.objective.edgeWater!==false&&origin!==153010
  networks.push(...lines)
  for(const o of items.filter(o=>o.id===outlet&&!state.blocked.has(o)).sort(compare)){
   const cost=outlet===182854?0:10
   let choice,exhausted=false
   const intake={o:{boundary:true},tiles:new Set(),used:0,capacity:100}
   for(const n of allowEdge?[...lines,intake]:lines){
    if(n.capacity!==null&&n.used+cost>n.capacity){exhausted=true;continue}
    const route=channel(plan,blocked,free,n.o,o,taken,n.tiles)
    if(route&&(!choice||route.length<choice.route.length))choice={route,n}
   }
   if(!choice){failed.set(o,exhausted?'Water capacity':outlet===182854?'Water channel':'Aqueduct');continue}
   const {route,n}=choice
   if(n===intake){
    const [x,y]=route[0].split(',').map(Number)
    Object.assign(n.o,{x,y})
    lines.push(n);networks.push(n)
   }
   for(const t of route)n.tiles.add(t)
   n.used+=cost;active.set(o,n)
   paths.push({source:n.o,outlet:o,route})
   for(const t of n.tiles)taken.add(t)
  }
 }
 const reach=new Map(),supply=new Map()
 for(const o of items.filter(o=>waterUse[o.id]).sort(compare)){
  const cost=waterUse[o.id]
  let shortest=Infinity,source,chosen,exhausted=false
  for(const [outlet,n] of active){
   if(outlet.id!==cisterns[region])continue
   if(!reach.has(outlet))reach.set(outlet,routes(outlet,state.roads,spec(B[outlet.id],plan.tech).r,plan.roadCost))
   const distance=Math.min(...edge(o).map(t=>reach.get(outlet).get(t)??Infinity))
   if(!Number.isFinite(distance))continue
   if(n.used+cost>n.capacity){exhausted=true;continue}
   if(distance<shortest){shortest=distance;source=n;chosen=outlet}
  }
  if(source){
   source.used+=cost
   // Keep the allocated cistern's shortest distance so a road cut cannot
   // reorder consumers across water networks with limited capacity.
   if(!supply.has(chosen))supply.set(chosen,{streets:reach.get(chosen),targets:[]})
   supply.get(chosen).targets.push({o,limit:shortest})
  }else failed.set(o,exhausted?'Water capacity':'Supplied cistern')
 }
 return {failed,paths,networks,tiles:taken,supply}
}
