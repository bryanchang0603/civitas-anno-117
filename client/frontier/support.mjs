// An emergency start for high city levels. Find a compact set of facilities
// that would make a single home safe under full overlap. This is a small
// 0/1 dynamic program on three attribute deficits and two coverage flags.
// It cannot certify placement or infeasibility. Always validate real coverage.
import {residenceBase} from '../search/city.mjs'
import {guards} from '../search/objective.mjs'
import {spec} from '../engine.mjs'
import {openNetwork} from '../research/network.mjs'
import {initMarsh} from '../drainage.mjs'

export function supportRoster(q,pool,tech){
 const base=residenceBase(q),used=new Set(),choices=[]
 const safe=guards.filter(k=>!q.allowNegative.includes(k))
 const sorted=pool.slice().sort((a,b)=>Number(q.required.includes(b.d.id))-Number(q.required.includes(a.d.id))||
  a.d.w*a.d.h-b.d.w*b.d.h)
 for(const {d} of sorted){
  // Equivalents such as the two provincial copies of a shrine do not stack.
  const effects=spec(d,tech).fx.filter(e=>e.targets.includes(q.home)&&!used.has(e.id))
  const amounts=k=>effects.reduce((n,e)=>n+(e.attrs[k]||0),0)
  const flags=q.required.length||q.requireBoosts===false?0:Number(effects.some(e=>e.attrs.Money>0))+2*Number(effects.some(e=>e.attrs.Population>0))
  const changes=safe.map(amounts)
  const mandatory=q.required.includes(d.id)
  if(!mandatory&&!flags&&!changes.some(n=>n>0))continue
  if(!mandatory&&changes.some(n=>n<0)&&!changes.some(n=>n>0))continue
  if(!changes.every(Number.isInteger))return null
  for(const f of effects)used.add(f.id)
  choices.push({id:d.id,cost:d.w*d.h,changes,flags,mandatory})
 }
 const cap=q.width*q.height-10,goal=q.required.length||q.requireBoosts===false?0:3
 const need=safe.map(k=>Math.floor(-(base[k]||0))+1)
 const remaining=need.map((_,i)=>choices.reduce((n,b)=>n+Math.max(0,b.changes[i]),0))
 const debt=need.map((_,i)=>choices.reduce((n,b)=>n-Math.min(0,b.changes[i]),0))
 const initial={cost:0,values:safe.map(()=>0),flags:0,ids:[]}
 let states=new Map([['',initial]])
 for(const b of choices){
  const next=new Map()
  for(const [i,n] of b.changes.entries()){
   remaining[i]-=Math.max(0,n)
   debt[i]+=Math.min(0,n)
  }
  for(const s of states.values())for(let take=Number(b.mandatory);take<=1;take++){
   const cost=s.cost+take*b.cost
   if(cost>cap)continue
   const values=s.values.map((v,i)=>Math.min(need[i]+debt[i],v+take*b.changes[i]))
   if(values.some((v,i)=>v+remaining[i]<need[i]))continue
   const flags=take?s.flags|b.flags:s.flags,key=flags+':'+values.join(',')
   if((next.get(key)?.cost??Infinity)>cost)next.set(key,{values,cost,flags,ids:take?[...s.ids,b.id]:s.ids})
  }
  states=next
  if(!states.size||states.size>30000)return null
 }
 return states.get(goal+':'+need.join(','))?.ids??null
}

// Pack a small residential core first when large support footprints compete
// for space. Leave an approach to each site, then use the flexible road builder.
export function aroundCore(q,B,ids,base,land,rng,index){
 const {width:w,height:h}=q
 const cells=new Uint8Array(w*h),homes=[],sites=[]
 function mark(o){
  for(let j=o.y;j<o.y+o.h;j++)cells.fill(1,j*w+o.x,j*w+o.x+o.w)
 }
 const gates=land?.gates??[]
 for(const g of gates)mark(g)
 for(const k in land?.channels){
  const [x,y]=k.split(',').map(Number)
  cells[y*w+x]=2
 }
 function fits(x,y,a,b){
  if(x<0||y<0||x+a>w||y+b>h)return false
  for(let j=y;j<y+b;j++)for(let i=x;i<x+a;i++)if(cells[j*w+i])return false
  return true
 }
 const cx=Math.floor(w/2),cy=Math.floor(h/2)
 const radius=1+index%3
 for(let i=0;i<radius;i++)for(const x of [cx-4,cx])for(const y of [cy-3-3*i,cy+1+3*i]){
  if(!fits(x,y,3,3))continue
  const home={id:q.home,x,y,w:3,h:3}
  mark(home);homes.push(home)
 }
 if(!homes.length)return
 const order=ids.map(id=>B[id]).sort((a,b)=>b.w*b.h-a.w*a.h)
 for(const d of order){
  let best,low=Infinity
  const offset=rng()<.5?1:-1
  for(const [a,b] of [[d.w,d.h],[d.h,d.w]]){
   for(let j=0;j<=h-b;j++)for(let i=0;i<=w-a;i++){
    const x=offset<0?w-a-i:i,y=j
    if(!fits(x,y,a,b))continue
    let edges=0,free=0
    for(let col=x;col<x+a;col++){
     if(!y||cells[(y-1)*w+col]===1)edges++
     else free++
     if(y+b===h||cells[(y+b)*w+col]===1)edges++
     else free++
    }
    for(let row=y;row<y+b;row++){
     if(!x||cells[row*w+x-1]===1)edges++
     else free++
     if(x+a===w||cells[row*w+x+a]===1)edges++
     else free++
    }
    if(free<2)continue
    const dist=Math.hypot(x+a/2-cx,y+b/2-cy)
    const cost=(a*b>50?-1:1)*dist-edges*(index%2?.5:.1)+rng()*4
    if(cost<low){low=cost;best={id:d.id,x,y,w:a,h:b}}
   }
  }
  if(!best)return
  mark(best);sites.push(best)
 }
 const net=openNetwork(q,sites.concat(gates),homes,base.road)
 if(!net)return
 const plan={...base,region:q.region,objective:q,scopeVersion:2,operational:true,
  items:net.items.filter(o=>o.id!==9035),roads:net.roads}
 delete plan.road
 initMarsh(plan)
 return plan
}

// A dense support roster can consume most of the lot. Pack shelves against
// two cross streets, with a central connection. Both outer shelves span the
// full width, allowing the widest services to share one street.
export function shelves(q,B,ids,base,index){
 const {width:w,height:h}=q
 const size=d=>d.w*d.h,short=d=>Math.min(d.w,d.h)
 const order=ids.map(id=>B[id]).sort((a,b)=>size(b)-size(a))
 if(!order.length)return
 const top=short(order[0]),remaining=h-top-2
 if(remaining<9)return
 const second=Math.max(3,Math.ceil(remaining/3)+(index%3===2?1:0))
 const third=Math.ceil((remaining-second)/2),last=remaining-second-third
 const avenue=top+1+second+third
 const spine=Math.floor(w/2)+[0,-3,3,-1,1][index%5]
 const roads={},items=[]
 for(let x=0;x<w;x++)for(const y of [top,avenue])roads[x+','+y]=base.road
 for(let y=top+1;y<avenue;y++)roads[spine+','+y]=base.road
 const slots=[]
 const add=(x,width,y,height,below)=>slots.push({x,width,y,height,below})
 add(0,w,top,top,false)
 for(const [x,width] of [[0,spine],[spine+1,w-spine-1]]){
  add(x,width,top,second,true)
  add(x,width,avenue,third,false)
 }
 add(0,w,avenue,last,true)
 function put(s,id,a,b){
  const x=s.x,y=s.below?s.y+1:s.y-b
  items.push({x,y,w:a,h:b,id});s.x+=a;s.width-=a
 }
 if(index%2===0)put(slots[3],q.home,3,3)
 for(const d of order){
  let best,cost=Infinity
  for(const slot of slots)for(const [a,b] of [[d.w,d.h],[d.h,d.w]]){
   if(b>slot.height||a>slot.width)continue
   const waste=a*(slot.height-b)+(slot.width-a)*.03
   if(waste<cost){best={slot,a,b};cost=waste}
  }
  if(!best)return
  put(best.slot,d.id,best.a,best.b)
 }
 for(const s of slots)while(s.height>=3&&s.width>=3)put(s,q.home,3,3)
 const plan={region:q.region,objective:q,scopeVersion:2,operational:true,items,roads,
  coverage:base.coverage,tech:base.tech,name:base.name,roadCost:base.roadCost}
 initMarsh(plan)
 return plan
}
