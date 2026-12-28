import {tiers,isHome} from '../search/tiers.mjs'
// Cheap proposal scoring on a single connected, single-cost street network.
// The archive separately checks each admission with the full district engine.
import {layers,speed,xy} from '../engine.mjs'
import {drainage} from '../drainage.mjs'

export function makeScreen(B,q,base,land){
 const allowed=tiers(q)
 const w=q.width,h=q.height,stride=w+2,size=(h+2)*stride
 const cell=(x,y)=>(y+1)*stride+x+1
 const queue=new Int32Array(size)
 const networks=new WeakMap(),catalog=new Map()
 const keys=new Map()
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)keys.set(xy(x,y),cell(x,y))
 const water=land&&drainage({...land,region:q.region,tech:base.tech,items:[]})
 const dry=!water||water.enabled&&!water.wetCount&&!water.excess&&!water.disconnected
 const cost=base.roadCost==='uniform'?3:3/speed(base.road)

 // Sentinel border prevents horizontal wraparound. Entrances cost one full
 // tile each, including the case of a single tile shared by both buildings.
 function build(roads){
  const street=new Uint8Array(size)
  let root,n=0
  for(const key in roads){
   root=keys.get(key)
   if(!root||roads[key]!==base.road)return
   street[root]=1;n++
  }
  if(!n)return
  const fields=new Map()
  function flood(starts,depth){
   const dist=new Uint16Array(size)
   let tail=0
   if(depth>=1)for(const i of starts){dist[i]=1;queue[tail++]=i}
   for(let j=0;j<tail;j++){
    const i=queue[j],d=dist[i]+1
    if(d>depth)break
    const left=i-1,right=i+1,up=i-stride,down=i+stride
    if(street[left]&&!dist[left]){dist[left]=d;queue[tail++]=left}
    if(street[right]&&!dist[right]){dist[right]=d;queue[tail++]=right}
    if(street[up]&&!dist[up]){dist[up]=d;queue[tail++]=up}
    if(street[down]&&!dist[down]){dist[down]=d;queue[tail++]=down}
   }
   return {dist,tail}
  }
  if(flood([root],n).tail!==n)return
  function entrances(o){
   const result=[]
   const top=cell(o.x,o.y),bottom=top+stride*o.h
   for(let i=top;i<top+o.w;i++){
    if(street[i-stride])result.push(i-stride)
    if(street[i+stride*o.h])result.push(i+stride*o.h)
   }
   for(let i=top;i<bottom;i+=stride){
    if(street[i-1])result.push(i-1)
    if(street[i+o.w])result.push(i+o.w)
   }
   return result
  }
  function source(o,adj=entrances(o)){
   if(!catalog.has(o.id)){
    const scopes=layers(B[o.id],base.tech,base.coverage)
    catalog.set(o.id,scopes.map(l=>({...l,fx:l.fx.filter(f=>allowed.some(id=>f.targets.includes(id)))})).filter(l=>l.fx.length))
   }
   const scopes=catalog.get(o.id)
   return scopes.map(({r,road,fx})=>{
    if(!road){
     const x=o.x+o.w/2,y=o.y+o.h/2,limit=(r+1e-6)**2
     return {fx,reaches:home=>(home.x+home.w/2-x)**2+(home.y+home.h/2-y)**2<=limit}
    }
    const depth=Math.floor((r*3+1e-6)/cost),key=depth+':'+adj.join(',')
    let field=fields.get(key)
    if(!field){
     field=flood(adj,depth).dist
     // Bound retained distance fields, even if a long run keeps one road grid.
     if(fields.size>=48)fields.delete(fields.keys().next().value)
     fields.set(key,field)
    }
    return {fx,reaches:(_,edges)=>{
     for(const i of edges)if(field[i])return true
     return false
    }}
   })
  }
  return {source,entrances}
 }
 function network(plan){
  if(!dry||plan.roadCost!==base.roadCost||plan.coverage!==base.coverage||plan.tech!==base.tech||
   land&&(plan.gates!==land.gates||plan.marsh!==land.marsh||plan.channels!==land.channels))return
  if(!networks.has(plan.roads))networks.set(plan.roads,build(plan.roads))
  return networks.get(plan.roads)
 }
 function analyze(plan){
  const net=network(plan)
  if(!net)return
  const houses=[],sources=[],incoming=new Map(),edges=[],reached=new Map()
  for(const o of plan.items){
   const adj=net.entrances(o)
   if(!adj.length)return
   if(isHome(o)){
    houses.push(o);edges.push(adj);incoming.set(o,[])
   }else sources.push({d:B[o.id],o,scopes:net.source(o,adj)})
  }
  for(const s of sources)for(const layer of s.scopes){
   for(let i=0;i<houses.length;i++){
    const home=houses[i]
    if(!layer.reaches(home,edges[i]))continue
    if(allowed.length>1){
     if(!reached.has(home))reached.set(home,[])
     reached.get(home).push({s,layer})
    }
    const applied=allowed.length>1?layer.fx.filter(f=>f.targets.includes(home.id)):layer.fx
    if(applied.length)incoming.get(home).push({s,applied})
   }
  }
  return {houses,sources,incoming,reached,state:{blocked:new Set(),checks:{passed:true}}}
 }
 return {analyze,network,water}
}
