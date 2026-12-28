// Every supported residence at every city level including neutral level 0.
// Default one quick search per case. No retries, safety or tolerance relaxation.
import assert from 'node:assert/strict'
import {buildings as B,validate,evaluate,generate} from '../mcp/model.mjs'
import {optimizeFrontier} from '../client/frontier/solver.mjs'
import {eligible,guards} from '../client/optimizer.mjs'
import {guardBound} from '../client/search/guard-bound.mjs'
import {levels} from '../client/search/city-data.mjs'
import {unlock} from '../client/drainage.mjs'

import {testLot} from './lot.mjs'
import {baselineRounds} from '../client/optimizer.mjs'
const mode=process.argv[3]||'radius'
const homes=Object.values(B).filter(b=>b.resident)
assert.equal(homes.length,14)
console.log('province,home,cityLevel,terrain,method,attempts,status,points,maxPopulation,maxIncome,minHealth,minFireSafety,minHappiness,channels,gates,width,height')
for(const d of homes){
 const region=d.regions[0],home=d.id
 if(process.argv[2]&&home!==+process.argv[2])continue
 for(let cityLevel=0;cityLevel<=levels[region].length;cityLevel++){
  if(process.argv[4]==='sample'&&![0,6,levels[region].length].includes(cityLevel))continue
  for(const terrain of region==='Celtic'?['dry','marsh','border']:['dry']){
   const tech=terrain==='dry'?[]:[unlock]
   const {width,height}=testLot(B,region,home,tech,mode)
   const q={region,home,width,height,cityLevel,priorities:['Money','Labor'],populationFirst:false}
   const bound=guardBound(q,eligible(B,region,home,tech),tech)
   const impossible=bound?.attributes??[]
   for(const method of terrain==='dry'?['refine','research','frontier']:['frontier']){
    const r=method==='frontier'?optimizeFrontier(B,q,{terrain,tech}):generate({strategy:method,objective:q,tech,extraTrials:method==='refine'?64-baselineRounds(q):0})
    assert.equal(r.search.attempts,method==='frontier'&&bound?0:64)
    if(method==='frontier')assert.deepEqual(r.bound,bound)
    const points=r.alternatives??(r.layout?[r]:[])
    assert.equal(Boolean(r.layout),Boolean(points.length))
    if(points.length)assert.deepEqual(impossible,[])
    const status=points.length?'verified':impossible.length?'guard-bound-'+impossible.join('+'):'not-found'
    let channels=0,gates=0
    for(const {layout,stats} of points){
     const v=validate(layout)
     assert(v.checks.passed&&v.roadNetworks===1&&stats.passes)
     assert.equal(layout.objective.cityLevel,cityLevel)
     assert.equal(layout.objective.home,home)
     assert.deepEqual(evaluate(layout).objectiveScore,stats)
     assert(stats.homes>0&&stats.missed*10<=stats.people&&guards.every(k=>stats.minimum[k]>0))
     if(terrain!=='dry'){
      const a=v.drainage
      assert(a.active>0&&a.total===a.active&&a.total<=a.capacity&&!a.overCapacity&&!a.wet&&!a.floodedItems.length)
      channels=a.total;gates=layout.gates.length
      const end=terrain==='border'?Math.floor(width/2):width
      assert.equal(Object.keys(layout.marsh).length,end*height)
      const houses=layout.items.filter(o=>o.id===home)
      assert(houses.some(o=>o.x+o.w<=end))
      if(terrain==='border')assert(houses.some(o=>o.x>=end))
      // A gate failure must actually affect the district.
      const broken=validate({...layout,gates:[]})
      assert(!broken.checks.drainage&&broken.floodedItems.length&&broken.drainage.disconnected===channels)
     }else assert(!Object.keys(layout.marsh??{}).length)
    }
    console.log([region,home,cityLevel,terrain,method,r.search.attempts,status,points.length,
     Math.max(0,...points.map(p=>p.stats.people)),Math.max(0,...points.map(p=>p.stats.totals.Money)),
     ...guards.map(k=>points.length?Math.min(...points.map(p=>p.stats.minimum[k])):''),channels,gates,width,height].join(','))
   }
  }
 }
}
