import {isHome,seedClass} from './tiers.mjs'
import {supports} from '../rules/catalog.mjs'
// Construction only. Each trial creates fresh items and roads.
import {xy} from '../engine.mjs'
import {initMarsh} from '../drainage.mjs'
import {residenceBase} from './city.mjs'
import {tryBonuses,partialStart} from './selection.mjs'
import {guards} from './objective.mjs'
import {add,empty,gain} from './effects.mjs'

// A trial uses every requested type. In automatic mode the entire eligible
// catalog competes for the user's goals. Vary compactness versus raw output.
function choose(q,pool,trial,random){
 const chosen=[],base=add(empty(),residenceBase(q))
 const include=b=>{chosen.push(b);add(base,b.attrs)}
 for(const id of q.required)include(pool.find(b=>b.d.id===id))
 function pick(utility,index){
  const options=[]
  for(const b of pool){
   if(chosen.includes(b))continue
   const value=utility(b.attrs)
   if(value<=0)continue
   const area=b.d.w*b.d.h,weight=[.8,.55,.95,.3][trial%4]
   options.push({b,value:value*(1+b.d.range/70)/Math.pow(area,weight)})
  }
  options.sort((a,b)=>b.value-a.value||a.b.d.id-b.b.d.id)
  const n=Math.min(4,options.length)
  if(n)include(options[random?Math.floor(random()**2*n):index%n].b)
 }
 if(tryBonuses(q,trial)){
  const n=q.priorities.length
  for(let i=0;i<n;i++)pick(a=>gain(a,q.priorities[i]),(trial+i*3)%5)
  // Also test a mix that can add population while meeting the chosen goals.
  if(trial%3===2&&!q.priorities.includes('Labor'))pick(a=>a.Population,trial%3)
 }
 const needed=guards.filter(k=>!q.allowNegative.includes(k)&&(!partialStart(q,trial)||!(residenceBase(q)[k]>0)))
 for(let i=0;i<pool.length&&needed.some(k=>base[k]<=0);i++){
  const count=chosen.length
  pick(a=>needed.reduce((sum,k)=>sum+Math.min(Math.max(0,1-base[k]),a[k]),0),i===0&&trial%3===1?1:0)
  if(chosen.length===count)break
 }
 // Additional copies can extend reach but never stack the same buff at a home.
 if(trial%6===5&&chosen.length)chosen.push(chosen[trial%chosen.length])
 return supports(q,chosen.map(b=>b.d),pool)
}

// Lay out a central avenue and an intersecting spine, then fill double rows
// of 3x3 homes. Alternating the axes tests both orientations of rectangular lots.
function pack(q,buildings,trial,base,random){
 const flip=!!(trial%2),w=flip?q.height:q.width,h=flip?q.width:q.height
 const spine=random?Math.floor(random()*w):trial%4<2?Math.floor(w/2):0
 const mid=random?Math.floor(h*(.25+random()*.5)):Math.max(1,Math.min(h-2,Math.floor((h-1)/2)+[0,1,-1,3,-3][Math.floor(trial/2)%5]))
 const grid=new Uint8Array(w*h),items=[],roads={}
 function road(x,y){
  if(grid[y*w+x]===1)return false
  grid[y*w+x]=2
  roads[flip?xy(y,x):xy(x,y)]=base.road
  return true
 }
 function free(x,y,u,v){
  if(x<0||y<0||x+u>w||y+v>h)return false
  for(let j=y;j<y+v;j++)for(let i=x;i<x+u;i++)if(grid[j*w+i])return false
  return true
 }
 function place(id,x,y,u,v){
  for(let j=y;j<y+v;j++)grid.fill(1,j*w+x,j*w+x+u)
  items.push(flip?{id,x:y,y:x,w:v,h:u}:{id,x,y,w:u,h:v})
 }
 for(let y=0;y<h;y++)road(spine,y)
 for(let x=0;x<w;x++)road(x,mid)
 const lanes=[mid]
 const ordered=buildings.slice()
 if(random){
  for(let i=ordered.length-1;i>0;i--){
   const j=Math.floor(random()*(i+1))
   ;[ordered[i],ordered[j]]=[ordered[j],ordered[i]]
  }
 }else if(trial%3===0)ordered.sort((a,b)=>b.w*b.h-a.w*a.h)
 else if(trial%3===1)ordered.reverse()
 for(const d of ordered){
  let best=null
  function search(row){
   for(const [u,v] of [[d.w,d.h],[d.h,d.w]])for(const y of [row-v,row+1]){
    for(let x=0;x+u<=w;x++){
     const cost=Math.abs(x+u/2-w/2)+Math.abs(y+v/2-h/2)+v*(trial%4===3?-.15:.18)
     if((!best||cost<best.cost)&&free(x,y,u,v))best={x,y,u,v,cost,row}
    }
   }
  }
  for(const row of lanes)search(row)
  if(!best){
   for(let y=0;y<h;y++){
    if(!grid.subarray(y*w,(y+1)*w).includes(1)&&!lanes.includes(y))search(y)
   }
   if(!best)return
   const lane=best.row
   for(let x=0;x<w;x++)road(x,lane)
   lanes.push(lane)
  }
  place(d.id,best.x,best.y,best.u,best.v)
 }
 for(const step of [-1,1])for(let y=mid+7*step;y>=0&&y<h;y+=7*step){
  for(const dir of [-1,1])for(let x=spine+dir;x>=0&&x<w;x+=dir)if(!road(x,y))break
 }
 function access(x,y){
  for(let i=0;i<3;i++){
   if((y>0&&grid[(y-1)*w+x+i]===2)||(y+3<h&&grid[(y+3)*w+x+i]===2)||
     (x>0&&grid[(y+i)*w+x-1]===2)||(x+3<w&&grid[(y+i)*w+x+3]===2))return true
  }
  return false
 }
 for(let j=0;j<=h-3;j++)for(let i=0;i<=w-3;i++){
  const x=trial%3===1?w-3-i:i,y=trial%4>=2?h-3-j:j
  if(free(x,y,3,3)&&access(x,y))place(q.home,x,y,3,3)
 }
 return {region:q.region,items,roads,tech:base.tech,coverage:base.coverage,roadCost:base.roadCost,
  operational:true,scopeVersion:2,objective:q,name:base.name}
}
// Identical blocks line up on both road axes. Re-evaluate the entire lot
// after tiling so that cross-boundary penalties and duplicate buffs count correctly.
function buildTrial(q,buildings,t,base,random){
 const span=random?22+Math.floor(random()*32):[Infinity,32,40,28][Math.floor(t/2)%4]
 const nx=Math.max(1,Math.round(q.width/span)),ny=Math.max(1,Math.round(q.height/span))
 if(nx*ny===1)return pack(q,buildings,t,base,random)
 const width=Math.floor(q.width/nx),height=Math.floor(q.height/ny)
 const block=pack({...q,width,height},buildings,t,base,random)
 if(!block)return
 const items=[],roads={}
 for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
  for(const o of block.items)items.push({...o,x:o.x+i*width,y:o.y+j*height})
  for(const [key,name] of Object.entries(block.roads)){
   const [x,y]=key.split(',').map(Number)
   roads[xy(x+i*width,y+j*height)]=name
  }
 }
 return {...block,items,roads,objective:q}
}


export function generateTrial(q,pool,t,base,random){
 const plan=buildTrial(q,choose(seedClass(q,t,pool),pool,t,random),t,base,random)
 if(plan)initMarsh(plan)
 return plan
}

// Explore one change near the incumbent. Preserve its connected roads, lift
// one source, then repair the surrounding residential gaps. The runner decides
// whether to keep this neighbor using actual coverage, never distance to center.
export function neighbor(plan,q,pool,random,lockRoster=false){
 const {width:w,height:h}=q
 const pick=a=>a[Math.floor(random()*a.length)]
 const sources=plan.items.filter(o=>!isHome(o))
 const homes=plan.items.filter(o=>isHome(o))
 if(!sources.length)return
 const original=pick(sources)
 const ops=random()
 const automatic=!lockRoster&&!q.required.length
 const optional=pool.filter(b=>q.priorities.some(k=>gain(b.attrs,k)>0)||b.attrs.Population>0)
 const insert=automatic&&ops<.24&&optional.length
 const replace=automatic&&ops>=.24&&ops<.46&&optional.length
 const target=replace||insert?pick(optional).d:original
 const retain=sources.filter(o=>insert||o!==original)
 const grid=new Uint8Array(w*h)
 const roadCells=[]
 for(const key in plan.roads){
  const [x,y]=key.split(',').map(Number)
  roadCells.push([x,y]);grid[y*w+x]=2
 }
 function mark({x,y,w:u,h:v}){
  for(let j=y;j<y+v;j++)grid.fill(1,j*w+x,j*w+x+u)
 }
 function free(x,y,u,v){
  if(x<0||y<0||x+u>w||y+v>h)return false
  for(let j=y;j<y+v;j++)for(let i=x;i<x+u;i++)if(grid[j*w+i])return false
  return true
 }
 function linked(x,y,u,v){
  for(let i=x;i<x+u;i++)if(grid[(y-1)*w+i]===2||grid[(y+v)*w+i]===2)return true
  for(let j=y;j<y+v;j++)if((x>0&&grid[j*w+x-1]===2)||(x+u<w&&grid[j*w+x+u]===2))return true
  return false
 }
 retain.forEach(mark)
 let moved
 for(let i=0;i<80&&!moved;i++){
  const [u,v]=random()<.5?[target.w,target.h]:[target.h,target.w]
  let x,y
  if(!insert&&i<25){
   x=original.x+Math.floor(random()*9)-4
   y=original.y+Math.floor(random()*9)-4
  }else{
   const [rx,ry]=pick(roadCells)
   if(random()<.5){
    x=rx-Math.floor(random()*u);y=ry+(random()<.5?1:-v)
   }else{
    y=ry-Math.floor(random()*v);x=rx+(random()<.5?1:-u)
   }
  }
  if(!insert&&x===original.x&&y===original.y&&u===original.w&&target.id===original.id)continue
  if(free(x,y,u,v)&&linked(x,y,u,v))moved={id:target.id,x,y,w:u,h:v}
 }
 if(!moved)return
 mark(moved)
 const items=[...retain,moved]
 const rebuild=random()<.25
 if(!rebuild)for(const o of homes)if(free(o.x,o.y,3,3)){mark(o);items.push(o)}
 const reverseX=random()<.5,reverseY=random()<.5
 for(let j=0;j<=h-3;j++)for(let i=0;i<=w-3;i++){
  const x=reverseX?w-3-i:i,y=reverseY?h-3-j:j
  if(free(x,y,3,3)&&linked(x,y,3,3)){
   const home={id:q.home,x,y,w:3,h:3}
   mark(home);items.push(home)
  }
 }
 return {...plan,items}
}
