import {xy,edge,components} from './engine.mjs'
// From the provided assets.xml. Marsh IrrigationConfig uses EulerDist and Source_Canal 8/8.
// Sluice 9035 capacity 75. Research 28273 grants effect 29207 / buff 29210 (+80).
export const unlock='Marsh Drainage',upgrade='Raising Sluices',reach=8
export const gate=(x,y)=>({x,y,w:3,h:3,id:9035})
export const inside=(o,x,y)=>x>=o.x&&x<o.x+o.w&&y>=o.y&&y<o.y+o.h
export const coords=k=>k.split(',').map(Number)
export const isDrainTool=m=>['marsh','solid','gate','channel','removeDrain'].includes(m)
export const hints={marsh:'Drag a rectangle to mark marsh',solid:'Drag to restore solid ground · Remove channels first',gate:'Place a 3 × 3 gate at a shoreline slot',channel:'Drag through marsh from a gate edge',removeDrain:'Drag to remove channels or gates · Roads stay in place'}
export function initMarsh(p){
 if(p.region!=='Celtic')return
 p.marsh??={};p.channels??={};p.gates??=[]
}
export function changeResearch(p,name,checked){
 const active=new Set(p.tech)
 if(checked){active.add(name);if(name===upgrade)active.add(unlock)}
 else{active.delete(name);if(name===unlock)active.delete(upgrade)}
 p.tech=[...active]
}
const neighbours=(x,y)=>[xy(x-1,y),xy(x+1,y),xy(x,y-1),xy(x,y+1)]
const offsets=[]
for(let y=-reach;y<=reach;y++)for(let x=-reach;x<=reach;x++)if(x*x+y*y<=reach*reach)offsets.push([x,y])
export function drainage(p){
 if(p.region!=='Celtic')return null
 const {marsh,channels,gates}=p,enabled=p.tech.includes(unlock),limit=enabled?(p.tech.includes(upgrade)?155:75):0
 const occupied=new Map(),graph={...channels},active=new Set(),dry=new Set(),networks=new Map()
 for(const g of gates)for(let x=g.x;x<g.x+3;x++)for(let y=g.y;y<g.y+3;y++){
  const k=xy(x,y);occupied.set(k,g);graph[k]=true
 }
 const {ids}=components(graph)
 for(const [k,id] of ids){
  if(!networks.has(id))networks.set(id,{gates:[],tiles:0,capacity:0,used:0})
  if(channels[k])networks.get(id).tiles++
 }
 for(const g of gates){
  const net=networks.get(ids.get(xy(g.x,g.y)))
  net.gates.push(g);net.capacity+=limit
 }
 let disconnected=0,excess=0
 for(const net of networks.values()){
  if(!net.gates.length){disconnected+=net.tiles;continue}
  if(!enabled)continue
  excess+=Math.max(0,net.tiles-net.capacity)
  // Multi-source breadth-first fill. Ties follow gate coordinates and a fixed edge order.
  const queue=[],seen=new Set()
  function add(k){if(channels[k]&&!seen.has(k)){seen.add(k);queue.push(k)}}
  for(const g of net.gates.sort((a,b)=>a.x-b.x||a.y-b.y))edge(g).forEach(add)
  for(let i=0;i<queue.length&&net.used<net.capacity;i++){
   const k=queue[i],[x,y]=coords(k)
   active.add(k);net.used++
   neighbours(x,y).forEach(add)
   for(const [dx,dy] of offsets){
    const key=xy(x+dx,y+dy)
    if(marsh[key]&&!channels[key]&&!occupied.has(key))dry.add(key)
   }
  }
 }
 const wet=k=>!!marsh[k]&&!dry.has(k)&&!channels[k]&&!occupied.has(k)
 const wetCount=Object.keys(marsh).filter(wet).length
 const atRisk=new Set(p.items.filter(o=>flooded(o,wet)))
 return {active,dry,occupied,ids,networks,enabled,limit,disconnected,excess,wet,wetCount,atRisk,
  capacity:gates.length*limit,total:Object.keys(channels).length}
}
// Wet-ground warnings are for ordinary buildings. Marsh production and dual-terrain buildings
// need their own placement rules (shoreline, fields or research), outside this terrain check.
const special=new Set([31759,5299,5847,5851,7055,5477,5609,6586,30769,30770,30771])
export function flooded(o,wet){
 if(special.has(o.id)||o.id===9035)return false
 for(let i=0;i<o.w;i++)for(let j=0;j<o.h;j++)if(wet(xy(o.x+i,o.y+j)))return true
 return false
}
export function readTerrain(raw,plan){
 initMarsh(plan)
 if(plan.region!=='Celtic')return
 for(const field of ['marsh','channels']){
  const keys=Object.keys(raw[field]??{})
  if(keys.length>60000)throw Error()
  for(const k of keys){
   if(!/^-?\d{1,5},-?\d{1,5}$/.test(k)||xy(...coords(k))!==k||raw[field][k]!==true)throw Error()
   if(field==='channels'&&!plan.marsh[k])throw Error()
   plan[field][k]=true
  }
 }
 if(!Array.isArray(raw.gates??[])||(raw.gates?.length??0)>500)throw Error()
 const taken=new Set()
 for(const {x,y} of raw.gates??[]){
  if(![x,y].every(i=>Number.isInteger(i)&&Math.abs(i)<100000))throw Error()
  for(let i=x;i<x+3;i++)for(let j=y;j<y+3;j++){
   const k=xy(i,j)
   if(plan.roads[k]||plan.channels[k]||taken.has(k))throw Error()
   taken.add(k)
  }
  plan.gates.push(gate(x,y))
 }
}
export function albionSample(){
 const p={region:'Celtic',name:'Fenwater · Albion',items:[],roads:{},tech:[unlock],gates:[gate(-24,-1)],marsh:{},channels:{}}
 for(let x=-21;x<=21;x++){
  for(let y=-11;y<=11;y++)p.marsh[xy(x,y)]=true
  if(x<=16)p.channels[xy(x,0)]=true
  for(const y of [-4,4])if(x>=-19&&x<=16)p.roads[xy(x,y)]='Paved Road'
 }
 for(let y=-7;y<=7;y++)for(let x of [-19,-6,7,16])p.roads[xy(x,y)]='Paved Road'
 for(const x of [-18,-15,-12,-9,-5,-2,1,4,8,11])for(const y of [-7,-3,1,5]){
  if(x>=8&&y<0)continue
  p.items.push({id:y<0?6475:6414,x,y,w:3,h:3})
 }
 p.items.push({id:5570,x:9,y:-8,w:5,h:4})
 return p
}
export function streets(p,state){
 if(!state)return p.roads
 const roads={...p.roads}
 for(const k in roads)if(state.wet(k))roads[k]='Marsh Walkway'
 return roads
}
