// Alternate order to spread warm-up effects. The budget includes construction.
import assert from 'node:assert/strict'
import {buildings,validate,evaluate} from '../mcp/model.mjs'
import {optimize} from '../client/optimizer.mjs'
import {cases} from './cases.mjs'
const budgetSeconds=Number(process.argv[2]||1)
console.log('case,seconds,templates,refined,templatesAttempts,refinedAttempts,templatesMs,refinedMs,templatesComplete,refinedComplete')
for(const [i,{objective:q,coverage}] of cases.entries()){
 const results={}
 for(const strategy of i%2?['refine','templates']:['templates','refine']){
  const r=results[strategy]=optimize(buildings,q,{coverage,budgetSeconds,strategy})
  if(r.layout){
   assert(r.stats.passes&&validate(r.layout).checks.passed)
   assert.deepEqual(evaluate(r.layout).objectiveScore,r.stats)
  }
 }
 const {templates:a,refine:b}=results
 console.log([i+1,budgetSeconds,a.stats?.covered,b.stats?.covered,a.search.attempts,b.search.attempts,
  a.search.elapsedMs,b.search.elapsedMs,a.search.baselineComplete,b.search.baselineComplete].join(','))
}
