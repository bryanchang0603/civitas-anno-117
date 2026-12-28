import {isHome} from '../search/tiers.mjs'
import {insertionGain} from './margins.mjs'
import {openNetwork} from '../research/network.mjs'
import {edge,xy} from '../engine.mjs'

const distance=(a,b)=>Math.abs(a.x+a.w/2-b.x-b.w/2)+Math.abs(a.y+a.h/2-b.y-b.h/2)
const overlap=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h

// Reward a destroy/repair pair when it extends the frontier. The small positive
// floor keeps unproductive operators available after the population mix changes.
export function wheel(names,rng,adaptive=true){
 const entries=names.map(name=>({name,weight:1,attempts:0,improvements:0}))
 function pick(){
  const unused=entries.find(x=>!x.attempts)
  if(unused)return unused
  let left=rng()*entries.reduce((n,e)=>n+e.weight,0)
  return entries.find(e=>(left-=e.weight)<0)??entries.at(-1)
 }
 function learn(entry,outcome){
  entry.attempts++
  if(outcome==='new')entry.improvements++
  const reward=outcome==='new'?6:outcome==='tie'?1:.2
  if(adaptive)entry.weight=.85*entry.weight+.15*reward
 }
 return {pick,learn,entries}
}

export function makeRepairs(q,pool,rng,road,useMargins=true,screen){
 const w=q.width,h=q.height
 const int=n=>Math.floor(rng()*n),pick=a=>a[int(a.length)]
 const inside=o=>o.x>=0&&o.y>=0&&o.x+o.w<=w&&o.y+o.h<=h
 const candidates={}
 for(const metric of ['Population','Money']){
  candidates[metric]=pool.filter(b=>b.attrs[metric]>0&&(!q.required.length||q.allowOptional||q.required.includes(b.d.id)))
   .sort((a,b)=>b.attrs[metric]/(b.d.w*b.d.h)-a.attrs[metric]/(a.d.w*a.d.h))
 }
 function choose(sites,metric){
  const used=new Set(sites.map(o=>o.id))
  const list=candidates[metric].filter(b=>!used.has(b.d.id))
  const extra=list.length&&rng()<.94?list:candidates[metric]
  return extra.length?extra[Math.floor(rng()**2*extra.length)].d:null
 }

 // On a fixed network, vacate a patch and greedily refill every legal 3x3 gap.
 // Released tiles from a previously pruned network are eligible for reuse.
 function fill(layout,sites,homes){
  const grid=new Uint8Array(w*h)
  for(const k of Object.keys(layout.roads)){
   const [x,y]=k.split(',').map(Number)
   grid[y*w+x]=2
  }
  function mark(o){
   for(let y=o.y;y<o.y+o.h;y++)grid.fill(1,y*w+o.x,y*w+o.x+o.w)
  }
  sites.forEach(mark);homes.forEach(mark)
  const flipX=rng()<.5,flipY=rng()<.5,swap=rng()<.5
  const width=swap?h:w,height=swap?w:h
  for(let j=0;j<=height-3;j++)for(let i=0;i<=width-3;i++){
   const x=flipX?w-3-(swap?j:i):swap?j:i
   const y=flipY?h-3-(swap?i:j):swap?i:j
   const k=x+y*w
   if(grid[k]||grid[k+1]||grid[k+2]||grid[k+w]||grid[k+w+1]||grid[k+w+2]||
    grid[k+2*w]||grid[k+2*w+1]||grid[k+2*w+2])continue
   const t={x,y,w:3,h:3,id:q.home}
   if(edge(t).some(k=>layout.roads[k])){mark(t);homes.push(t)}
  }
  if(homes.length)return {...layout,items:sites.concat(homes)}
 }

 return function repair(parent,kind,metric){
  const {layout}=parent
  let sites=layout.items.filter(o=>!isHome(o))
  let homes=layout.items.filter(o=>isHome(o))
  // Sample feasible insertions near existing streets and rank them by the net
  // change at existing homes. New or repacked homes still need full scoring.
  if(kind==='insert'&&useMargins){
   const net=screen?.network(layout)
   let best=null,high=-Infinity
   const seen=[],occupied=new Set(sites.map(s=>s.id))
   const choices=candidates[metric].filter(b=>!occupied.has(b.d.id))
   const tries=homes.length>200?2:4
   for(let i=0;i<tries;i++){
    const d=i===0||!choices.length?choose(sites,metric):choices[Math.floor(rng()**2*choices.length)].d
    if(!d||seen.includes(d))continue
    seen.push(d)
    let n=0
    for(let j=0;j<32&&n<3;j++){
     const anchor=pick(homes),turn=rng()<.5
     const v={id:d.id,w:turn?d.h:d.w,h:turn?d.w:d.h,x:anchor.x,y:anchor.y}
     if(rng()<.5)v.x+=3-v.w
     if(rng()<.5)v.y+=3-v.h
     if(!inside(v)||sites.some(o=>overlap(o,v))||!edge(v).some(k=>layout.roads[k]))continue
     let conflict=false
     for(let y=v.y;y<v.y+v.h&&!conflict;y++)for(let x=v.x;x<v.x+v.w;x++)if(layout.roads[xy(x,y)]){conflict=true;break}
     if(conflict)continue
     n++
     const change=insertionGain(parent,v,d,metric,net)
     if(change>high){high=change;best=v}
    }
   }
   if(best)return fill(layout,sites.concat(best),homes.filter(o=>!overlap(o,best)))
  }
  const loss=parent.margins
  const axis=metric==='Population'?'people':'income'
  // Rank by lost safety, then actual unique contribution per occupied tile.
  const weak=sites.slice()
  if(useMargins)weak.sort((a,b)=>loss.get(a).unsafe-loss.get(b).unsafe||
   loss.get(a)[axis]/(a.w*a.h)-loss.get(b)[axis]/(b.w*b.h))
  // A dedicated omission move trades a facility for buildable space. Only
  // a full, feasible improvement can replace an incumbent on the frontier.
  if(kind==='omit'){
   const drop=weak.find(o=>!q.required.includes(o.id)||sites.some(s=>s!==o&&s.id===o.id))
   return drop&&fill(layout,sites.filter(o=>o!==drop),homes)
  }
  if(!sites.length&&kind!=='insert')return
  const victim=useMargins?weak[Math.floor(rng()**2*weak.length)]:pick(weak)
  const uncovered=parent.uncovered
  const center=uncovered.length&&rng()<.6?pick(uncovered):pick(homes)
  const r=4+int(7)
  if(kind==='repack'){
   homes=homes.filter(o=>distance(o,center)>r)
   return fill(layout,sites,homes)
  }
  const release=kind==='reroute'
  const removed=[],toPlace=[]
  if(kind==='district'||release){
   // Remove a spatial cluster including the surrounding residential blocks.
   const anchor=rng()<.5?center:victim
   const nearest=sites.slice().sort((a,b)=>distance(a,anchor)-distance(b,anchor))
   removed.push(...nearest.slice(0,2+int(3)))
   homes=homes.filter(o=>distance(o,anchor)>r)
  }else if(kind==='exchange')removed.push(victim)
  sites=sites.filter(o=>!removed.includes(o))
  for(const site of removed){
   // Keep mandatory types and safety-critical facilities even inside a patch.
   const mandatory=q.required.includes(site.id)&&![...sites,...toPlace].some(o=>o.id===site.id)
   if(mandatory||loss.get(site).unsafe||kind!=='exchange'&&rng()<.72)toPlace.push(site)
  }
  if(kind==='insert'||(toPlace.length<removed.length&&rng()<.8)){
   const extra=choose(sites.concat(toPlace),metric)
   if(extra)toPlace.push(extra)
  }
  if(!sites.length&&!toPlace.length)return
  if(kind==='insert'&&!toPlace.length)return
  // Rotations and order matter when several released footprints compete.
  toPlace.sort((a,b)=>b.w*b.h-a.w*a.h)
  for(const d of toPlace){
   let best=null,cost=Infinity
   for(let i=0;i<42;i++){
    const [a,b]=rng()<.5?[d.w,d.h]:[d.h,d.w]
    const anchor=i<16&&d.x!==undefined?d:i<28?center:pick(layout.items)
    const x=anchor.x+int(13)-6,y=anchor.y+int(13)-6
    const v={x,y,w:a,h:b,id:d.id}
    if(!inside(v)||sites.some(o=>overlap(o,v)))continue
    if(!release){
     let collision=false
     for(let row=y;row<y+b&&!collision;row++)for(let col=x;col<x+a;col++)
      if(layout.roads[xy(col,row)]){collision=true;break}
     if(collision||!edge(v).some(k=>layout.roads[k]))continue
    }
    const displaced=homes.reduce((n,o)=>n+Number(overlap(o,v)),0)
    const penalty=displaced+distance(v,center)/(w+h)+rng()
    if(penalty<cost){best=v;cost=penalty}
   }
   if(!best)return
   sites.push(best)
   homes=homes.filter(o=>!overlap(o,best))
  }
  if(!release)return fill(layout,sites,homes)
  // Free the old streets, pack a new block, and derive all paths from empty land.
  for(let i=0;i<75;i++){
   const anchor=homes.length&&rng()<.6?pick(homes):center
   const d=pick([[3,0],[-3,0],[0,3],[0,-3],[int(15)-7,int(15)-7]])
   const o={id:q.home,x:anchor.x+d[0],y:anchor.y+d[1],w:3,h:3}
   if(inside(o)&&!sites.some(s=>overlap(o,s))&&!homes.some(s=>overlap(o,s)))homes.push(o)
  }
  const data=openNetwork(q,sites,homes,road)
  if(data)return {...layout,...data}
 }
}
