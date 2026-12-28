import {equip} from '../rules/construction.mjs'
// Independent experiment. Only the catalog, game constraints and ranking are
// shared. Do not import the original optimizer or its candidate generator here.
import {annealIterator} from './vendor/anneal-iterator.js'
import {geometricCooling} from './vendor/cooling.js'
import {objective,rank,better} from '../search/objective.mjs'
import {fits,withinLimits} from '../search/constraints.mjs'
import {optionalBonuses} from '../search/selection.mjs'
import {eligible} from '../search/effects.mjs'
import {evaluateTrial,score} from '../search/evaluation.mjs'
import {proposals} from './proposals.mjs'
import {trimRoads} from './network.mjs'

export function createResearch(B,raw,options={},clock=()=>performance.now()){
 const start=clock(),elapsed=()=>Math.max(0,clock()-start)
 const q=objective(raw,B)
 const {budgetSeconds=0,extraTrials=0,seed=117,road='Paved Road',tech=[],
  coverage='radius',roadCost='weighted',name='Civitas'}=options
 if(!Number.isInteger(budgetSeconds)||budgetSeconds<0||budgetSeconds>300||
  !Number.isInteger(extraTrials)||extraTrials<0||extraTrials>10000||budgetSeconds&&extraTrials||
  !Number.isInteger(seed)||seed<1||seed>2147483646)throw Error('Invalid search budget')
 const catalog=eligible(B,q.region,q.home,tech,q)
 if(q.required.some(id=>!catalog.some(b=>b.d.id===id)))throw Error('Invalid building selection')
 const pool=catalog.filter(b=>fits(b.d,q))
 const impossible=(!pool.length&&!optionalBonuses(q))||q.required.some(id=>!pool.some(b=>b.d.id===id))||
  q.required.reduce((n,id)=>n+B[id].w*B[id].h,10)>q.width*q.height
 // Private Park-Miller stream. Never change Math.random or reuse another run's state.
 let state=seed
 const random=()=>((state=state*48271%2147483647)-1)/2147483646
 const {fresh,change}=proposals(q,pool,random,{road,tech,coverage,roadCost,name})
 let attempts=0,trials=0,improvements=0,lastImprovement=0,acceptedLosses=0,walks=0
 const {handoff,land}=options
 let best=handoff??null,vector=best?rank(best.stats,q,best.sources):null
 let iterator=null,done=false,roadCount=null,retained=null
 const limit=64+extraTrials
 const expired=()=>budgetSeconds?elapsed()>=1000*budgetSeconds:attempts>=limit
 function neighbor(current){
  let draft=current&&(handoff||attempts>5)&&attempts%32?change(current.layout):fresh()
  if(land&&draft)draft=land.project(draft)
  const layout=equip(draft,B,q,pool)
  if(!layout||!withinLimits(layout,q))return null
  const candidate=evaluateTrial(layout,B,q)
  if(!candidate)return null
  trials++
  if(!candidate.stats?.passes||land&&!land.meets(candidate.layout))return null
  const values=rank(candidate.stats,q,candidate.sources)
  if(better(values,vector)){
   best=candidate;vector=values;improvements++;lastImprovement=attempts
  }
  // The leading goal gives the walk its energy scale. Keep the best feasible
  // result by the full lexicographic order, even during uphill excursions.
  const energy=-values[0]
  return {nextState:{layout:candidate.layout,energy},energyDelta:energy-(current?.energy??energy)}
 }
 function step(){
  if(done||impossible||expired()){done=true;return false}
  if(!iterator||attempts===5||attempts%192===0){
   // Alternate independent starts with reheating this experiment's own best.
   const initial=best&&(walks%3||handoff&&walks===0)?{layout:best.layout,energy:-vector[0]}:null
   walks++
   iterator=annealIterator(initial,initial?.energy??0,{
    initialTemperature:Math.max(1,Math.abs(vector?.[0]??q.width*q.height/2)*.035),
    coolingSchedule:geometricCooling(.975),neighbor,
    acceptance(delta,t){
     if(delta<=0)return true
     if(random()>=Math.exp(-delta/t))return false
     acceptedLosses++;return true
    }
   })
  }
  attempts++
  iterator.next()
  return true
 }
 function status(){
  const elapsedMs=Math.round(elapsed())
  return {strategy:'research',seed,attempts,trials,elapsedMs,improvements,lastImprovement,
   acceptedLosses,budgetSeconds,extraTrials,baselineAttempts:0,baselineComplete:false,
   baselineCovered:null,baselineSources:null,bestCovered:best?.stats.covered??null,
   bestSources:best?best.layout.items.length-best.stats.homes:null,
   potentialRoads:roadCount,retainedRoads:retained,
   progress:Math.min(100,Math.floor(budgetSeconds?elapsedMs/(10*budgetSeconds):100*attempts/limit))}
 }
 function finish(stopped=false){
  done=true
  let layout=null,stats=null
  if(best){
   roadCount=Object.keys(best.layout.roads).length
   layout=trimRoads(best.layout,B)
   retained=Object.keys(layout.roads).length
   stats=score(layout,B,q)
   if(!stats.passes||stats.covered!==best.stats.covered||stats.people!==best.stats.people||
    Object.keys(stats.totals).some(k=>stats.totals[k]!==best.stats.totals[k]))throw Error('Final validation failed')
  }
  return {layout,stats,coveredKeys:best?.coveredKeys,trials,eligible:catalog.length,
   reason:best?null:budgetSeconds&&expired()?'Search timed out':'No layout fits',search:{...status(),stopped}}
 }
 return {step,status,finish}
}

export function optimizeResearch(B,q,options){
 const search=createResearch(B,q,options)
 while(search.step()){}
 return search.finish()
}
export async function runResearch(B,q,options,update,signal){
 const search=createResearch(B,q,options)
 let next=0
 while(!signal.aborted){
  const until=performance.now()+32
  do{if(!search.step())return search.finish()}while(performance.now()<until)
  if(performance.now()>=next){update(search.status());next=performance.now()+150}
  await new Promise(resolve=>setTimeout(resolve,0))
 }
 return search.finish(true)
}
