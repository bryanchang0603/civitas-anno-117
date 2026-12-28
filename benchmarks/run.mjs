// Run from any checkout with npm ci and Node 22.14+. Print CSV to stdout.
import assert from 'node:assert/strict'
import {buildings,validate,evaluate} from '../mcp/model.mjs'
import {optimize} from '../client/optimizer.mjs'
import {cases} from './cases.mjs'
import original from './original.json' with {type:'json'}

const extraTrials=Number(process.argv[2]||128)
console.log('case,home,width,height,coverage,required,baseline,templates,refined,gainPct,baselineMs,templatesMs,refinedMs,attempts,evaluatedTemplates,evaluatedRefined,lastImprovement,moveOnly,moveMs,baseSources,refinedSources')
for(const [i,{objective:q,coverage}] of cases.entries()){
 const run=(extraTrials,strategy)=>{
  const r=optimize(buildings,q,{coverage,extraTrials,strategy})
  assert(r.stats?.passes)
  const v=validate(r.layout)
  assert(v.checks.passed&&v.roadNetworks===1)
  assert.deepEqual(evaluate(r.layout).objectiveScore,r.stats)
  return r
 }
 const start=run(0,'templates')
 assert.deepEqual([q.home,start.stats.covered,start.stats.people,start.stats.homes,start.trials],original[i])
 const [t,r]=i%2?[run(extraTrials,'templates'),run(extraTrials,'refine')]:[run(extraTrials,'refine'),run(extraTrials,'templates')].reverse()
 const m=run(extraTrials,'moveOnly')
 const sources=result=>result.layout.items.filter(o=>o.id!==q.home).map(o=>o.id).sort()
 assert.deepEqual(sources(m),sources(start))
 assert.deepEqual(m.layout.roads,start.layout.roads)
 assert.equal(m.search.attempts,r.search.attempts)
 assert.equal(t.search.attempts,r.search.attempts)
 assert.equal(r.search.baselineCovered,start.stats.covered)
 const gain=100*(r.stats.covered/start.stats.covered-1)
 console.log([i+1,q.home,q.width,q.height,coverage,q.required?.join('+')||'auto',start.stats.covered,
  t.stats.covered,r.stats.covered,gain.toFixed(2),start.search.elapsedMs,t.search.elapsedMs,r.search.elapsedMs,
  r.search.attempts,t.trials,r.trials,r.search.lastImprovement,m.stats.covered,m.search.elapsedMs,sources(start).length,sources(r).length].join(','))
}
