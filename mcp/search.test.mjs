import test from 'node:test'
import assert from 'node:assert/strict'
import {buildings as B,validate,evaluate} from './model.mjs'
import {createSearch,optimize,runSearch} from '../client/optimizer.mjs'
import {rank,better} from '../client/search/objective.mjs'
import {cases} from '../benchmarks/cases.mjs'
import original from '../benchmarks/original.json' with {type:'json'}

const {objective:q,coverage}=cases[4]
test('frozen baseline, reproducible improvements and a fixed roster',()=>{
 const base=optimize(B,q,{coverage})
 assert.deepEqual([q.home,base.stats.covered,base.stats.people,base.stats.homes,base.trials],original[4])
 const extraTrials=128
 const more=optimize(B,q,{coverage,extraTrials})
 assert.equal(more.search.attempts,base.search.attempts+extraTrials)
 assert.equal(more.search.baselineCovered,base.stats.covered)
 assert.ok(more.stats.covered>base.stats.covered)
 assert.deepEqual(more.layout,optimize(B,q,{coverage,extraTrials}).layout)
 const fixed=optimize(B,q,{coverage,extraTrials,strategy:'moveOnly'})
 const sources=r=>r.layout.items.filter(o=>o.id!==q.home).map(o=>o.id).sort()
 assert.deepEqual(sources(fixed),sources(base))
 assert.deepEqual(fixed.layout.roads,base.layout.roads)
 for(const r of [more,fixed]){
  assert.ok(validate(r.layout).checks.passed)
  assert.deepEqual(evaluate(r.layout).objectiveScore,r.stats)
 }
})
test('time limit includes baseline, and different budget types cannot be combined',()=>{
 let now=0
 const s=createSearch(B,q,{budgetSeconds:1},()=>now)
 assert.ok(s.step())
 now=1000
 assert.ok(!s.step())
 const r=s.finish()
 assert.equal(r.search.attempts,1)
 assert.equal(r.search.baselineComplete,false)
 assert.equal(r.search.elapsedMs,1000)
 for(const options of [{budgetSeconds:301},{budgetSeconds:-1},{extraTrials:1.5},{budgetSeconds:1,extraTrials:1},{strategy:'bad'}])
  assert.throws(()=>createSearch(B,q,options),/Invalid search budget/)
})
test('cooperative stop keeps and validates the best completed layout',async()=>{
 const abort=new AbortController()
 const r=await runSearch(B,q,{coverage,budgetSeconds:10},s=>{
  if(s.bestCovered!==null)abort.abort()
 },abort.signal)
 assert.ok(r.search.stopped&&r.stats.passes)
 assert.deepEqual(evaluate(r.layout).objectiveScore,r.stats)
})
test('switching priority order can favor a smaller covered population',()=>{
 const a={covered:40,totals:{Knowledge:5},people:40,homes:4}
 const b={...a,covered:35,totals:{Knowledge:6}}
 for(const populationFirst of [true,false]){
  const options={populationFirst,priorities:['Knowledge']}
  assert.equal(better(rank(a,options,2),rank(b,options,2)),populationFirst)
 }
})
