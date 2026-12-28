// Ordered composition of independent optimizers. Only a fully re-evaluated
// layout crosses a stage boundary. Never pass cached distances or scores.
import {createAlns} from './alns/solver.mjs'
import {geometry} from './alns/grid.mjs'
import {createSearch,baselineRounds} from './optimizer.mjs'
import {createResearch} from './research/solver.mjs'
import {createFrontier} from './frontier/solver.mjs'
import {Frontier} from './frontier/archive.mjs'
import {margins} from './frontier/margins.mjs'
import {makeTerrain,projectTerrain,spansBorder} from './frontier/terrain.mjs'
import {district} from './infrastructure.mjs'
import {staffing} from './staffing.mjs'
import {objective,rank,better} from './search/objective.mjs'
import {evaluateTrial,homeRows,score} from './search/evaluation.mjs'
import {withinLimits,fits} from './search/constraints.mjs'
import {eligible} from './search/effects.mjs'
import {compactResult} from './search/finish.mjs'
import {equip} from './rules/construction.mjs'
import {generateTrial,neighbor} from './search/candidates.mjs'
import {stageNames,maxStages,maxRounds} from './stage-settings.mjs'

function metrics(p){
 if(!p)return null
 const {stats:s,layout}=p
 const jobs=layout.items.reduce((sum,o)=>sum+(staffing[o.id]?.[1]||0),0)
 return {homes:s.homes,people:s.people,covered:s.covered,income:s.totals.Money,labor:s.totals.Labor,
  jobs,balance:Math.round((s.totals.Labor-jobs)*100)/100,roads:Object.keys(layout.roads).length}
}
const vector=(p,q)=>[...rank(p.stats,q,p.sources),-Object.keys(p.layout.roads).length]

// Original stays frozen as an experimental control. Its neighborhood move
// can also refine another solver's grid without running the baseline again.
function gridStage(B,q,opts,clock){
 const {handoff,land,seed,tech,budgetSeconds,extraTrials}=opts
 if(!handoff&&!land)return createSearch(B,q,opts,clock)
 const pool=eligible(B,q.region,q.home,tech,q).filter(b=>fits(b.d,q))
 const limit=baselineRounds(q)+extraTrials,start=clock()
 let state=seed,attempts=0,trials=0,best=handoff
 const random=()=>((state=state*48271%2147483647)-1)/2147483646
 function step(){
  if(budgetSeconds?clock()-start>=budgetSeconds*1000:attempts>=limit)return false
  const i=attempts++
  let plan=best&&i%4!==3?neighbor(best.layout,q,pool,random):generateTrial(q,pool,i,opts,i>15?random:null)
  if(!plan)return true
  if(land)plan=land.project(plan)
  plan=equip(plan,B,q,pool)
  if(!plan||!withinLimits(plan,q))return true
  const trial=evaluateTrial(plan,B,q)
  trials++
  if(trial?.stats?.passes&&(!land||land.meets(trial.layout))&&
   (!best||better(vector(trial,q),vector(best,q))))best=trial
  return true
 }
 const status=()=>({attempts,trials,elapsedMs:Math.round(clock()-start),bestCovered:best?.stats.covered??null,
  progress:Math.min(100,budgetSeconds?(clock()-start)/(10*budgetSeconds):100*attempts/limit)})
 return {step,status,finish:stopped=>({...best,search:{...status(),stopped}})}
}

const factories={refine:gridStage,research:createResearch,frontier:createFrontier,alns:createAlns}
function* sequence(B,raw,options,signal,clock){
 const {current,stages,rounds=1,budgetSeconds=0,extraTrials=0,seed=117,compactRoads=false}=options
 if(!Array.isArray(stages)||!stages.length||stages.length>maxStages||stages.some(s=>!stageNames.includes(s))||
  !Number.isInteger(rounds)||rounds<1||rounds>maxRounds)throw Error('Invalid optimizer sequence')
 if(!Number.isInteger(budgetSeconds)||budgetSeconds<0||budgetSeconds>300||
  !Number.isInteger(extraTrials)||extraTrials<0||extraTrials>10000||budgetSeconds&&extraTrials||
  !Number.isInteger(seed)||seed<1||seed>2147483646)throw Error('Invalid search budget')
 const start=clock(),elapsed=()=>Math.max(0,clock()-start)
 const q=objective(current?.objective??raw,B)
 const tech=current?.tech??options.tech??[],road=options.road??(current&&Object.values(current.roads)[0])??'Paved Road'
 const base={road,tech,coverage:current?.coverage??options.coverage??'radius',roadCost:current?.roadCost??options.roadCost??'weighted',
  name:current?.name??options.name??'Civitas',compactRoads,pipeline:true}
 const land=current?(current.region==='Celtic'?projectTerrain(q,current,road,spansBorder(current)):null):
  makeTerrain(q,options.terrain??'dry',tech,road)
 const history=[],total=stages.length*rounds
 const archive=stages.includes('frontier')?new Frontier():null
 let best=null,attempts=0,trials=0,improvements=0,reason,eligibleCount=0
 function consider(layout,origin){
  if(!layout||layout.operational===false||layout.items.length>4000||!withinLimits(layout,q)||land&&!land.meets(layout))return
  const plan={...layout,objective:q}
  const a=district(plan,B)
  if(a.net.count!==1||!a.state.checks.passed||!geometry(plan,q,a.state.water,a.state.rules?.water.tiles))return
  const stats=score(plan,B,q,a)
  if(!stats.passes)return
  const point={layout:plan,stats,sources:a.sources.length,origin,attempt:attempts,
   coveredKeys:homeRows(a,q).filter(r=>r.covered).map(r=>r.home.x+','+r.home.y)}
  if(archive)archive.consider(point,p=>({...p,parts:margins(a,q).parts}))
  if(!best||better(vector(point,q),vector(best,q)))best=point
 }
 if(current)consider(current,'current')
 const initial=metrics(best)
 const failure=current&&!best&&stages[0]!=='alns'
 if(failure)reason='Check layout'
 for(let i=0;!failure&&i<total&&!signal?.aborted;i++){
  const remaining=budgetSeconds*1000-elapsed()
  if(budgetSeconds&&remaining<=0)break
  const t=clock(),stage=stages[i%stages.length],round=1+Math.floor(i/stages.length)
  const parent=best,before=metrics(parent)
  // A single wall-clock budget is divided among remaining stages. Use a
  // proportional engine clock so even a sub-second slice gets normal cooling.
  const share=budgetSeconds?remaining/(total-i):0
  const timer=budgetSeconds?()=>1000*(clock()-t)/share:clock
  const opts={...base,land,handoff:parent,strategy:stage,seed:(seed-1+i*104729)%2147483646+1,
   budgetSeconds:budgetSeconds?1:0,extraTrials:Math.floor(extraTrials/total)+Number(i<extraTrials%total)}
  if(stage==='alns'){
   opts.current=parent?.layout??(!i?current:undefined)
   if(!opts.current)opts.terrain=options.terrain
  }
  const engine=factories[stage](B,q,opts,timer)
  const status=()=>{
   const s=engine.status()
   return {strategy:'pipeline',stage,round,index:i+1,total,attempts:attempts+s.attempts,elapsedMs:Math.round(elapsed()),
    bestCovered:s.bestCovered??before?.covered??null,progress:Math.min(100,Math.floor(
     budgetSeconds?elapsed()/(10*budgetSeconds):100*(i+s.progress/100)/total))}
  }
  yield status
  while(!signal?.aborted&&(!budgetSeconds||clock()-t<share)&&engine.step())yield status
  const stopped=!!signal?.aborted
  let result=engine.finish(stopped)
  if(stage!=='alns'&&result.layout&&compactRoads&&!stopped)result=compactResult(result,B,opts)
  const report=result.search
  attempts+=report.attempts
  trials+=report.trials??0
  eligibleCount=Math.max(eligibleCount,result.eligible??0)
  for(const p of result.alternatives??[result])consider(p.layout,stage)
  if(best!==parent)improvements++
  history.push({strategy:stage,round,seed:opts.seed,before,after:metrics(best),accepted:best!==parent,
   attempts:report.attempts,elapsedMs:Math.round(clock()-t),improvements:report.improvements??0,
   ...(stage==='alns'?{operators:report.operators}:{}),...(!result.layout?{reason:result.reason??'No layout fits'}:{})})
  if(!best)reason=result.reason
  if(current&&!best)break
 }
 const after=metrics(best),before=initial??history.find(h=>h.after)?.after??null
 const search={strategy:'pipeline',stages:history,rounds,attempts,trials,improvements,elapsedMs:Math.round(elapsed()),
  budgetSeconds,extraTrials,seed,stopped:!!signal?.aborted,fromCurrent:!!current,
  baselineSources:null,baselineCovered:initial?.covered??null,bestCovered:after?.covered??null,before,after}
 const result={layout:null,stats:null,...best,search,eligible:eligibleCount,trials,reason:best?null:reason??
  (budgetSeconds?'Search timed out':'No layout fits')}
 if(best&&before)result.space={before:before.roads,after:after.roads,added:after.homes-before.homes}
 if(archive&&best){
  // Show the optional chart only if it can select the actual winner.
  // Other priorities can prefer a layout outside the two-axis frontier.
  const idx=archive.points.findIndex(p=>p.stats===best.stats)
  if(idx>=0){
   result.alternatives=archive.points
   result.selectedIndex=idx
   result.points=archive.points.map(p=>({population:p.stats.people,income:p.stats.totals.Money,
    covered:p.stats.covered,origin:p.origin,attempt:p.attempt}))
   result.parts=archive.points[idx].parts
  }
 }
 return result
}

export function optimizePipeline(B,q,options,clock=()=>performance.now()){
 const run=sequence(B,q,options,null,clock)
 let next
 do{next=run.next()}while(!next.done)
 return next.value
}

export async function runPipeline(B,q,options,update=()=>{},signal=new AbortController().signal){
 const run=sequence(B,q,options,signal,()=>performance.now())
 let report=0
 while(true){
  const until=performance.now()+32
  do{
   const next=run.next()
   if(next.done)return next.value
   if(!signal.aborted&&performance.now()>=report){update(next.value());report=performance.now()+120}
  }while(performance.now()<until)
  await new Promise(resolve=>setTimeout(resolve,0))
 }
}
