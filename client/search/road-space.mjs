import {mixed,isHome} from './tiers.mjs'
import {choicesFor} from './assignment.mjs'
// Reverse-delete redundant streets. A connection must stay in range, but its
// exact shortest distance and the provider of a duplicated buff can change.
import {speed,xy,edge,distance} from '../engine.mjs'
import {district} from '../infrastructure.mjs'
import {objective,better} from './objective.mjs'
import {withinLimits,activeGuards,units,withinTolerance} from './constraints.mjs'
import {household,homeRows,score} from './evaluation.mjs'
import {residenceBase} from './city.mjs'

function prune(plan,q,before,switchProviders){
 const {width:w,height:h}=q,stride=w+2,size=(h+2)*stride
 const cell=(x,y)=>(y+1)*stride+x+1
 const index=k=>cell(...k.split(',').map(Number))
 const costs=new Uint8Array(size),keys=Object.keys(plan.roads)
 const offsets=[-1,1,-stride,stride]
 const users=[],doors=[],front=new Map()
 for(const k of keys){
  const i=index(k)
  costs[i]=plan.roadCost==='uniform'?3:3/speed(before.state.roads[k])
  users[i]=new Set()
  doors[i]=[]
 }
 for(const [o,edges] of before.adjacent){
  const group=edges.map(index)
  for(const i of group)doors[i].push(group)
  front.set(o,group)
 }

 // Every home must keep every distinct applied effect (including harms), and
 // its coverage by required types, even when a duplicate provider is removed.
 const sources=new Map()
 for(const [home,incoming] of before.incoming){
  const keep=new Map()
  for(const e of incoming){
   const want=key=>{
    const old=keep.get(key)
    if(!old||!e.layer.road||old.layer.road&&e.dist<old.dist)keep.set(key,e)
   }
   if(q.required.includes(e.s.d.id))want('type'+e.s.d.id)
   for(const f of e.applied)want(f.id)
  }
  for(const e of new Set(keep.values())){
   if(!e.layer.road)continue
   // Copies of one type share the same effects, target classes and range.
   // A detour may change which copy is closest during this pass.
   const source=switchProviders?before.types.get(e.s.d.id):e.s
   if(!sources.has(source)){
    const starts=switchProviders?source.list.filter(s=>!s.blocked).flatMap(s=>front.get(s.o)):front.get(e.s.o)
    sources.set(source,{starts,targets:[],used:[],range:0})
   }
   const s=sources.get(source),limit=Math.floor(e.layer.r*3+1e-6)
   s.targets.push({ends:front.get(home),limit})
   s.range=Math.max(s.range,limit)
  }
 }

 // A workshop may switch to another reachable depot when a street is
 // removed. Register one multi-source witness for all warehouse doors,
 // plus separate witnesses for water consumers on each supplied cistern.
 for(const link of before.state.rules?.links??[]){
  const targets=link.targets.map(t=>({ends:t.ends.map(index),limit:t.limit}))
  sources.set(link,{starts:link.starts.map(index),targets,used:[],range:Math.max(...targets.map(t=>t.limit))})
 }

 // Integer distance buckets in thirds of a dirt tile. Entering a cell has
 // the same cost from all directions, so its first discovery is optimal.
 const seen=new Uint32Array(size),distance=new Int32Array(size),parent=new Int32Array(size)
 const next=new Int32Array(size),heads=new Int32Array(3*size+1),queue=new Int32Array(size)
 let tick=0
 function witness(s){
  const mark=++tick,max=Math.min(s.range,3*size)
  heads.fill(0,0,max+1)
  function visit(i,from,d){
   if(!costs[i]||seen[i]===mark)return
   const cost=d+costs[i]
   if(cost>max)return
   parent[i]=from;distance[i]=cost;seen[i]=mark
   next[i]=heads[cost];heads[cost]=i
  }
  for(const i of s.starts)visit(i,0,0)
  for(let d=2;d<=max;d++)for(let i=heads[d];i;i=next[i]){
   visit(i-1,i,d);visit(i+1,i,d);visit(i-stride,i,d);visit(i+stride,i,d)
  }
  for(const t of s.targets){
   let best=0
   for(const i of t.ends)if(seen[i]===mark&&distance[i]<=t.limit&&(!best||distance[i]<distance[best]))best=i
   if(!best)return false
   t.best=best
  }
  for(const i of s.used)users[i].delete(s)
  s.used.length=0
  for(const t of s.targets)for(let i=t.best;i&&!users[i].has(s);i=parent[i]){
   users[i].add(s);s.used.push(i)
  }
  return true
 }
 for(const s of sources.values())if(!witness(s))return plan

 // Deleting one vertex preserves a connected graph iff its remaining
 // neighbours can reach each other. A leaf needs no graph traversal.
 function connected(i){
  const adjacent=offsets.map(dx=>i+dx).filter(j=>costs[j])
  if(adjacent.length<2)return !!adjacent.length
  const mark=++tick
  let n=1
  queue[0]=adjacent[0];seen[queue[0]]=mark
  for(let j=0;j<n;j++){
   const k=queue[j]
   for(const dx of offsets){
    const v=k+dx
    if(costs[v]&&seen[v]!==mark){seen[v]=mark;queue[n++]=v}
   }
   if(adjacent.every(v=>seen[v]===mark))return true
  }
  return false
 }
 const order=keys.map(index).sort((a,b)=>users[a].size-users[b].size||doors[a].length-doors[b].length)
 const alive=i=>costs[i]
 function cut(i){
  const cost=costs[i]
  costs[i]=0
  if(!doors[i].some(edges=>!edges.some(alive))&&connected(i)){
   // Unaffected witnesses remain valid. A successful detour stays valid
   // even if a later witness fails and the deleted tile is restored.
   let ok=true
   for(const s of users[i])if(!witness(s)){ok=false;break}
   if(ok)return true
  }
  costs[i]=cost
  return false
 }
 for(const i of order)cut(i)
 // A previously essential junction can now be an unneeded cul-de-sac.
 const leaves=order.filter(i=>costs[i])
 while(leaves.length){
  const i=leaves.pop()
  if(!costs[i]||users[i].size)continue
  const adj=offsets.map(dx=>i+dx).filter(j=>costs[j])
  if(adj.length===1&&cut(i))leaves.push(adj[0])
 }
 return {...plan,roads:Object.fromEntries(keys.filter(k=>costs[index(k)]).map(k=>[k,plan.roads[k]]))}
}

function effects(incoming,q){
 const ids=new Set()
 for(const {s,applied} of incoming){
  if(q.required.includes(s.d.id))ids.add('type'+s.d.id)
  for(const f of applied)ids.add(f.id)
 }
 return ids
}

function preserved(a,b,q){
 if(!b.state.checks.passed||b.net.count!==1)return false
 for(const [home,entries] of a.incoming){
  const prior=effects(entries,q),current=effects(b.incoming.get(home),q)
  if(prior.size!==current.size||[...prior].some(id=>!current.has(id)))return false
 }
 return true
}

// Existing buildings are fixed. Test non-overlapping 3x3 homes in the newly
// available space and in pre-existing gaps. Homes do not emit area effects.
function infill(plan,B,q,a){
 const w=q.width,h=q.height,occupied=new Uint8Array(w*h)
 const mark=o=>{for(let y=o.y;y<o.y+o.h;y++)occupied.fill(1,y*w+o.x,y*w+o.x+o.w)}
 const free=({x,y})=>{
  for(let i=y*w+x;i<(y+3)*w+x;i+=w)if(occupied[i]||occupied[i+1]||occupied[i+2])return false
  return true
 }
 for(const o of [...plan.items,...(plan.gates||[])])mark(o)
 for(const map of [plan.roads,plan.channels])for(const key in map){
  const [x,y]=key.split(',').map(Number)
  occupied[y*w+x]=1
 }
 if(a.state.water)for(const key in plan.marsh)if(a.state.water.wet(key)){
  const [x,y]=key.split(',').map(Number)
  occupied[y*w+x]=1
 }
 for(const key of a.state.rules?.water.tiles??[]){
  const [x,y]=key.split(',').map(Number)
  occupied[y*w+x]=1
 }
 const slots=[]
 for(let y=0;y<=h-3;y++)for(let x=0;x<=w-3;x++){
  const home={id:q.home,x,y,w:3,h:3}
  if(!free(home))continue
  for(let i=0;i<3;i++)if(plan.roads[xy(x+i,y-1)]||plan.roads[xy(x+i,y+3)]||
     plan.roads[xy(x-1,y+i)]||plan.roads[xy(x+3,y+i)]){
   slots.push(home);break
  }
 }
 if(!slots.length)return plan
 const sources=plan.items.filter(o=>!isHome(o))
 const probe={...plan,items:sources.concat(slots)}
 if(!withinLimits(probe,q))return plan
 const assess=mixed(q)?choicesFor(q):null
 // Price vacant plots against the actual network. Probing all overlapping
 // slots as buildings would close every aqueduct corridor in the district.
 const candidates=[]
 if(assess){
  const ranges=a.sources.filter(s=>!s.blocked).flatMap(s=>s.ranges.map(layer=>({s,layer})))
  for(const o of slots){
   const adj=edge(o).filter(k=>a.state.roads[k])
   if(!adj.length)continue
   const reached=ranges.filter(({s,layer})=>layer.road?adj.some(k=>layer.streets.has(k)):
    distance(s.o,o)<=layer.r+1e-6)
   for(const r of assess(o,reached)){
    // A small loss in a secondary attribute need not veto a population gain.
    if(r.attrs.Money>=0&&r.vec.find(v=>v!==0)>0)candidates.push(r)
   }
  }
  candidates.sort((a,b)=>Number(b.covered)-Number(a.covered)|| (better(b.vec,a.vec)?1:better(a.vec,b.vec)?-1:0))
 }else{
  const analysis=district(probe,B),base=residenceBase(q)
  for(const o of slots){
   const r=household(o,analysis,q,base)
   if(r.covered&&r.people>0&&r.attrs.Money>=0&&q.priorities.every(k=>k==='Labor'||r.attrs[k]>=0))candidates.push(r)
  }
  const value=r=>q.populationFirst||q.priorities[0]==='Labor'?r.people:r.attrs[q.priorities[0]]
  candidates.sort((a,b)=>value(b)-value(a)||b.people-a.people)
 }
 const items=plan.items.slice()
 const keys=q.safetyScope==='home'?[]:activeGuards(q)
 let {totals:balance,covered,people}=score(plan,B,q,a)
 for(const {home,attrs,covered:matched,people:n} of candidates){
  if(items.length>=4000)break
  if(!free(home)||keys.some(k=>units(balance[k])+units(attrs[k])<=0))continue
  if(!matched&&!withinTolerance(covered,people+n,q))continue
  people+=n
  if(matched)covered+=n
  for(const k of keys)balance[k]+=attrs[k]
  items.push(home);mark(home)
 }
 const next={...plan,items}
 return items.length>plan.items.length&&withinLimits(next,q)?next:plan
}

export function reclaim(plan,B,{fill=true,passes=6,switchProviders=true}={}){
 const q=objective(plan.objective,B),before=district(plan,B),prev=score(plan,B,q,before)
 if(!prev.passes||!withinLimits(plan,q)||before.net.count!==1||plan.operational===false)return null
 let layout=plan,analysis=before
 function addHomes(){
  const next=infill(layout,B,q,analysis)
  if(next===layout)return
  const check=district(next,B)
  if(preserved(analysis,check,q)){layout=next;analysis=check}
 }
 // Use already empty plots before removing their only road. Recompute
 // witnesses after detours, since a different copy can now be closest.
 if(fill)addHomes()
 for(let i=0;i<passes;i++){
  const next=prune(layout,q,analysis,switchProviders)
  if(Object.keys(next.roads).length>=Object.keys(layout.roads).length)break
  const check=district(next,B)
  if(!preserved(analysis,check,q))break
  layout=next;analysis=check
  if(fill)addHomes()
 }
 const stats=score(layout,B,q,analysis)
 if(!stats.passes||stats.people<prev.people||stats.covered<prev.covered||stats.totals.Money<prev.totals.Money)return null
 const coveredKeys=homeRows(analysis,q).filter(r=>r.covered).map(({home:o})=>xy(o.x,o.y))
 return {layout,stats,analysis,coveredKeys,space:{before:Object.keys(plan.roads).length,
  after:Object.keys(layout.roads).length,added:stats.homes-prev.homes}}
}
