import {choicesFor} from '../search/assignment.mjs'
import {isHome,mixed} from '../search/tiers.mjs'
// Strip DP uses the road at the inner edge as a backbone. It chooses the
// consecutive pairs of side streets and solves each row between them by
// weighted interval scheduling. The complete district is re-routed afterwards.
import {xy,edge,distance,speed} from '../engine.mjs'
import {district} from '../infrastructure.mjs'
import {profiles} from '../profiles.mjs'
import {rank,better} from '../search/objective.mjs'
import {household} from '../search/evaluation.mjs'
import {residenceBase} from '../search/city.mjs'
import {STREET,RESERVED,house,replace} from './grid.mjs'

function frames(ctx){
 const {grid:g,plan,q,gaps}=ctx,out=[]
 for(const swap of [false,true])for(const reverse of [false,true]){
  const n=swap?g.h:g.w,m=swap?g.w:g.h
  const point=(u,v)=>{const z=reverse?m-1-v:v;return swap?[z,u]:[u,z]}
  const vOf=i=>{
   const z=swap?i%g.w:Math.floor(i/g.w)
   return reverse?m-1-z:z
  }
  const starts=new Set([0])
  for(const gap of gaps.slice(0,6))if(gap.patch.length>=18){
   let lo=m
   for(const i of gap.patch)lo=Math.min(lo,vOf(i))
   if(lo>=3)starts.add(lo)
  }
  const fixed=(x,y)=>{
   const i=g.at(x,y)
   return i===RESERVED||i>0&&!isHome(plan.items[i-1])||!!plan.channels?.[xy(x,y)]
  }
  for(const start of starts){
   let empty=0
   for(let j=0;j<Math.min(12,m-start-1);j++){
    for(let u=0;u<n;u++)if(!g.at(...point(u,start+j)))empty++
    const depth=j+1
    if(depth%3||empty<6)continue
    let connections=0,obstacles=0
    for(let u=0;u<n;u++){
     const t=g.at(...point(u,start+depth))
     if(t===STREET)connections++
     if(t>0||t===RESERVED)obstacles++
    }
    if(!connections)continue
    const value=empty*(1+connections/n)*(1-.6*obstacles/n)/Math.sqrt(depth)
    out.push({n,start,depth,value,fixed,point,vOf})
   }
  }
 }
 return out.sort((a,b)=>b.value-a.value)
}

// Distance from the retained road network to a frontage along a proposed
// spur. Cross-links can change shortest paths, so this is a local estimate.
function valueAt(ctx,backbone,key,depths){
 const {q,B,road}=ctx,base=residenceBase(q)
 const a=district(backbone,B)
 const cost=backbone.roadCost==='uniform'?3:3/speed(road)
 const cache=new Map(),entries=[],assess=mixed(q)?choicesFor(q):null
 for(const s of a.sources)for(const layer of s.ranges){
  if(s.blocked)continue
  const applied=layer.fx.filter(f=>f.targets.includes(q.home))
  if(assess||applied.length)entries.push({s,layer,applied})
 }
 const virtual={incoming:new Map(),state:a.state}
 return (x,y,left,right)=>{
  const code=[x,y,left,right].join(',')
  if(cache.has(code))return cache.get(code)
  cache.set(code,null)
  if(y+3>Math.min(depths[x],depths[x+1],depths[x+2]))return
  const [i,j]=key(x,y).split(',').map(Number),[l,m]=key(x+2,y+2).split(',').map(Number)
  const home=house(q.home,Math.min(i,l),Math.min(j,m))
  const doors=edge(home).filter(t=>backbone.roads[t]).map(t=>[t,0])
  for(const u of [left,right])if(u>=0&&depths[u]>y){
   const t=key(u,depths[u])
   if(backbone.roads[t])doors.push([t,cost*Math.max(0,depths[u]-y-2)])
  }
  if(!doors.length)return
  const incoming=[]
  for(const e of entries){
   const {layer,s}=e
   if(layer.road){
    if(!doors.some(([k,extra])=>(layer.streets.get(k)??Infinity)+extra<=layer.r*3+1e-6))continue
   }else if(distance(home,s.o)>layer.r+1e-6)continue
   incoming.push(e)
  }
  if(assess){
   const r=assess(home,incoming)[0]
   if(!r)return
   const slot={vec:r.vec,homes:[r.home],roads:[]}
   cache.set(code,slot)
   return slot
  }
  virtual.incoming.set(home,incoming)
  const r=household(home,virtual,q,base)
  virtual.incoming.delete(home)
  if(!r.safe||!r.people||!q.tolerance&&!r.covered)return
  const totals={...r.attrs,Labor:r.people*profiles[q.home].labor}
  const vec=rank({covered:r.covered?r.people:0,totals,people:r.people,homes:1},q,0)
  const slot={vec,homes:[home],roads:[]}
  cache.set(code,slot)
  return slot
 }
}
const best=(a,b)=>!a||b&&better(b.vec,a.vec)?b:a
const combine=(a,b)=>({vec:a.vec.map((n,i)=>n+b.vec[i]),homes:a.homes.concat(b.homes),roads:a.roads.concat(b.roads)})

export function stripRepair(ctx,visit,expired){
 const {plan,grid:g,q,road}=ctx
 const list=frames(ctx)
 if(!list.length)return
 const {n,start,depth:d,fixed,point,vOf}=list[visit%list.length]
 const at=(u,v)=>point(u,start+v)
 const key=(u,v)=>xy(...at(u,v))
 const heights=new Uint8Array(n).fill(d),ranges=new Map()
 for(let u=0;u<n;u++)for(let v=0;v<=d;v++){
  const pos=at(u,v),i=g.at(...pos)
  if(fixed(...pos)){
   heights[u]=Math.max(0,3*Math.floor((v-1)/3))
   break
  }
  if(i>0&&!ranges.has(i)){
   const o=plan.items[i-1]
   const lo=Math.min(vOf(o.y*g.w+o.x),vOf((o.y+2)*g.w+o.x+2))-start
   ranges.set(i,{o,u,lo})
  }
 }
 // Keep a continuous frontage in front of facilities projecting into the band.
 for(let v=3;v<d;v+=3)for(const step of [1,-1]){
  for(let u=step===1?1:n-2;u>=0&&u<n;u+=step)
   if(heights[u-step]===v&&heights[u]>v&&g.at(...at(u,v))===STREET)heights[u]=v
 }
 // Never cut a house in half at a step or at the strip boundary.
 let changed=true
 while(changed){
  changed=false
  for(const {u,lo} of ranges.values()){
   if(lo>=0&&lo+3<=Math.min(...heights.slice(u,u+3)))continue
   const cap=Math.max(0,3*Math.floor((lo-1)/3))
   for(let t=u;t<u+3;t++)if(heights[t]>0&&heights[t]>cap){heights[t]=cap;changed=true}
  }
 }
 const remove=new Set(),cut=[],spine=[]
 for(let u=0;u<n;u++)if(heights[u]){
  for(let v=0;v<heights[u];v++){
   const i=g.at(...at(u,v))
   if(i===STREET)cut.push(key(u,v))
   if(i>0)remove.add(plan.items[i-1])
  }
  spine.push(key(u,heights[u]))
 }
 if(!spine.length||expired())return
 const backbone=replace(plan,remove,[],spine,road,cut)
 const value=valueAt(ctx,backbone,key,heights)
 const empty=()=>({vec:Array(q.priorities.length+4).fill(0),homes:[],roads:[]})
 function row(a,b,y){
  const f=[]
  for(let x=a+1;x+3<=b;x++){
   const slot=value(x,y,x-1===a?a:-1,x+3===b&&b<n?b:-1)
   const skip=f[x-1]||empty()
   f[x]=slot?best(skip,combine(f[x-3]||empty(),slot)):skip
  }
  return f[b-3]||empty()
 }
 // A street at b closes the previous interval. Sentinels at -1 and n are
 // physical edges, never imaginary streets beyond the lot.
 const dp=new Map([[-1,empty()]])
 const span=12
 for(let b=0;b<=n;b++){
  if(b%8===0&&expired())return
  const part=empty()
  if(b<n&&heights[b]){
   for(let v=2;v<heights[b];v++)part.roads.push(key(b,v))
   part.vec[part.vec.length-1]=-part.roads.length
  }
  let win
  for(let a=Math.max(-1,b-span);a<b;a++){
   if(!dp.has(a)||a>=0&&b<n&&b-a<4&&heights[a]&&heights[b])continue
   let f=dp.get(a)
   for(let y=0;y<d;y+=3)f=combine(f,row(a,b,y))
   win=best(win,combine(f,part))
  }
  if(win)dp.set(b,win)
 }
 const chosen=dp.get(n)
 if(!chosen?.homes.length)return
 return replace(backbone,new Set(),chosen.homes,chosen.roads,road)
}
