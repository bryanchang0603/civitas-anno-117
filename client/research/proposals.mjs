import {isHome,seedClass} from '../search/tiers.mjs'
import {supports} from '../rules/catalog.mjs'
// Proposal operators for annealing. No templates or incumbent from the original optimizer.
import {mayAdd,optionalBonuses,tryBonuses,partialStart} from '../search/selection.mjs'
import {guards} from '../search/objective.mjs'
import {gain,empty,add} from '../search/effects.mjs'
import {residenceBase} from '../search/city.mjs'
import {openNetwork} from './network.mjs'
import {initMarsh} from '../drainage.mjs'

const overlap=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h
const inside=(q,a)=>a.x>=0&&a.y>=0&&a.x+a.w<=q.width&&a.y+a.h<=q.height
const oriented=(d,x,y,turn)=>({id:d.id,x,y,w:turn?d.h:d.w,h:turn?d.w:d.h})
const home=(q,x,y)=>({id:q.home,x,y,w:3,h:3})

// A compact set-cover heuristic to seed the annealer. Estimate effects under
// full overlap only for choosing facilities. Real coverage is scored per house.
function roster(q,pool,rng,index,bonuses){
 const variant=index%3===2,base=residenceBase(q)
 const used=new Set(),selected=[],total=add(empty(),base)
 const unmet=new Set(!q.required.length&&bonuses?q.priorities:[])
 function take(b){
  used.add(b.d.id);selected.push(b.d);add(total,b.attrs)
  for(const k of unmet)if(gain(b.attrs,k)>0)unmet.delete(k)
 }
 for(const id of q.required)take(pool.find(b=>b.d.id===id))
 for(let pass=0;pass<pool.length;pass++){
  const unsafe=guards.filter(k=>!q.allowNegative.includes(k)&&total[k]<=0&&(!partialStart(q,index)||!(base[k]>0)))
  if(!unsafe.length&&!unmet.size)break
  let best=null,high=0
  for(const b of pool){
   if(used.has(b.d.id))continue
   let covered=0
   for(const k of unmet)if(gain(b.attrs,k)>0)covered+=1+Math.log1p(gain(b.attrs,k))/2
   for(const k of unsafe)covered+=Math.min(b.attrs[k],1-total[k])
   if(covered<=0)continue
   const {w,h,range}=b.d
   const quality=covered*Math.sqrt(1+range)/(w*h)**0.65*(variant?0.45+rng():1)
   if(quality>high){high=quality;best=b}
  }
  if(!best)break
  take(best)
 }
 return supports(q,selected,pool)
}

// Extra sources compete for scarce land. Prefer marginal output per tile,
// with distance as a tie-breaker. Different starts explore different densities.
function extras(q,pool,sites){
 const key=q.populationFirst?'Population':q.priorities[0]
 const placed=new Set(sites.map(s=>s.id))
 return pool.filter(b=>!placed.has(b.d.id)&&gain(b.attrs,key)>0)
  .map(b=>({d:b.d,value:gain(b.attrs,key)*(1+Math.min(50,b.d.range)/50)/(b.d.w*b.d.h)}))
  .sort((a,b)=>b.value-a.value)
}

function start(q,pool,rng,index){
 const bonuses=tryBonuses(q,index)
 const sources=roster(seedClass(q,index,pool),pool,rng,index,bonuses)
 const area=sources.reduce((s,d)=>s+d.w*d.h,0)
 if((!sources.length&&!optionalBonuses(q))||area+10>q.width*q.height)return
 // Repeat the service cluster on broad lots to allow finite ranges to cover distant homes.
 const span=[52,38,Infinity,44][index%4]
 const nx=Math.max(1,Math.round(q.width/span)),ny=Math.max(1,Math.round(q.height/span))
 if(bonuses&&index%4!==1){
  let spare=Math.min(150,q.width*q.height/(nx*ny)*[.14,.19,.09][index%3])-area
  for(const {d} of extras(q,pool,sources)){
   if(d.w*d.h>spare)continue
   sources.push(d);spare-=d.w*d.h
  }
 }
 const sites=[]
 if(index)for(let i=sources.length-1;i>0;i--){
  const j=Math.floor(rng()*(i+1));[sources[i],sources[j]]=[sources[j],sources[i]]
 }
 for(let a=0;a<nx;a++)for(let b=0;b<ny;b++){
  const cx=(a+.5)*q.width/nx,cy=(b+.5)*q.height/ny
  for(const d of sources){
   let found,quality=Infinity
   for(let t=0;t<90;t++){
    const turn=rng()<.5,w=turn?d.h:d.w,h=turn?d.w:d.h
    const range=2+t*.22
    const x=Math.round(cx-w/2+(rng()-.5)*range)
    const y=Math.round(cy-h/2+(rng()-.5)*range)
    const p=oriented(d,x,y,turn)
    const distance=Math.abs(x+w/2-cx)+Math.abs(y+h/2-cy)
    if(distance>=quality||!inside(q,p)||sites.some(s=>overlap(s,p)))continue
    const margin={x:x-1,y:y-1,w:w+2,h:h+2}
    const cost=distance+(sites.some(s=>overlap(s,margin))?2:0)
    if(cost<quality){quality=cost;found=p}
   }
   if(!found)return
   sites.push(found)
  }
 }
 return sites
}

// Pack 3x3 footprints in bands. Breaks are vacant space, not mandatory streets.
// Translations, rotations and local vacancies can completely change the network.
function pack(q,sites,rng,index){
 const flip=index%2===1,w=flip?q.height:q.width,h=flip?q.width:q.height
 const mid=Math.max(1,Math.min(Math.floor(w/3)-1,Math.round(w/6+(index?rng()*4-2:0))))
 const transverse=3*mid
 const homes=[]
 const stagger=index>1&&rng()<.4
 const fromEnd=rng()<.5
 for(let i=0;i+3<=h;i+=3){
  const y=fromEnd?h-3-i:i
  const gap=stagger&&rng()<.5?Math.max(3,Math.min(w-4,transverse+3*(rng()>.5?1:-1))):transverse
  for(let j=0;j+3<=w;j+=3){
   if(j===gap)j++
   if(j+3>w)break
   const x=index>1&&stagger?w-3-j:j
   const p=flip?home(q,y,x):home(q,x,y)
   if(!sites.some(s=>overlap(s,p)))homes.push(p)
  }
  if(i%7===0)i++
 }
 return homes
}

export function proposals(q,pool,rng,options){
 const int=n=>Math.floor(rng()*n),pick=a=>a[int(a.length)]
 const boosts=pool.filter(b=>b.attrs.Population>0||q.priorities.some(k=>gain(b.attrs,k)>0))
 let launches=0
 function make(sites,homes){
  if((!sites.length&&!optionalBonuses(q))||!homes.length)return
  const data=openNetwork(q,sites,homes,options.road)
  if(!data)return
  const layout={...data,region:q.region,objective:q,coverage:options.coverage,roadCost:options.roadCost,
   tech:options.tech,scopeVersion:2,operational:true,name:options.name}
  initMarsh(layout)
  return layout
 }
 function fresh(){
  const index=launches++
  const sites=start(q,pool,rng,index)
  if(!sites)return
  return make(sites,pack(q,sites,rng,index))
 }
 function change(layout){
  const sites=[],homes=[]
  for(const o of layout.items)(isHome(o)?homes:sites).push(o)
  if(!sites.length)return fresh()
  const op=rng()
  if(op<.52){
   const idx=int(sites.length),old=sites[idx]
   const automatic=mayAdd(q)&&boosts.length
   const insert=(automatic&&op<.12)||(op>.47&&q.width*q.height>1200)
   const remove=op>.43&&op<=.47&&sites.length>1&&
    (!q.required.includes(old.id)||sites.filter(s=>s.id===old.id).length>1)
   let d=old
   if(automatic&&op<.18){
    const optional=extras(q,pool,sites)
    d=optional.length&&rng()<.82?optional[Math.floor(rng()**2*optional.length)].d:pick(boosts).d
   }
   if(!insert&&d.id!==old.id&&q.required.includes(old.id)&&!sites.some(s=>s!==old&&s.id===old.id))return
   if(!insert)sites.splice(idx,1)
   if(!remove){
    let p
    for(let t=0;t<45;t++){
     const nearby=(!insert||automatic)&&t<30
     const x=nearby?old.x+int(9)-4:int(q.width)
     const y=nearby?old.y+int(9)-4:int(q.height)
     const v=oriented(d,x,y,rng()<.5)
     if(!inside(q,v)||sites.some(s=>overlap(s,v)))continue
     if(!insert&&old.id===v.id&&old.x===x&&old.y===y&&old.w===v.w)continue
     p=v;break
    }
    if(!p)return
    sites.push(p)
    for(let i=homes.length-1;i>=0;i--)if(overlap(homes[i],p))homes.splice(i,1)
   }
  }else if(op<.63)return make(sites,pack(q,sites,rng,2+int(2)))
  else if(op<.88&&homes.length){
   // A whole line of adjacent houses can slide as a unit.
   const [dx,dy]=pick([[0,1],[0,-1],[1,0],[-1,0]])
   const moving=new Set([int(homes.length)])
   for(const i of moving){
    const p=home(q,homes[i].x+dx,homes[i].y+dy)
    if(!inside(q,p)||sites.some(s=>overlap(s,p)))return
    for(let j=0;j<homes.length;j++)if(!moving.has(j)&&overlap(p,homes[j]))moving.add(j)
    homes[i]=p
   }
  }else if(homes.length>1)homes.splice(int(homes.length),1)
  // Refill small holes before deriving roads, including vacated road corridors.
  for(let t=0;t<60;t++){
   const around=homes.length&&rng()<.72?pick(homes):null
   const p=around?pick([home(q,around.x+3,around.y),home(q,around.x-3,around.y),
    home(q,around.x,around.y+3),home(q,around.x,around.y-3)]):home(q,int(q.width-2),int(q.height-2))
   if(!inside(q,p)||sites.some(s=>overlap(s,p))||homes.some(h=>overlap(h,p)))continue
   homes.push(p)
   if(t>20)break
  }
  return make(sites,homes)
 }
 return {fresh,change}
}
