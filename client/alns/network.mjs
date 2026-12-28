import {isHome} from '../search/tiers.mjs'
import {location,intakes} from '../rules/catalog.mjs'
// Rebuild the local road network and relocate a facility without changing
// the roster. Each proposal is atomic, including all temporarily lost homes.
import {xy,edge,components} from '../engine.mjs'
import {cells,near,connector,hasAccess,house,replace,RESERVED,STREET} from './grid.mjs'
import {binaryPack} from './integer.mjs'

const neighbors=k=>near(k.split(',').map(Number)).map(p=>p.join(','))
const area=o=>o.w*o.h

function shifts(o,radius,rotate){
 const out=[]
 for(const [w,h] of rotate&&o.w!==o.h?[[o.w,o.h],[o.h,o.w]]:[[o.w,o.h]]){
  for(let d=0;d<=radius;d++)for(let dy=-d;dy<=d;dy++){
   const u=d-Math.abs(dy)
   for(const dx of u?[-u,u]:[0])if(dx||dy||w!==o.w)out.push({...o,x:o.x+dx,y:o.y+dy,w,h})
  }
 }
 return out
}

// For a pocket against a facility, try a small translation first. Prefer
// through streets if both ends reach the surrounding network.
function openDoor(ctx,visit){
 const {plan,gaps,grid:g,road,analysis}=ctx
 const pairs=gaps.filter(t=>!t.open&&t.slots.length&&t.sites.length).flatMap(gap=>
  gap.sites.map(site=>({gap,site}))).sort((a,b)=>area(a.site)-area(b.site))
 if(!pairs.length)return
 const options=[]
 for(const {gap,site} of pairs.slice(0,12)){
  if(intakes.has(site.id)||location(site.id))continue
  const old=cells(site)
  if(old.some(k=>analysis.state.water?.wet(k)))continue
  const origin=new Set(old)
  const freed=new Set([...old,...gap.patch.map(i=>g.keys[i])])
  for(const t of old)for(const k of neighbors(t))if(g.grid[g.parse(k)]===0)freed.add(k)
  for(const moved of shifts(site,2,true)){
   const next=cells(moved)
   if(next.some(k=>!origin.has(k)&&g.grid[g.parse(k)]!==0))continue
   const blocked=new Set(next)
   const space=new Set([...freed].filter(k=>!blocked.has(k)))
   const link=connector(space,plan.roads)
   for(const h of gap.slots.slice(0,6)){
    const occupied=new Set(cells(h))
    if([...occupied].some(k=>blocked.has(k)))continue
    const path=link(occupied,[edge(h),edge(moved)])
    if(!path)continue
    const links=new Set(path)
    for(const k of path)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
     const [x,y]=k.split(',').map(Number),extra=[]
     for(let n=1;n<=6;n++){
      const t=xy(x+dx*n,y+dy*n)
      if(plan.roads[t]){for(const a of extra)links.add(a);break}
      if(!space.has(t)||occupied.has(t))break
      extra.push(t)
     }
    }
    options.push({site,moved,h,streets:visit%2?path:links})
    break
   }
   if(options.length>=8)break
  }
  if(options.length>=8)break
 }
 if(!options.length)return
 const {site,moved,h,streets}=options[visit%options.length]
 return replace(plan,new Set([site]),[moved,h],streets,road)
}

// Join all surviving street components through the released patch. A missing
// external connection rejects this proposal rather than stranding buildings.
function join(roads,available,road){
 const {ids,count}=components(roads)
 if(!count)return false
 if(count===1)return true
 const roots=[]
 for(const k of available)for(const t of neighbors(k))if(ids.has(t))roots.push([k,ids.get(t)])
 const joined=new Set([1])
 while(joined.size<count){
  const prev=new Map(),queue=[]
  function add(k,parent){
   if(available.has(k)&&!prev.has(k)){prev.set(k,parent);queue.push(k)}
  }
  for(const [k,id] of roots)if(joined.has(id))add(k,null)
  let end
  for(const k of queue){
   for(const t of neighbors(k)){
    const id=ids.get(t)
    if(id&&!joined.has(id)){end=k;joined.add(id);break}
    if(!id)add(t,k)
   }
   if(end)break
  }
  if(!end)return false
  for(let k=end;k!==null;k=prev.get(k)){
   roads[k]??=road
   roots.push([k,1])
  }
 }
 return true
}

function rebuild(ctx,visit,expired,rng){
 const {plan,grid:g,gaps,road,q,analysis}=ctx
 const gap=gaps.length?gaps[visit%Math.min(gaps.length,10)]:null
 const choice=list=>list[Math.floor(rng()*list.length)]
 const target=gap&&visit%3!==2?choice(gap.patch):g.parse(choice(Object.keys(plan.roads)))
 const x=target%g.w,y=Math.floor(target/g.w)
 const radius=4+visit%5
 const remove=new Set(),land=new Set(),cut=[],add=[]
 const clear=k=>!plan.channels?.[k]&&!analysis.state.water?.wet(k)
 for(let i=Math.max(0,x-radius);i<=Math.min(x+radius,g.w-1);i++)
  for(let j=Math.max(0,y-radius);j<=Math.min(y+radius,g.h-1);j++){
   const v=g.at(i,j),k=xy(i,j)
   if(v===RESERVED||!clear(k))continue
   if(v>0){
    const o=plan.items[v-1]
    if(isHome(o))remove.add(o)
   }else{
    if(v===STREET)cut.push(k)
    land.add(k)
   }
  }
 for(const o of remove)for(const k of cells(o))land.add(k)
 if(gap?.sites.length&&visit%3!==2){
  const site=choice(gap.sites),old=cells(site)
  if(!intakes.has(site.id)&&!location(site.id)&&old.every(clear)){
   const free=new Set([...land,...old])
   const moves=shifts(site,3,true).filter(o=>cells(o).every(k=>free.has(k)))
   if(moves.length){
    const moved=choice(moves)
    remove.add(site);add.push(moved)
    for(const t of old)land.add(t)
    for(const t of cells(moved))land.delete(t)
   }
  }
 }
 const trial=replace(plan,remove,add,[],road,cut)
 const {roads}=trial
 if(!join(roads,land,road))return
 for(const k of land)if(roads[k])land.delete(k)
 const doors=trial.items.filter(o=>!hasAccess(o,roads)).map(edge)
 const paths=connector(land,roads)(new Set(),doors)
 if(!paths)return
 for(const k of paths){roads[k]=road;land.delete(k)}
 if(expired())return
 // Refill broad blocks in two stages. Pack pairs of frontages along new
 // side streets first, then use the binary solver on the irregular residue.
 if(land.size>110){
  const swap=rng()<.5,offset=Math.floor(rng()*7)
  const rows=new Map()
  for(const k of land){
   const [i,j]=k.split(',').map(Number)
   const u=swap?j:i,v=swap?i:j
   if((u+offset)%7===0){if(!rows.has(u))rows.set(u,[]);rows.get(u).push(v)}
  }
  for(const [u,row] of rows){
   const key=v=>swap?xy(v,u):xy(u,v)
   for(const step of [1,-1]){
    for(const v of row.sort((a,b)=>step*(a-b))){
     if(land.has(key(v))&&roads[key(v-step)]){roads[key(v)]=road;land.delete(key(v))}
    }
   }
  }
  const order=[...land]
  if(rng()<.5)order.reverse()
  for(const k of order){
   if(!land.has(k))continue
   const o=house(q.home,...k.split(',').map(Number)),a=cells(o)
   if(a.every(t=>land.has(t))&&hasAccess(o,roads)){
    trial.items.push(o)
    for(const t of a)land.delete(t)
   }
  }
 }
 if(land.size>=9&&land.size<=125){
  const pack=binaryPack(land,roads,q.home,{limit:1200,reverse:visit%2,expired})
  trial.items.push(...pack.add)
  for(const k of pack.streets)roads[k]=road
 }
 return trial
}
export function networkRepair(ctx,visit,expired,rng){
 if(visit%3===0){
  const small=openDoor(ctx,visit/3)
  if(small)return small
 }
 return rebuild(ctx,visit,expired,rng)
}
