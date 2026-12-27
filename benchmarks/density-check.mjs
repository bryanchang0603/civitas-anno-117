// Recheck both the old small-lot reference and all safety-bound cases using
// the current solver. Any changed endpoint invalidates the paired comparison.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildings as B,validate,evaluate} from '../mcp/model.mjs'
import {unlock} from '../client/drainage.mjs'
import {optimizeFrontier} from '../client/frontier/solver.mjs'
import {testLot} from './lot.mjs'

const rows=readFileSync(new URL('./levels-36x28.csv',import.meta.url),'utf8').trim().split('\n')
 .map(r=>r.split(',')).filter(r=>r[4]==='frontier'&&(!process.argv[2]||+process.argv[2]===+r[1]))
let checked=0,bounds=0
for(const row of rows){
 const [region,id,level,terrain]=row,home=+id,cityLevel=+level
 const tech=terrain==='dry'?[]:[unlock],options={tech,terrain,seed:117}
 const q={safetyScope:'home',region,home,cityLevel,width:36,height:28}
 const r=optimizeFrontier(B,q,options)
 if(row[6].startsWith('guard-bound-')){
  for(const result of [r,optimizeFrontier(B,{...q,...testLot(B,region,home,tech)},options)]){
   assert.equal(result.search.attempts,0)
   assert.equal('guard-bound-'+result.bound.attributes.join('+'),row[6])
  }
  bounds++;continue
 }
 assert.equal(row[6],'verified')
 assert.equal(r.search.attempts,64)
 assert.deepEqual([r.points.length,r.points.at(-1).population,r.points[0].income],row.slice(7,10).map(Number))
 for(const {layout,stats} of new Set([r.alternatives[0],r.alternatives.at(-1)])){
  assert(validate(layout).checks.passed&&stats.passes)
  assert.deepEqual(evaluate(layout).objectiveScore,stats)
 }
 checked++
}
assert(rows.length)
if(!process.argv[2])assert.deepEqual([checked,bounds],[701,33])
console.log(process.argv[2]||'all',checked,bounds)
