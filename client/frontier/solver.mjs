import {mixed} from '../search/tiers.mjs'
import {equip} from '../rules/construction.mjs'
// Opt-in multi-objective search. Each run has one proposal budget, one archive,
// and private randomness. Neither standalone optimizer is invoked or modified.
import {objective} from '../search/objective.mjs'
import {guardBound} from '../search/guard-bound.mjs'
import {optionalBonuses} from '../search/selection.mjs'
import {eligible} from '../search/effects.mjs'
import {fits,withinLimits} from '../search/constraints.mjs'
import {evaluateTrial,score} from '../search/evaluation.mjs'
import {generateTrial,neighbor} from '../search/candidates.mjs'
import {proposals} from '../research/proposals.mjs'
import {trimRoads} from '../research/network.mjs'
import {district,inspectInfrastructure} from '../infrastructure.mjs'
import {Frontier,locate} from './archive.mjs'
import {margins} from './margins.mjs'
import {supportRoster,aroundCore,shelves} from './support.mjs'
import {makeTerrain} from './terrain.mjs'
import {makePacking} from './packing.mjs'
import {makeBlocks} from './blocks.mjs'
import {makeScreen} from './screen.mjs'
import {makeRepairs,wheel} from './repair.mjs'

export function createFrontier(B,raw,options={},clock=()=>performance.now()){
 const start=clock(),elapsed=()=>Math.max(0,clock()-start)
 const q=objective(options.pipeline?raw:{...raw,priorities:['Money','Labor'],populationFirst:false},B)
 const {budgetSeconds=0,extraTrials=0,seed=117,road='Paved Road',tech=[],
  coverage='radius',roadCost='weighted',name='Civitas',minPopulation=0,terrain='dry'}=options
 if(!Number.isInteger(budgetSeconds)||budgetSeconds<0||budgetSeconds>300||
  !Number.isInteger(extraTrials)||extraTrials<0||extraTrials>10000||budgetSeconds&&extraTrials||
  !Number.isInteger(seed)||seed<1||seed>2147483646||
  !Number.isSafeInteger(minPopulation)||minPopulation<0)throw Error('Invalid search budget')
 const base={road,tech,coverage,roadCost,name}
 const land=options.land??makeTerrain(q,terrain,tech,road)
 const screen=makeScreen(B,q,base,land)
 const catalog=eligible(B,q.region,q.home,tech,q)
 if(q.required.some(id=>!catalog.some(b=>b.d.id===id)))throw Error('Invalid building selection')
 const pool=catalog.filter(b=>fits(b.d,q))
 // Both constructors read range as a preference. Give every building the same
 // prior. Distances and effects always use the untouched catalog B.
 const neutral=pool.map(b=>({...b,d:{...b.d,range:0}}))
 const bound=guardBound(q,pool,tech,coverage)
 const impossible=!!bound||(!pool.length&&!optionalBonuses(q))||q.required.some(id=>!pool.some(b=>b.d.id===id))||
  q.required.reduce((n,id)=>n+B[id].w*B[id].h,10)>q.width*q.height
 let state=seed
 const rng=()=>((state=state*48271%2147483647)-1)/2147483646
 const population={...q,priorities:['Labor','Money']}
 const flex=[q,population].map(goals=>proposals(goals,neutral,rng,base))
 const front=new Frontier()
 const names=['insert','exchange','district','repack','reroute','gridEdit','freeEdit']
 if(q.allowOptional||optionalBonuses(q))names.push('omit')
 const operators=wheel(names,rng,options.adaptive!==false)
 // A search tuning threshold, independent of the game's placement rules.
 const area=q.width*q.height
 const blocks=area>1200&&options.blocks!==false?makeBlocks(q,pool,base,land):null
 const repack=blocks&&makePacking(q,screen)
 const repair=makeRepairs(q,pool,rng,road,options.useMargins!==false,screen)
 let fallback,fallbackStarts=0,blockStart=0
 let attempts=0,trials=0,improvements=0,lastImprovement=0,starts=0,done=false,bestCovered=null
 const limit=64+extraTrials
 const expired=()=>budgetSeconds?elapsed()>=1000*budgetSeconds:attempts>=limit
 function prepare(t,prune){
  // A projected lot has fixed drainage independent of the sites. Reuse the
  // full analysis returned by the pruner only for that exact plan object.
  const water=screen.water
  let last,analysis
  function inspect(plan){
   if(plan!==last){
    const reusable=water&&!water.wetCount&&plan.gates===land.gates&&plan.marsh===land.marsh&&
     plan.channels===land.channels&&plan.tech===tech
    analysis=district(plan,B,reusable?inspectInfrastructure(plan,water):undefined)
    last=plan
   }
   return analysis
  }
  const layout=prune?trimRoads(t.layout,B,inspect):t.layout
  const a=inspect(layout)
  const stats=score(layout,B,q,a)
  if(a.net.count!==1||!stats.passes||t.stats.people!==stats.people||t.stats.covered!==stats.covered||
   Object.keys(stats.totals).some(key=>stats.totals[key]!==t.stats.totals[key]))return null
  const {parts,bySite,byHome}=margins(a,q)
  const covered=new Set(t.coveredKeys)
  return {...t,layout,stats,parts,byHome,margins:bySite,uncovered:a.houses.filter(h=>!covered.has(h.x+','+h.y))}
 }
 // Seed the actual archive so repair operators can modify the incoming plan.
 if(options.handoff){
  const t=options.handoff
  front.consider({...t,origin:'handoff',attempt:0},p=>prepare(p,false))
  bestCovered=t.stats.covered
 }
 function step(){
  if(done||impossible||expired()){done=true;return false}
  attempts++
  let plan,operator,kind,prune=false
  const points=front.points
  // Give a sparse district new starts early. Dense districts keep their
  // initial local search, then test the block templates on extended budgets.
  if(blocks&&attempts===12)blockStart=points.some(p=>9*p.stats.homes>=area/2)?72:12
  if(blockStart&&attempts%12===0&&attempts>=blockStart&&attempts<blockStart+48){
   kind='blockStart';starts++;prune=true
   plan=blocks((attempts-blockStart)/12)
  }else if(!points.length||!options.handoff&&attempts<=10||attempts%12===0){
   if(!points.length&&attempts>=16&&attempts%3===1&&fallback===undefined){
    const ids=supportRoster(q,pool,tech)
    const goals=ids&&{...q,required:ids}
    fallback=goals?{goals,flex:proposals(goals,neutral,rng,base)}:null
   }
   if(!points.length&&fallback&&attempts%3===1){
    const j=fallbackStarts++
    starts++
    kind='supportStart'
    prune=j%4!==0
    if(!land&&j%4===2)plan=shelves(q,B,fallback.goals.required,base,j>>2)
    else if(j%4===3&&q.width*q.height<=3000)plan=aroundCore(q,B,fallback.goals.required,base,land,rng,j>>2)
    else plan=prune?fallback.flex.fresh():generateTrial(fallback.goals,neutral,j>>2,base,j>8?rng:null)
   }else{
    const i=starts++,p=(i>>1)%2
    prune=i%2===1
    kind=prune?'freeStart':'gridStart'
    plan=prune?flex[p].fresh():generateTrial(p?population:q,neutral,i>>1,base,i>=20?rng:null)
   }
  }else{
   operator=operators.pick()
   kind=operator.name
   const p=rng()<.5?0:1
   const parent=rng()<.52?points[p?points.length-1:0]:points[Math.floor(rng()*points.length)]
   prune=kind==='reroute'||kind==='freeEdit'
   if(kind==='gridEdit')plan=neighbor(parent.layout,q,pool,rng)
   else if(kind==='freeEdit')plan=flex[p].change(parent.layout)
   else{
    const metric=p?'Population':'Money'
    if(kind==='repack'&&repack&&attempts>=blockStart)plan=repack(parent,metric)
    plan??=repair(parent,kind,metric)
   }
  }
  let outcome=false
  if(land&&plan){plan=land.project(plan);prune=true}
  plan=equip(plan,B,q,pool,kind==='blockStart')
  if(plan&&withinLimits(plan,q)){
   // Use one eligibility and scoring contract even when constructing in a
   // different order. Required facilities may move but must remain present.
   plan.objective=q
   if(q.required.every(id=>plan.items.some(o=>o.id===id))){
    const trial=evaluateTrial(plan,B,q,mixed(q)?undefined:q.buildRules?district(plan,B):screen.analyze(plan))
    if(trial)trials++
    if(trial?.stats?.passes&&(!land||land.meets(trial.layout))){
     outcome=front.consider({...trial,origin:kind,attempt:attempts},t=>prepare(t,prune))
     if(outcome){
      improvements++;lastImprovement=attempts
      bestCovered=Math.max(bestCovered??0,trial.stats.covered)
     }
    }
   }
  }
  if(operator)operators.learn(operator,outcome)
  return true
 }
 function status(){
  const elapsedMs=Math.round(elapsed())
  return {strategy:'frontier',terrain,seed,attempts,trials,elapsedMs,improvements,lastImprovement,
   budgetSeconds,extraTrials,baselineCovered:null,baselineSources:null,bestCovered,
   frontierCount:front.points.length,starts,
   progress:Math.min(100,Math.floor(budgetSeconds?elapsedMs/(10*budgetSeconds):100*attempts/limit))}
 }
 function finish(stopped=false){
  done=true
  const alternatives=front.points.map(({layout,stats,coveredKeys,origin,attempt,parts})=>
   ({layout,stats,coveredKeys,origin,attempt,parts}))
  const selectedIndex=locate(alternatives,minPopulation)
  const selected=alternatives[selectedIndex]
  const points=alternatives.map(({stats,origin,attempt})=>({population:stats.people,
   income:stats.totals.Money,covered:stats.covered,origin,attempt}))
  return {layout:null,stats:null,...selected,points,selectedIndex,alternatives,
   search:{...status(),stopped,operators:operators.entries.map(e=>({...e}))},trials,eligible:catalog.length,
   bound,reason:bound?'Safety limit unreachable':selected?null:points.length?'Minimum population not reached':
    budgetSeconds&&expired()?'Search timed out':'No layout fits'}
 }
 return {step,status,finish}
}

export function optimizeFrontier(B,q,options){
 const run=createFrontier(B,q,options)
 while(run.step()){}
 return run.finish()
}

export async function runFrontier(B,q,options,update,signal){
 const run=createFrontier(B,q,options)
 let next=0
 while(!signal.aborted){
  const until=performance.now()+35
  do{if(!run.step())return run.finish()}while(performance.now()<until)
  if(performance.now()>=next){update(run.status());next=performance.now()+150}
  await new Promise(resolve=>setTimeout(resolve,0))
 }
 return run.finish(true)
}
