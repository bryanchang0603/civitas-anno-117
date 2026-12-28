import {intakes} from '../rules/catalog.mjs'
// A fresh proposal has no fixed roads. Every empty cell is potentially usable.
// Keep one connected component serving every facility. Disconnected pockets
// cannot supply homes, so omit any homes without an edge on this component.
import {xy,traceRoute} from '../engine.mjs'
import {district} from '../infrastructure.mjs'
import {score} from '../search/evaluation.mjs'

function adjacent(i,w,visit){
 if(i%w)visit(i-1)
 if(i%w<w-1)visit(i+1)
 visit(i-w)
 visit(i+w)
}
export function openNetwork(q,facilities,homes,road){
 const {width:w,height:h}=q,len=w*h
 const cells=new Int32Array(len),queue=new Int32Array(len)
 for(const list of [facilities,homes])for(const o of list){
  if(o.x<0||o.y<0||o.x+o.w>w||o.y+o.h>h)return
  for(let y=o.y;y<o.y+o.h;y++)for(let x=o.x;x<o.x+o.w;x++){
   const i=y*w+x
   if(cells[i])return
   cells[i]=-1
  }
 }
 let id=0,n=0
 const sizes=[0]
 function visit(i){if(cells[i]===0){cells[i]=id;queue[n++]=i}}
 for(let i=0;i<len;i++)if(!cells[i]){
  id++;n=0;visit(i)
  for(let j=0;j<n;j++)adjacent(queue[j],w,visit)
  sizes.push(n)
 }
 function touches(o,k){
  const i=o.y*w+o.x
  for(let x=0;x<o.w;x++)if(cells[i-w+x]===k||cells[i+w*o.h+x]===k)return true
  for(let y=i;y<i+o.h*w;y+=w)if((o.x&&cells[y-1]===k)||(o.x+o.w<w&&cells[y+o.w]===k))return true
  return false
 }
 let best=0
 for(let k=1;k<=id;k++)if(sizes[k]>sizes[best]&&facilities.every(o=>touches(o,k)))best=k
 if(!best)return
 const accessible=homes.filter(o=>touches(o,best))
 if(!accessible.length)return
 const roads={}
 for(let i=0;i<len;i++)if(cells[i]===best)roads[xy(i%w,Math.floor(i/w))]=road
 return {items:facilities.concat(accessible),roads}
}

// Preserve a shortest-path witness for each street effect including penalties.
// Then connect its components and all remaining building entrances. For the
// final tree even the isolated endpoints must still be in the original graph.
export function trimRoads(plan,B,inspect=district){
 const q=plan.objective
 const before=inspect(plan,B),retained=new Set()
 const original=plan.roads,keys=Object.keys(original)
 const links=before.state.adjacent
 const witnesses=[]
 const streetMap=before.state.roads
 // Service-to-service trips have no home hit to trace. Include a valid
 // supply path for every such trip before joining paths into one network.
 for(const link of before.state.rules?.links??[])for(const {ends,limit} of link.targets){
  const trip=traceRoute(link,ends,streetMap,plan.roadCost)
  if(!trip||trip.distance*3>limit+1e-6)return plan
  for(const k of trip.path)retained.add(k)
 }
 for(const [h,reaches] of before.incoming)for(const {layer} of reaches){
  if(!layer.road)continue
  const {path}=traceRoute(layer,links.get(h),streetMap,plan.roadCost)
  for(const k of path)retained.add(k)
 }
 // Each path component is a terminal group. Link its nearest vertex to
 // the growing tree, as for the separate building frontage groups below.
 const left=new Set(retained)
 for(const root of left){
  const group=[root];left.delete(root)
  for(const key of group){
   const [x,y]=key.split(',').map(Number)
   for(const k of [xy(x-1,y),xy(x+1,y),xy(x,y-1),xy(x,y+1)])if(left.delete(k))group.push(k)
  }
  witnesses.push(group)
 }
 const groups=[...witnesses,...plan.items.filter(o=>!intakes.has(o.id)).map(o=>links.get(o))]
 const tree=new Set()
 const keyIndex=new Map(keys.map((k,i)=>[k,i]))
 const neighbors=keys.map(k=>{
  const [x,y]=k.split(',').map(Number)
  return [xy(x-1,y),xy(x+1,y),xy(x,y-1),xy(x,y+1)].map(p=>keyIndex.get(p)).filter(i=>i!==undefined)
 })
 // Shortest-path Steiner heuristic with incremental distance updates.
 const dist=new Int32Array(keys.length).fill(keys.length+1)
 const parent=new Int32Array(keys.length).fill(-1)
 function include(indices){
  const queue=[]
  for(const i of indices)if(!tree.has(i)){
   tree.add(i);dist[i]=0;queue.push(i)
  }
  for(let j=0;j<queue.length;j++){
   const i=queue[j]
   for(const k of neighbors[i])if(dist[k]>dist[i]+1){
    dist[k]=dist[i]+1
    parent[k]=i
    queue.push(k)
   }
  }
 }
 const pending=groups.map((g,i)=>({full:i<witnesses.length,ids:g.map(k=>keyIndex.get(k))}))
 if(!pending[0]?.ids.length)return plan
 include([pending[0].ids[0]])
 while(pending.length){
  let closest=-1,which=-1,min=keys.length+1
  for(let j=0;j<pending.length&&min;j++)for(const i of pending[j].ids)if(dist[i]<min){
   min=dist[i];closest=i;which=j
  }
  if(which<0)return plan
  const g=pending[which],path=[]
  pending[which]=pending.at(-1);pending.pop()
  for(let i=closest;!tree.has(i);i=parent[i])path.push(i)
  include(g.full?path.concat(g.ids):path)
 }
 const roads={}
 for(const i of tree)roads[keys[i]]=original[keys[i]]
 const proposal={...plan,roads}
 const after=inspect(proposal,B)
 if(after.net.count!==1||!after.state.checks.passed)return plan
 // Removing streets cannot introduce effects on these single-material roads.
 // Check the full effect list as well as the final population and guards.
 for(const [home,old] of before.incoming){
  const now=after.incoming.get(home)
  if(now.length!==old.length||old.some((e,i)=>e.s.o!==now[i].s.o||e.dist!==now[i].dist||
   e.applied.length!==now[i].applied.length||e.applied.some((f,j)=>f.id!==now[i].applied[j].id)))return plan
 }
 return score(proposal,B,q,after).passes?proposal:plan
}
