import {isHome,tiers,mixed} from '../search/tiers.mjs'
import {location} from '../rules/catalog.mjs'
import {equip} from '../rules/construction.mjs'
// Adaptive large neighbourhood search. Only complete, feasible plans enter
// the walk. Keep an independent incumbent even when accepting a temporary loss.
import {districtTotals} from '../district-totals.mjs'
import {district} from '../infrastructure.mjs'
import {objective,rank,better} from '../search/objective.mjs'
import {fits,withinLimits} from '../search/constraints.mjs'
import {eligible} from '../search/effects.mjs'
import {optionalBonuses} from '../search/selection.mjs'
import {guardBound} from '../search/guard-bound.mjs'
import {evaluateTrial,homeRows,score} from '../search/evaluation.mjs'
import {generateTrial} from '../search/candidates.mjs'
import {reclaim} from '../search/road-space.mjs'
import {proposals} from '../research/proposals.mjs'
import {trimRoads} from '../research/network.mjs'
import {wheel} from '../frontier/repair.mjs'
import {makeBlocks} from '../frontier/blocks.mjs'
import {makeTerrain} from '../frontier/terrain.mjs'
import {geometry} from './grid.mjs'
import {integerRepair} from './integer.mjs'
import {stripRepair} from './strips.mjs'
import {networkRepair} from './network.mjs'

import {facilityRepair} from './facilities.mjs'

const methods={integer:integerRepair,strip:stripRepair,network:networkRepair,facilities:facilityRepair}
const streetCount=plan=>Object.keys(plan.roads).length
function measures(point){
 const s=point.stats
 return {homes:s.homes,people:s.people,covered:s.covered,income:s.totals.Money,labor:s.totals.Labor,roads:streetCount(point.layout)}
}
export function createAlns(B,raw,options={},clock=()=>performance.now()){
 const start=clock(),elapsed=()=>Math.max(0,clock()-start)
 const {current,budgetSeconds=0,extraTrials=0,seed=117,terrain='dry',compactRoads=false}=options
 if(!Number.isInteger(budgetSeconds)||budgetSeconds<0||budgetSeconds>300||
    !Number.isInteger(extraTrials)||extraTrials<0||extraTrials>10000||budgetSeconds&&extraTrials||
    !Number.isInteger(seed)||seed<1||seed>2147483646)throw Error('Invalid search budget')
 const q=objective(current?.objective??raw,B)
 const road=options.road??(current&&Object.values(current.roads)[0])??'Paved Road'
 const settings={road,coverage:options.coverage??'radius',roadCost:options.roadCost??'weighted',
  name:options.name??'Civitas',tech:current?.tech??options.tech??[]}
 const land=current?null:makeTerrain(q,terrain,settings.tech,road)
 const catalog=eligible(B,q.region,q.home,settings.tech,q)
 if(!current&&q.required.some(id=>!catalog.some(b=>b.d.id===id)))throw Error('Invalid building selection')
 const pool=catalog.filter(({d})=>fits(d,q))
 const impossible=!current&&(!pool.length&&!optionalBonuses(q)||q.required.some(id=>!pool.some(b=>b.d.id===id))||
  q.required.reduce((n,id)=>n+B[id].w*B[id].h,10)>q.width*q.height)
 const bound=current||impossible?null:guardBound(q,pool,settings.tech,settings.coverage)
 let state=seed
 const rng=()=>((state=state*48271%2147483647)-1)/2147483646
 const adaptive=wheel(Object.keys(methods),rng)
 const flex=current||impossible?null:proposals(q,pool,rng,settings)
 const blocks=q.width*q.height>1200&&flex?makeBlocks(q,pool,settings,land):null
 const limit=64+extraTrials
 const expired=()=>budgetSeconds>0&&elapsed()>=1000*budgetSeconds
 let attempts=0,starts=0,trials=0,improvements=0,acceptedLosses=0,lastImprovement=0
 let best,walk,initial,original,done=false,seeding=!current,failure,cleanupMs=0
 const areas=Object.fromEntries(Object.keys(methods).map(k=>[k,0]))
 const objectiveKey=(stats,layout)=>[...rank(stats,q,layout.items.length-stats.homes),-streetCount(layout)]
 const border=current&&q.region==='Celtic'&&Object.keys(current.marsh||{}).length&&
  current.items.some(o=>isHome(o)&&cellsWet(o,true))&&current.items.some(o=>isHome(o)&&cellsWet(o,false))
 function cellsWet(o,isMarsh){
  for(let y=o.y;y<o.y+o.h;y++)for(let x=o.x;x<o.x+o.w;x++)
   if(!!current.marsh[x+','+y]!==isMarsh)return false
  return true
 }
 function meets(layout){
  return (!land||land.meets(layout))&&(!border||[true,false].every(wet=>
   layout.items.some(o=>isHome(o)&&cellsWet(o,wet))))
 }
 function prepare(plan,{seed=false,strict=false,block=false}={}){
  if(!plan||plan.items.length>4000||!withinLimits(plan,q)||plan.operational===false||plan.region!==q.region)return
  if(seed&&q.buildRules){
   plan=equip(plan,B,q,pool,block)
   if(!plan||!withinLimits(plan,q))return
  }
  const assign=mixed(q)&&!strict
  let layout=plan,a=district(layout,B,undefined,assign)
  if(a.net.count!==1||!a.state.checks.passed&&!a.state.rules?.failedUpgrades)return
  trials++
  let stats=assign?null:score(layout,B,q,a)
  // Recover a feasible subset if a reconstruction filled too many uncovered
  // homes or exhausted a safety margin. Never silently edit the input seed.
  if(!strict&&!stats?.passes){
   const feasible=evaluateTrial(layout,B,q,a,true)
   if(!feasible?.stats?.passes)return
   layout=feasible.layout
   a=feasible.analysis??district(layout,B)
   stats=feasible.stats
  }
  if(!stats.passes||!meets(layout))return
  if(seed){
   if(best&&!better(objectiveKey(stats,layout).slice(0,-1),best.vec.slice(0,-1)))return
   layout=trimRoads(layout,B)
   a=district(layout,B)
   stats=score(layout,B,q,a)
   if(!stats.passes||a.net.count!==1)return
  }
  const grid=geometry(layout,q,a.state.water,a.state.rules?.water.tiles)
  if(!grid)return
  return {layout,stats,analysis:a,grid,vec:objectiveKey(stats,layout)}
 }
 if(current){
  const start={...current,objective:q}
  const keep=o=>!q.buildRules||q.assumeSites||!location(o.id)||q.required.includes(o.id)
  const retained=start.items.filter(keep)
  best=walk=retained.length===start.items.length?prepare(start,{strict:true}):null
  if(!best&&q.buildRules&&current.operational!==false&&current.region===q.region){
   const raw=district(start,B)
   const {totals}=districtTotals(start,B,raw)
   original={homes:raw.houses.length,people:totals.Population,income:totals.Money,labor:totals.Labor,covered:score(start,B,q,raw).covered,roads:streetCount(start)}
   // The user can change the ceiling when rebuilding a saved district.
   // Preserve its geometry and evaluate legal replacements on the same plots.
   const allowed=tiers(q)
   const items=retained.map(o=>isHome(o)&&!allowed.includes(o.id)?{...o,id:q.home}:o)
   const candidate=equip({...start,items},B,q,pool)
   if(candidate)best=walk=prepare(candidate)
  }
  if(best){
   initial=best
   if(mixed(q)){
    const reassigned=prepare(best.layout)
    if(reassigned&&better(reassigned.vec,best.vec))walk=best=reassigned
   }
  }else failure='Check layout'
 }
 function seedStep(){
  const n=starts++
  let layout
  const block=!!blocks&&n%6===2
  if(block)layout=blocks(Math.floor(n/6))
  else if(n%2===0)layout=flex.fresh()
  else layout=generateTrial(q,pool,n>>1,settings,n<16?null:rng)
  if(land&&layout)layout=land.project(layout)
  const candidate=prepare(layout,{seed:true,block})
  if(candidate&&better(candidate.vec,best?.vec))walk=best=candidate
  if(best&&(budgetSeconds?elapsed()>=budgetSeconds*350:starts>=24)){
   seeding=false
   initial=best
  }
 }
 function compact(settings){
  const start=clock()
  const cleaned=reclaim(best.layout,B,settings)
  cleanupMs+=clock()-start
  if(!cleaned||!meets(cleaned.layout))return
  const {layout,stats,analysis}=cleaned,vec=objectiveKey(stats,layout)
  if(!better(vec,best.vec))return
  const grid=geometry(layout,q,analysis.state.water,analysis.state.rules?.water.tiles)
  if(grid)best=walk={layout,stats,analysis,vec,grid}
 }
 function step(){
  if(done||failure||bound||impossible||expired()||!budgetSeconds&&attempts>=limit)return false
  // Start reconstruction with visible gaps. Keep the unmodified baseline
  // for the report and discard any old grid when accepting reclaimed land.
  if(compactRoads&&!seeding&&attempts===starts){
   // Keep nearby service routes available while ALNS can still move homes.
   // The final pass can switch a home to any equivalent provider.
   compact({passes:2,switchProviders:false})
   if(expired())return false
  }
  attempts++
  if(seeding){seedStep();return true}
  const op=adaptive.pick(),key=op.name
  const parent=walk
  parent.gaps??=parent.grid.gaps()
  const ctx={plan:parent.layout,q,B,pool,road,grid:parent.grid,gaps:parent.gaps,analysis:parent.analysis}
  const proposed=methods[key](ctx,op.attempts,expired,rng)
  let reward=false
  const next=prepare(key==='facilities'?equip(proposed,B,q,pool):proposed)
  if(next){
   if(better(next.vec,best.vec)){
    areas[key]+=next.stats.homes-best.stats.homes
    improvements++;lastImprovement=attempts
    best=walk=next;reward='new'
   }else if(better(next.vec,walk.vec)){
    walk=next;reward='tie'
   }else{
    const i=next.vec.findIndex((x,j)=>x!==walk.vec[j])
    const loss=i<0?0:(walk.vec[i]-next.vec[i])/Math.max(1,Math.abs(walk.vec[i]))
    const temperature=.02*Math.pow(.96,(attempts-starts)%48)
    if(!loss||rng()<Math.exp(-loss/temperature)){
     walk=next
     if(loss)acceptedLosses++
    }
   }
  }
  adaptive.learn(op,reward)
  if((attempts-starts)%12===0)walk=best
  return true
 }
 function status(){
  return {strategy:'alns',seed,attempts,starts,trials,improvements,acceptedLosses,lastImprovement,
   budgetSeconds,extraTrials,elapsedMs:Math.round(elapsed()),cleanupMs:Math.round(cleanupMs),fromCurrent:!!current,repairedInput:!!original,
   progress:Math.min(100,Math.floor(budgetSeconds?elapsed()/(budgetSeconds*10):attempts*100/limit)),
   baselineCovered:original?.covered??initial?.stats.covered??null,baselineSources:null,bestCovered:best?.stats.covered??null,
   operators:adaptive.entries.map(op=>({...op,homeDelta:areas[op.name]}))}
 }
 function finish(stopped=false){
  done=true
  if(!best)return {layout:null,stats:null,search:{...status(),stopped},bound,
   reason:failure??(bound?'Safety limit unreachable':expired()?'Search timed out':'No layout fits')}
  initial??=best
  const before=original??measures(initial)
  if(compactRoads&&!stopped)compact({passes:3})
  const {layout,stats,analysis}=best
  const coveredKeys=homeRows(analysis,q).filter(r=>r.covered).map(({home:o})=>o.x+','+o.y)
  return {layout,stats,coveredKeys,trials,eligible:pool.length,
   space:{before:before.roads,after:streetCount(layout),added:stats.homes-before.homes},
   search:{...status(),stopped,before,after:measures(best)}}
 }
 return {step,status,finish}
}
export function optimizeAlns(B,q,options){
 const search=createAlns(B,q,options)
 while(search.step()){}
 return search.finish()
}
export async function runAlns(B,q,options,update=()=>{},signal=new AbortController().signal){
 const search=createAlns(B,q,options)
 let reportAt=0
 while(!signal.aborted){
  const until=performance.now()+32
  do{if(!search.step())return search.finish()}while(performance.now()<until)
  if(performance.now()>=reportAt){
   update(search.status())
   reportAt=performance.now()+120
  }
  await new Promise(resolve=>setTimeout(resolve,0))
 }
 return search.finish(true)
}
