import {isHome} from '../search/tiers.mjs'
// Synthetic Albion test lots, not an island-map importer. The western edge is
// assumed to have sluice slots. Roads may cross channels, buildings may not.
import {xy,edge,components} from '../engine.mjs'
import {gate,unlock,upgrade} from '../drainage.mjs'
import {openNetwork} from '../research/network.mjs'

export function makeTerrain(q,terrain,tech,road){
 if(terrain==='dry')return null
 if(q.region!=='Celtic'||!['marsh','border'].includes(terrain))throw Error('Albion drainage')
 if(!tech.includes(unlock))throw Error('Marsh Drainage')
 const {width:w,height:h}=q,limit=tech.includes(upgrade)?155:75
 const end=terrain==='border'?Math.floor(w/2):w
 const marsh={},channels={},gates=[]
 for(let y=0;y<h;y++)for(let x=0;x<end;x++)marsh[xy(x,y)]=true
 // The farthest tile at the head of the gate is at most sqrt(7²+3²) away.
 // A second gate at the opposite edge shares long channels at base capacity.
 const bands=Math.ceil(h/15),double=end-3>limit
 for(let row=0;row<bands;row++){
  const y=Math.floor((row+.5)*h/bands)
  gates.push(gate(0,y-1))
  if(double)gates.push(gate(end-3,y-1))
  for(let x=3;x<end-(double?3:0);x++){
   channels[xy(x,y)]=true
  }
 }
 return projectTerrain(q,{marsh,channels,gates},road,terrain==='border')
}

// Pipeline stages share the exact gate, marsh and channel map, including
// imported terrain that does not match either synthetic preset.
export function projectTerrain(q,{marsh={},channels={},gates=[]},road,border){
 const {width:w,height:h}=q,reserved=new Uint8Array(w*h)
 for(const k of Object.keys(channels)){
  const [x,y]=k.split(',').map(Number)
  reserved[y*w+x]=1
 }
 const gateCells=[]
 for(const g of gates)for(let j=g.y;j<g.y+3;j++)for(let i=g.x;i<g.x+3;i++){
  gateCells.push(xy(i,j))
  reserved[j*w+i]=1
 }
 const fits=(grid,{x,y,w:width,h:height})=>{
  if(x<0||y<0||x+width>w||y+height>h)return false
  for(let j=y;j<y+height;j++)for(let i=x;i<x+width;i++)if(grid[j*w+i])return false
  return true
 }
 const mark=(grid,o)=>{for(let j=o.y;j<o.y+o.h;j++)grid.fill(1,j*w+o.x,j*w+o.x+o.w)}
 const connected=new WeakSet()
 function project(plan){
  // Accepted street objects are immutable. Clone before moving any road.
  let roads=plan.roads
  if(gateCells.some(k=>roads[k])){
   roads={...roads}
   for(const k of gateCells)delete roads[k]
  }
  const grid=reserved.slice(),sites=[],waiting=[]
  for(const o of plan.items)if(!isHome(o)){
   if(fits(grid,o)){mark(grid,o);sites.push(o)}
   else waiting.push(o)
  }
  // Move obstructed facilities to the nearest free footprint. Preserve every
  // facility type. Rebuild access when the existing streets no longer work.
  for(const o of waiting.sort((a,b)=>b.w*b.h-a.w*a.h)){
   let best,cost=Infinity
   for(const [a,b] of [[o.w,o.h],[o.h,o.w]]){
    for(let y=0;y<=h-b;y++)for(let x=0;x<=w-a;x++){
     const dist=Math.abs(o.x-x)+Math.abs(o.y-y)
     if(dist>=cost)continue
     const v={x,y,w:a,h:b,id:o.id}
     if(fits(grid,v)){best=v;cost=dist}
    }
   }
   if(!best)return
   mark(grid,best);sites.push(best)
   if(roads===plan.roads)roads={...roads}
   for(let j=best.y;j<best.y+best.h;j++)for(let i=best.x;i<best.x+best.w;i++)delete roads[xy(i,j)]
  }
  const homes=plan.items.filter(o=>isHome(o)&&fits(grid,o))
  const access=o=>edge(o).some(k=>roads[k])
  const base={...plan,gates,channels,marsh}
  if(sites.every(access)&&(connected.has(roads)||components(roads).count===1)){
   connected.add(roads)
   return {...base,items:sites.concat(homes.filter(access)),roads}
  }
  const network=openNetwork(q,sites.concat(gates),homes,road)
  if(network)return {...base,items:network.items.filter(o=>o.id!==9035),roads:network.roads}
 }
 function meets(layout){
  return !border||spansBorder(layout,marsh)
 }
 return {project,meets,marsh,channels,gates}
}

export function spansBorder(layout,marsh=layout.marsh){
 if(!marsh)return false
 function contains(o,wet){
  if(!isHome(o))return false
  for(let j=o.y;j<o.y+o.h;j++)for(let i=o.x;i<o.x+o.w;i++)if(!!marsh[xy(i,j)]!==wet)return false
  return true
 }
 return layout.items.some(o=>contains(o,true))&&layout.items.some(o=>contains(o,false))
}
