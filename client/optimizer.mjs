import {profiles} from './profiles.mjs'
import {xy,spec} from './engine.mjs'
import {initMarsh} from './drainage.mjs'
import {district} from './infrastructure.mjs'

export const guards=['Health','FireSafety','Happiness']
export const metrics=['Belief','Knowledge','Money','Labor',...guards]
const empty=()=>({Health:0,FireSafety:0,Happiness:0,Belief:0,Knowledge:0,Money:0,Population:0})
function add(total,attrs){
 for(const k in total)total[k]+=attrs[k]||0
 return total
}
const gain=(attrs,key)=>attrs[key==='Labor'?'Population':key]||0

export function eligible(B,region,home,tech=[]){
 return Object.values(B).filter(d=>d.regions.includes(region)&&['Production','Services'].includes(d.group))
 .flatMap(d=>{
  const effects=spec(d,tech).fx.filter(e=>e.targets.includes(home))
  if(!effects.length)return []
  const attrs=empty()
  for(const e of effects)add(attrs,e.attrs)
  return [{d,attrs}]
 })
}
export function objective(raw,B){
 const q={width:36,height:28,populationFirst:true,tolerance:10,required:[],allowNegative:[],priorities:metrics.slice(0,4),...raw}
 if(typeof q.populationFirst!=='boolean'||!Number.isInteger(q.home)||!B[q.home]?.resident||!B[q.home].regions.includes(q.region)||!profiles[q.home])throw Error('Residence')
 for(const key of ['width','height'])if(!Number.isInteger(q[key])||q[key]<8||q[key]>128)throw Error('Lot size')
 if(!Number.isFinite(q.tolerance)||q.tolerance<0||q.tolerance>100)throw Error('Tolerance')
 for(const [key,list] of [['priorities',metrics],['allowNegative',guards],['required',null]]){
  const values=q[key]
  if(!Array.isArray(values)||new Set(values).size!==values.length||
     values.some(x=>list?!list.includes(x):!Number.isInteger(x)))throw Error(key)
 }
 if(q.required.length>Object.keys(B).length)throw Error('Invalid building selection')
 if(!q.priorities.length)throw Error('Choose a priority')
 return q
}
function household(home,analysis,q){
 const base=profiles[q.home],attrs=add(empty(),base.goods)
 const seen=new Set(),ids=new Set(),boosts=new Set()
 for(const {s,applied} of analysis.incoming.get(home)){
  if(analysis.state.blocked.has(s.o))continue
  ids.add(s.d.id)
  for(const f of applied){
   if(seen.has(f.id))continue
   seen.add(f.id)
   add(attrs,f.attrs)
   for(const k of q.priorities)if(gain(f.attrs,k)>0)boosts.add(k)
  }
 }
 const failures=guards.filter(k=>!q.allowNegative.includes(k)&&attrs[k]<=0)
 const covered=q.required.length?q.required.every(id=>ids.has(id)):q.priorities.every(k=>boosts.has(k))
 const safe=!failures.length&&!analysis.state.blocked.has(home)
 return {home,attrs,failures,safe,covered:safe&&covered,people:Math.max(0,attrs.Population)}
}
function summarize(rows,q){
 const totals=empty(),minimum={},violations={}
 let people=0,covered=0,coveredHomes=0,unsafe=0
 for(const k of guards){minimum[k]=null;violations[k]=0}
 for(const row of rows){
  add(totals,row.attrs)
  people+=row.people
  if(row.covered){covered+=row.people;coveredHomes++}
  if(!row.safe)unsafe++
  for(const k of guards){
   minimum[k]=Math.min(minimum[k]??Infinity,row.attrs[k])
   if(row.attrs[k]<=0)violations[k]++
  }
 }
 totals.Labor=Math.round(people*profiles[q.home].labor*100)/100
 const missed=people-covered
 return {homes:rows.length,coveredHomes,people,covered,missed,missedPercent:people?100*missed/people:100,
  minimum,violations,unsafe,totals,passes:people>0&&!unsafe&&missed*100<=q.tolerance*people+1e-8}
}
export function score(plan,B,raw,analysis=district(plan,B)){
 const q=objective(raw,B)
 const rows=analysis.houses.filter(h=>h.id===q.home).map(h=>household(h,analysis,q))
 const stats=summarize(rows,q)
 const missing=q.required.filter(id=>!analysis.types.has(id))
 const outside=[...plan.items,...(plan.gates||[])].some(o=>o.x<0||o.y<0||o.x+o.w>q.width||o.y+o.h>q.height)||
  [...Object.keys(plan.roads),...Object.keys(plan.marsh||{})].some(k=>{const [x,y]=k.split(',').map(Number);return x<0||x>=q.width||y<0||y>=q.height})
 const fits=!outside&&plan.region===q.region&&analysis.houses.length===rows.length
 return {...stats,missing,fits,checks:analysis.state.checks,
  passes:stats.passes&&fits&&!missing.length&&analysis.state.checks.passed}
}

// A trial uses every requested type. In automatic mode the entire eligible
// catalog competes for the user's goals. Vary compactness versus raw output.
function choose(q,pool,trial){
 const chosen=[],base=add(empty(),profiles[q.home].goods)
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
  if(options.length)include(options[index%Math.min(4,options.length)].b)
 }
 if(!q.required.length){
  const n=q.priorities.length
  for(let i=0;i<n;i++)pick(a=>gain(a,q.priorities[i]),(trial+i*3)%5)
  // Also test a mix that can add population while meeting the chosen goals.
  if(trial%3===2&&!q.priorities.includes('Labor'))pick(a=>a.Population,trial%3)
 }
 const needed=guards.filter(k=>!q.allowNegative.includes(k))
 for(let i=0;i<pool.length&&needed.some(k=>base[k]<=0);i++){
  const count=chosen.length
  pick(a=>needed.reduce((sum,k)=>sum+Math.min(Math.max(0,1-base[k]),a[k]),0),i===0&&trial%3===1?1:0)
  if(chosen.length===count)break
 }
 // Additional copies can extend reach but never stack the same buff at a home.
 if(trial%6===5&&chosen.length)chosen.push(chosen[trial%chosen.length])
 return chosen.map(b=>b.d)
}

// Lay out a central avenue and an intersecting spine, then fill double rows
// of 3x3 homes. Alternating the axes tests both orientations of rectangular lots.
function pack(q,buildings,trial,base){
 const flip=!!(trial%2),w=flip?q.height:q.width,h=flip?q.width:q.height
 const spine=trial%4<2?Math.floor(w/2):0
 const mid=Math.max(1,Math.min(h-2,Math.floor((h-1)/2)+[0,1,-1,3,-3][Math.floor(trial/2)%5]))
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
 if(trial%3===0)ordered.sort((a,b)=>b.w*b.h-a.w*a.h)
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
function buildTrial(q,buildings,t,base){
 const span=[Infinity,32,40,28][Math.floor(t/2)%4]
 const nx=Math.max(1,Math.round(q.width/span)),ny=Math.max(1,Math.round(q.height/span))
 if(nx*ny===1)return pack(q,buildings,t,base)
 const width=Math.floor(q.width/nx),height=Math.floor(q.height/ny)
 const block=pack({...q,width,height},buildings,t,base)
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

function better(a,b){
 if(!b)return true
 for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]>b[i]
 return false
}
export function optimize(B,raw,options={},progress=()=>{}){
 const q=objective(raw,B)
 const base={tech:[],road:'Paved Road',coverage:'radius',roadCost:'weighted',name:'Civitas',...options}
 const pool=eligible(B,q.region,q.home,base.tech)
 const available=new Set(pool.map(b=>b.d.id))
 if(q.required.some(id=>!available.has(id)))throw Error('Invalid building selection')
 const fits=({d})=>(d.w<=q.width&&d.h<=q.height)||(d.h<=q.width&&d.w<=q.height)
 const choices=pool.filter(fits)
 const result={layout:null,stats:null,trials:0,eligible:available.size,reason:'No layout fits'}
 if(q.required.some(id=>!choices.some(b=>b.d.id===id)))return result
 let rank
 const rounds=Math.min(64,Math.max(18,Math.floor(70000/(q.width*q.height))))
 for(let t=0;t<rounds;t++){
  progress(t,rounds)
  const plan=buildTrial(q,choose(q,choices,t),t,base)
  if(!plan)continue
  const homes=plan.items.filter(o=>o.id===q.home).length
  if((plan.items.length-homes)*(homes+Object.keys(plan.roads).length)>2_000_000)continue
  initMarsh(plan)
  const a=district(plan,B)
  if(!a.state.checks.passed||!a.houses.length)continue
  result.trials++
  const rows=a.houses.map(home=>household(home,a,q))
  const safe=rows.filter(row=>row.safe&&row.people>0)
  if(!safe.length){
   if(!result.layout)result.reason='No safe homes found'
   continue
  }
  const kept=safe.filter(row=>row.covered)
  const covered=kept.reduce((n,r)=>n+r.people,0)
  if(!covered){
   if(!result.layout)result.reason='No shared coverage found'
   continue
  }
  let total=covered
  for(const row of safe.filter(r=>!r.covered).sort((a,b)=>b.people-a.people)){
   const next=total+row.people
   if((next-covered)*100<=q.tolerance*next+1e-8){kept.push(row);total=next}
  }
  const stats=summarize(kept,q)
  const goals=q.priorities.map(k=>stats.totals[k])
  const vector=[...(q.populationFirst?[stats.covered,...goals]:[...goals,stats.covered]),stats.people,stats.homes,-a.sources.length]
  if(stats.passes&&better(vector,rank)){
   rank=vector
   const homes=new Set(kept.map(row=>row.home))
   plan.items=plan.items.filter(o=>o.id!==q.home||homes.has(o))
   result.layout=plan
   result.reason=null
  }
 }
 if(result.layout){
  const a=district(result.layout,B)
  result.coveredKeys=a.houses.filter(o=>household(o,a,q).covered).map(o=>xy(o.x,o.y))
  result.stats=score(result.layout,B,q,a)
 }
 return result
}
