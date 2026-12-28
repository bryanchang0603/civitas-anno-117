import test from 'node:test'
import assert from 'node:assert/strict'
import {buildings as B,generate,validate,evaluate} from './model.mjs'
import {solve} from '../client/solve.mjs'
import {objective,better,rank} from '../client/search/objective.mjs'
import {spansBorder} from '../client/frontier/terrain.mjs'
import {unlock} from '../client/drainage.mjs'
import {optimizePipeline,runPipeline} from '../client/pipeline.mjs'
import {stageLabels} from '../client/stage-labels.mjs'
import {districtTotals} from '../client/district-totals.mjs'
import {isHome} from '../client/search/tiers.mjs'

const q={region:'Roman',home:3087,width:24,height:18,priorities:['Money','Labor','Belief','Knowledge'],
 requireBoosts:false,tolerance:0,excludeNegative:true,allowOptional:true,buildRules:true}
const opts={strategy:'pipeline',stages:['research','alns'],seed:117,compactRoads:true}
const permissive={...q,allowNegative:['Health','FireSafety','Happiness']}
function row(settings={}){
 const items=Array.from({length:6},(_,i)=>({id:q.home,x:3*i,y:8,w:3,h:3}))
 const roads=Object.fromEntries(Array.from({length:24},(_,i)=>[i+',7','Paved Road']))
 return {objective:objective({...permissive,...settings},B),coverage:'radius',operational:true,
  buildRules:true,tech:[],region:'Roman',roadCost:'weighted',items,roads}
}
function check(result){
 const {layout,stats,search}=result
 assert.ok(layout,result.reason)
 const v=validate(layout)
 assert.ok(v.validGeometry&&v.checks.passed&&v.roadNetworks===1)
 assert.deepEqual(stats,evaluate(layout).objectiveScore)
 assert.ok(stats.passes)
 assert.equal(stats.coveredHomes,result.coveredKeys.length)
 assert.equal(search.after.people,stats.people)
 assert.equal(search.after.income,stats.totals.Money)
 assert.equal(search.after.labor,stats.totals.Labor)
 if(search.stages){
  assert.equal(search.after.balance,districtTotals(layout,B).totals.Balance)
  assert.equal(search.attempts,search.stages.reduce((s,t)=>s+t.attempts,0))
  for(const [i,stage] of search.stages.entries()){
   if(i)assert.deepEqual(stage.before,search.stages[i-1].after)
   if(!stage.accepted)assert.deepEqual(stage.before,stage.after)
  }
 }
}
test('facility repair can introduce production and service types and provide warehouse access',()=>{
 const current=row({populationFirst:false})
 const r=generate({strategy:'alns',current,seed:117})
 check(r)
 assert.ok(r.layout.items.some(o=>B[o.id].group==='Production'))
 assert.ok(r.layout.items.some(o=>B[o.id].group==='Services'))
 assert.ok(r.layout.items.some(o=>o.id===3310))
 assert.ok(r.search.operators.find(o=>o.name==='facilities').improvements>0)
 assert.ok(r.stats.totals.Money>evaluate(current).objectiveScore.totals.Money)
})
test('feedback feeds the retained winner to every stage, including the next round and MCP',async()=>{
 const options={...opts,rounds:2,extraTrials:7}
 const a=generate({...options,objective:q})
 const b=await solve(B,q,options,()=>{},new AbortController().signal)
 check(a);check(b)
 assert.deepEqual(a.layout,b.layout)
 assert.equal(a.search.attempts,64*4+7)
 assert.deepEqual(a.search.stages.map(s=>[s.strategy,s.round]),[['research',1],['alns',1],['research',2],['alns',2]])
 assert.equal(a.search.stages[0].before,null)
 assert.equal(new Set(a.search.stages.map(t=>t.seed)).size,4)
 for(const t of a.search.stages)if(t.before)assert.ok(t.after.covered>=t.before.covered)
 const original=generate({...opts,objective:q,stages:['research']})
 assert.deepEqual(original.layout,generate({objective:q,strategy:'research',seed:117,compactRoads:true}).layout)
})
test('mixed methods preserve the chosen objective, current plan and bans even with a frontier stage',()=>{
 const current=row({populationFirst:false,priorities:['Knowledge','Money','Labor'],excluded:[3174,3191,3186]})
 const copy=structuredClone(current),stages=['refine','frontier','alns','research','alns']
 const r=generate({...opts,stages,current})
 check(r)
 assert.deepEqual(current,copy)
 assert.deepEqual(r.layout.objective,current.objective)
 assert.ok(!r.layout.items.some(o=>current.objective.excluded.includes(o.id)))
 assert.deepEqual(r.search.stages.map(o=>o.strategy),stages)
 assert.equal(r.search.stages[0].before.homes,current.items.length)
 const old=evaluate(current).objectiveScore
 assert.ok(!better(rank(old,current.objective,0),rank(r.stats,current.objective,r.layout.items.length-r.stats.homes)))
 if(r.points)assert.equal(r.points[r.selectedIndex].population,r.stats.people)
})
test('required types stay mandatory and the optional list can be closed',()=>{
 const current=row({required:[3527],allowOptional:false})
 current.items.push({id:3527,x:0,y:1,w:5,h:6})
 assert.ok(evaluate(current).objectiveScore.passes)
 const r=generate({...opts,stages:['research','alns','alns'],current})
 check(r)
 assert.ok(r.layout.items.some(o=>o.id===3527))
 assert.ok(r.layout.items.every(o=>isHome(o)||o.id===3527))
})
test('Albion feedback retains the actual marsh, gates, channels, tech and border homes',()=>{
 const settings={...q,region:'Celtic',home:6414,width:30,height:22}
 const r=generate({...opts,stages:['research','alns'],objective:settings,terrain:'border',tech:[unlock]})
 check(r)
 const current=structuredClone(r.layout)
 const t=generate({...opts,current,stages:['refine','frontier','research','alns']})
 check(t)
 for(const k of ['gates','channels','marsh','tech'])assert.deepEqual(t.layout[k],current[k])
 assert.ok(spansBorder(t.layout))
})
test('a single budget is shared and an interrupted sequence keeps the last validated winner',async()=>{
 const current=row(),options={...opts,current,rounds:2,budgetSeconds:1}
 let clock=0
 const limited=optimizePipeline(B,q,options,()=>clock+=2)
 check(limited)
 assert.ok(limited.search.elapsedMs<1100)
 assert.ok(limited.search.attempts>0)
 const stop=new AbortController()
 const stopped=await runPipeline(B,q,options,()=>stop.abort(),stop.signal)
 check(stopped)
 assert.equal(stopped.search.stopped,true)
 assert.ok(stopped.search.stages.length<=1)
 assert.ok(stopped.stats.people>=evaluate(current).objectiveScore.people)
 stop.abort()
 const cancelled=await runPipeline(B,q,options,()=>{},stop.signal)
 assert.deepEqual(cancelled.layout,current)
 assert.equal(cancelled.search.attempts,0)
})
test('reject invalid inputs and do not replace a disconnected saved layout with a new district',()=>{
 for(const extra of [{stages:[]},{stages:['moveOnly']},{stages:Array(9).fill('alns')},{rounds:0},
  {rounds:5},{rounds:1.5},{budgetSeconds:1,extraTrials:1},{minPopulation:5},{seed:0},{strategy:'research'}])
  assert.throws(()=>generate({...opts,objective:q,...extra}))
 assert.equal(generate({...opts,current:{...row(),roads:{}}}).reason,'Check layout')
})
test('stage controls and result labels are localized in all supported languages',()=>{
 for(const id of ['en','de','fr','es','it','pt-BR','pl','ru','ja','ko','zh-CN','zh-TW']){
  const strings=stageLabels(id)
  for(const key of Object.keys(stageLabels('en')))assert.ok(strings[key]?.length,id+' '+key)
 }
})
