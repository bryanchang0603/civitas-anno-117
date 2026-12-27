import {equip} from './rules/construction.mjs'
// Compatibility exports for the original editor, external solvers and MCP.
export {guards,metrics,objective} from './search/objective.mjs'
export {eligible} from './search/effects.mjs'
export {score} from './search/evaluation.mjs'
import {objective,rank,better} from './search/objective.mjs'
import {fits,withinLimits} from './search/constraints.mjs'
import {eligible} from './search/effects.mjs'
import {generateTrial,neighbor} from './search/candidates.mjs'
import {evaluateTrial,score} from './search/evaluation.mjs'

function seeded(){
 let seed=117
 return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
}
export const baselineRounds=q=>Math.min(64,Math.max(18,Math.floor(70000/(q.width*q.height))))

// A step is atomic. A time cap is checked between proposals, including during
// the original baseline. Fixed attempt budgets produce reproducible searches.
export function createSearch(B,raw,options={},clock=()=>performance.now()){
 const q=objective(raw,B)
 const start=clock()
 const base={tech:[],road:'Paved Road',coverage:'radius',roadCost:'weighted',name:'Civitas',...options}
 const {budgetSeconds=0,extraTrials=0,strategy='refine'}=options
 if(!Number.isInteger(budgetSeconds)||budgetSeconds<0||budgetSeconds>300||
    !Number.isInteger(extraTrials)||extraTrials<0||extraTrials>10000||
    (budgetSeconds&&extraTrials)||!['refine','templates','moveOnly'].includes(strategy))throw Error('Invalid search budget')
 const pool=eligible(B,q.region,q.home,base.tech,q)
 const available=new Set(pool.map(b=>b.d.id))
 if(q.required.some(id=>!available.has(id)))throw Error('Invalid building selection')
 const choices=pool.filter(({d})=>fits(d,q))
 const rounds=baselineRounds(q),limit=budgetSeconds?Infinity:rounds+extraTrials
 const elapsed=()=>Math.max(0,clock()-start)
 const random=seeded()
 const result={layout:null,stats:null,trials:0,eligible:available.size,reason:'No layout fits'}
 let best=null,attempts=0,improvements=0,initial=null,finished=false,lastImprovement=0,baselineSources=null
 const impossible=q.required.some(id=>!choices.some(b=>b.d.id===id))
 function step(){
  if(finished||impossible||attempts>=limit||(budgetSeconds&&elapsed()>=budgetSeconds*1000)){
   finished=true
   return false
  }
  const t=attempts++
  const extend=t>=rounds&&strategy==='refine'
  let plan
  if(t>=rounds&&strategy==='moveOnly'){
   if(result.layout)plan=neighbor(result.layout,q,choices,random,true)
   if(!plan)return true
  }else if(extend&&result.layout&&(t-rounds)%4!==3)plan=neighbor(result.layout,q,choices,random)
  if(!plan)plan=generateTrial(q,choices,t,base,extend?random:null)
  if(q.buildRules&&(strategy!=='moveOnly'||t<rounds))plan=equip(plan,B,q,choices)
  if(plan&&withinLimits(plan,q)){
   const trial=evaluateTrial(plan,B,q)
   if(trial){
    result.trials++
    if(trial.reason){
     if(!result.layout)result.reason=trial.reason
    }else{
     const vector=rank(trial.stats,q,trial.sources)
     if(trial.stats.passes&&better(vector,best)){
      best=vector
      improvements++
      lastImprovement=attempts
      Object.assign(result,{layout:trial.layout,stats:trial.stats,coveredKeys:trial.coveredKeys,reason:null})
     }
    }
   }
  }
  if(attempts===rounds){
   initial=result.stats
   if(initial)baselineSources=result.layout.items.length-initial.homes
   else if(strategy==='moveOnly')finished=true
  }
  return true
 }
 function status(){
  const elapsedMs=Math.round(elapsed())
  const fraction=budgetSeconds?elapsedMs/(1000*budgetSeconds):attempts/limit
  return {attempts,trials:result.trials,elapsedMs,improvements,lastImprovement,
   budgetSeconds,extraTrials,strategy,baselineSources,bestSources:result.stats?result.layout.items.length-result.stats.homes:null,baselineAttempts:rounds,baselineComplete:attempts>=rounds,
   baselineCovered:initial?.covered??null,bestCovered:result.stats?.covered??null,
   progress:Math.min(100,Math.floor(100*fraction))}
 }
 function finish(stopped=false){
  finished=true
  if(result.layout){
   result.stats=score(result.layout,B,q)
   if(!result.stats.passes)throw Error('Final validation failed')
  }
  const search={...status(),stopped}
  if(!result.layout&&budgetSeconds&&search.elapsedMs>=budgetSeconds*1000)result.reason='Search timed out'
  return {...result,search}
 }
 return {step,status,finish}
}

export function optimize(B,raw,options={},progress){
 const search=createSearch(B,raw,options)
 while(search.step()){
  if(progress){const s=search.status();progress(s.progress,100)}
 }
 return search.finish()
}

// Yield on both the worker and the page fallback, so Stop retains the best
// completed candidate and closing the dialog can abort the task.
export async function runSearch(B,q,options,update,signal){
 const search=createSearch(B,q,options)
 let next=0
 while(!signal.aborted){
  const until=performance.now()+35
  do{
   if(!search.step())return search.finish()
  }while(performance.now()<until)
  if(performance.now()>=next){
   update(search.status())
   next=performance.now()+150
  }
  await new Promise(resolve=>setTimeout(resolve,0))
 }
 return search.finish(true)
}
