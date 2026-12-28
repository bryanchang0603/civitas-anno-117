// Based on Taludas' data_manager.py and canvas_widget.py, revision fddaff6 (MIT).
export const xy=(x,y)=>x+','+y, center=o=>[o.x+o.w/2,o.y+o.h/2], distance=(a,b)=>Math.hypot(...center(a).map((x,i)=>x-center(b)[i]))
export function spec(d,active){
 const t=d.tech.filter(t=>active.includes(t.name))
 return {r:d.range*(100+t.reduce((s,x)=>s+x.pct,0))/100,fx:[...d.effects,...t.flatMap(t=>t.effects.map(f=>({...f,tech:t.name})))]}
}
export function edge(o){
 let a=[]
 for(let x=o.x;x<o.x+o.w;x++)a.push(xy(x,o.y-1),xy(x,o.y+o.h))
 for(let y=o.y;y<o.y+o.h;y++)a.push(xy(o.x-1,y),xy(o.x+o.w,y))
 return a
}
export function routes(o,roads,r,roadCost="weighted",origins=edge(o)){
 const costs=new Map(),slots=[]
 function visit(k,c){
  if(!roads[k])return
  let n=c+tileCost(roads[k],roadCost)
  if(n>r*3+1e-6||n>=(costs.get(k)??Infinity))return
  costs.set(k,n);(slots[n]??=[]).push(k)
 }
 for(let k of origins)visit(k,0)
 for(let i=0;i<slots.length;i++)for(let key of slots[i]||[]){
  if(costs.get(key)!==i)continue
  let [x,y]=key.split(',').map(Number)
  for(let k of [xy(x-1,y),xy(x+1,y),xy(x,y-1),xy(x,y+1)])visit(k,i)
 }
 return costs
}
// Exceptions where the configured effect scope differs from the building range.
const overrides={"152990": {"145396": ["Radius", 26]}, "152991": {"145396": ["Radius", 30]}, "152992": {"145396": ["Radius", 34]}, "153380": {"82057": ["StreetDistance", 22]}, "153381": {"82151": ["StreetDistance", 34]}, "153382": {"82155": ["StreetDistance", 30]}, "15519": {"82057": ["StreetDistance", 22]}, "15833": {"82151": ["StreetDistance", 34]}, "15834": {"82155": ["StreetDistance", 30]}, "15946": {"82057": ["StreetDistance", 22]}, "15947": {"82151": ["StreetDistance", 34]}, "15948": {"82155": ["StreetDistance", 30]}, "182854": {"182896": ["StreetDistance", 36]}, "30754": {"145396": ["Radius", 26]}, "30762": {"145396": ["Radius", 30]}, "30765": {"145396": ["Radius", 34]}, "30769": {"145396": ["Radius", 26]}, "30770": {"145396": ["Radius", 30]}, "30771": {"145396": ["Radius", 34]}, "31032": {"99077": ["StreetDistance", 40]}, "31050": {"99077": ["StreetDistance", 36]}}
export function layers(d,active,mode='radius'){
 const {r,fx}=spec(d,active),groups=new Map()
 for(const f of fx){
  const change=overrides[d.id]?.[f.id]
  const [scope,limit]=change||[d.scope,r]
  const estimate=scope==='Radius'&&d.group==='Production'&&mode==='road'
  const road=scope==='StreetDistance'||estimate
  const key=(estimate?'e':road?'s':'r')+limit
  if(!groups.has(key))groups.set(key,{r:limit,road,estimate,fx:[],fallback:!!change&&[15519,15946,153380,31050].includes(d.id)})
  groups.get(key).fx.push(f)
 }
 return [...groups.values()]
}
export function components(roads){
 const ids=new Map()
 let id=0
 for(const key in roads){
  if(ids.has(key))continue
  let stack=[key];ids.set(key,++id)
  while(stack.length){
   let [x,y]=stack.pop().split(',').map(Number)
   for(const k of [xy(x-1,y),xy(x+1,y),xy(x,y-1),xy(x,y+1)]){
    if(roads[k]&&!ids.has(k)){ids.set(k,id);stack.push(k)}
   }
  }
 }
 return {ids,count:id}
}
// Integer thirds avoid floating point errors at the inclusive range boundary.
function tileCost(name,model){return model==='uniform'?3:3/speed(name)}

// Reconstruct one shortest path from the distance field, including both edge tiles.
// Ties follow the fixed perimeter order, then west, east, north, south.
export function traceRoute(layer,tiles,roads,roadCost){
 const costs=layer.streets,path=[],materials={}
 if(!costs)return null
 let key,remaining=Infinity
 for(const k of tiles)if(costs.get(k)<remaining){key=k;remaining=costs.get(k)}
 if(!key)return null
 const distance=remaining/3
 while(remaining>0){
  path.push(key)
  const name=roads[key]
  materials[name]=(materials[name]||0)+1
  remaining-=tileCost(name,roadCost)
  if(!remaining)break
  const [x,y]=key.split(',').map(Number)
  key=[xy(x-1,y),xy(x+1,y),xy(x,y-1),xy(x,y+1)].find(k=>costs.get(k)===remaining)
  if(!key)throw Error('Inconsistent route costs')
 }
 return {path:path.reverse(),materials,distance}
}

export function analyze(plan,B,network,blocked=new Set(),collect=false){
 const mode=plan.coverage||'radius',net=network?.net??components(plan.roads)
 const adjacent=network?.adjacent??new Map(plan.items.map(o=>[o,edge(o).filter(k=>net.ids.has(k))]))
 const links=network?.links??new Map(plan.items.map(o=>[o,new Set(adjacent.get(o).map(k=>net.ids.get(k)))]))

 // During tier assignment retain the geometric reach before target filtering.
 // A service can supply a different effect (or none) to a lower class.
 const reached=collect?new Map():null
 const houses=plan.items.filter(o=>B[o.id].group==='Homes'),sources=[],types=new Map(),incoming=new Map(houses.map(o=>[o,[]]))
 for(const o of plan.items){
  const d=B[o.id]
  if(d.group==='Homes')continue
  const {r,fx}=spec(d,plan.tech),ranges=layers(d,plan.tech,mode)
  if(!blocked.has(o))for(let l of ranges)if(l.road)l.streets=routes(o,plan.roads,l.r,plan.roadCost)
  const hits=new Map(),s={o,d,r,fx,ranges,hits,blocked:blocked.has(o)}
  sources.push(s)
  if(!types.has(o.id))types.set(o.id,{d,list:[],hits:new Set()})
  let group=types.get(o.id); group.list.push(s)
  if(!fx.length||s.blocked)continue
  for(const layer of ranges)for(const h of houses){
   if(blocked.has(h))continue
   const {streets,r,fx}=layer
   if(!layer.road&&d.group==='Production'&&mode==='connected'&&![...links.get(h)].some(i=>links.get(o).has(i)))continue
   const dist=streets?Math.min(...adjacent.get(h).map(k=>(streets.get(k)??Infinity)/3)):distance(o,h)
   if(dist>r+1e-6)continue
   if(reached){
    if(!reached.has(h))reached.set(h,[])
    reached.get(h).push({s,layer})
   }
   let applied=fx.filter(f=>f.targets.includes(h.id))
   if(!applied.length)continue
   hits.set(h,[...(hits.get(h)||[]),...applied]);group.hits.add(h);incoming.get(h).push({s,applied,dist,layer})
  }
 }
 return {houses,sources,types,incoming,links,net,adjacent,reached}
}
export function sample(B){
 let p={name:'Aventine District',region:'Roman',tech:[],roads:{},items:[]}
 function place(id,x,y){let {w,h}=B[id];p.items.push({id,x,y,w,h})}
 // Small blocks along a paved Roman street grid.
 for(let y of [-14,-7,0,7,14])for(let x=-23;x<=23;x++)p.roads[xy(x,y)]='Paved Road'
 for(let x of [-23,-13,-6,1,8,14,23])for(let y=-14;y<=14;y++)p.roads[xy(x,y)]='Paved Road'
 place(3174,-5,-5);place(3187,8+1,-6);place(3199,15,1);place(4831,-12,1);place(3527,2,1)
 for(let [a,x] of [-22,-12,-5,2,9,15].entries())for(let [j,y] of [-13,-6,1,8].entries()){
  if(['2,1','4,1','5,2','1,2','3,2','0,0','5,3'].includes(a+','+j))continue
  const count=a===0?3:a===4?1:2
  for(let i=0;i<count;i++)for(let k=0;k<2;k++)place([3087,3141,3142,3141,3087,3145][(a+j*2+i%2)%6],x+3*i,y+k*3)
 }
 return p
}
// The game's Street.LogicisticSpeedFactor is 1 by default. Marble inherits paved.
export function speed(name){return name==='Paved Road'||name==='Marble Road'?1.5:1}
export function straight(x0,y0,x1,y1,stepX=1,stepY=1){
 const dx=x1-x0,dy=y1-y0,horizontal=Math.abs(dx)>=Math.abs(dy)
 const n=Math.floor(horizontal?Math.abs(dx)/stepX:Math.abs(dy)/stepY)
 return Array.from({length:Math.min(n+1,3000)},(_,i)=>horizontal?[x0+i*stepX*Math.sign(dx),y0]:[x0,y0+i*stepY*Math.sign(dy)])
}
