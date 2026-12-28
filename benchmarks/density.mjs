// Run in independent processes per residence. Point the optional second argument
// at a checkout of 4b19dd7 for the control. Both versions use the same judge.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {buildings as B,validate,evaluate} from '../mcp/model.mjs'
import {guards} from '../client/optimizer.mjs'
import {unlock} from '../client/drainage.mjs'
import {testLot} from './lot.mjs'

const [id,dir='.',limits='64,384,1536',seed='117',subset='all']=process.argv.slice(2)
const {optimizeFrontier}=await import(pathToFileURL(resolve(dir,'client/frontier/solver.mjs')))
const doubled=process.execArgv.some(arg=>arg.endsWith('double-range.mjs'))
assert(['all','levels','large','range'].includes(subset))
assert(!doubled||subset==='all','Run the reach experiment on the same paired lot sizes')
const read=suffix=>readFileSync(new URL('./levels'+suffix+'.csv',import.meta.url),'utf8').trim().split('\n').map(r=>r.split(',')).filter(r=>r[4]==='frontier'&&r[6]==='verified')
const old={legacy:read('-36x28'),radius:read(''),range:read('-range')}
const homes=Object.values(B).filter(d=>d.resident&&(!id||d.id===+id))
assert(homes.length)
const fields=['homes','sites','siteArea','roads','missed','servicePeople','productionPeople','serviceIncome','productionIncome']
console.log(['region','home','level','terrain','width','height','seed','attempts','points','population','income',...['p','i'].flatMap(p=>fields.map(f=>p+'_'+f))].join(','))
for(const d of homes){
 const home=d.id,region=d.regions[0]
 const max=Math.max(...old.radius.filter(r=>+r[1]===home).map(r=>+r[2]))
 const feasible=Array.from({length:max+1},(_,i)=>i)
 const levels=subset==='range'?[...new Set(old.range.filter(r=>+r[1]===home).map(r=>+r[2]))]:
  feasible.filter(k=>subset==='levels'||k%6===0||k===max)
 const modes=subset==='range'?['range']:subset==='all'?['legacy','radius']:['radius']
 const terrains=region==='Celtic'?['border','dry','marsh']:['dry']
 for(const cityLevel of levels)for(const terrain of terrains){
  const tech=terrain==='dry'?[]:[unlock]
  for(const mode of modes){
   const ref=old[mode].find(r=>+r[1]===home&&+r[2]===cityLevel&&r[3]===terrain)
   const {width,height}=doubled&&mode==='radius'?{width:+ref[15],height:+ref[16]}:testLot(B,region,home,tech,mode)
   const q={region,home,width,height,cityLevel,priorities:['Money','Labor'],populationFirst:false}
   let prev=[0,0]
   for(const attempts of limits.split(',').map(Number)){
    const r=optimizeFrontier(B,q,{terrain,tech,seed:+seed,extraTrials:attempts-64})
    assert.equal(r.search.attempts,attempts)
    const points=r.alternatives
    assert(points.length,[home,cityLevel,terrain,mode,attempts].join('/'))
    const p=points.at(-1),i=points[0],values=[p.stats.people,i.stats.totals.Money]
    assert(values.every((v,k)=>v>=prev[k]))
    prev=values
    if(!doubled&&dir!=='.'&&attempts===64&&+seed===117){
     assert.deepEqual(values,ref.slice(8,10).map(Number))
    }
    for(const {layout,stats} of new Set([p,i])){
     const v=validate(layout)
     assert(v.checks.passed&&v.roadNetworks===1&&stats.passes)
     assert.deepEqual(evaluate(layout).objectiveScore,stats)
     assert(stats.homes>0&&stats.missed*10<=stats.people&&guards.every(k=>stats.minimum[k]>0))
     if(terrain!=='dry'){
      const a=v.drainage
      assert(a.active>0&&a.total===a.active&&!a.wet&&!a.floodedItems.length)
      const houses=layout.items.filter(o=>o.id===home)
      if(terrain==='border')assert(houses.some(o=>o.x+o.w<=Math.floor(width/2))&&houses.some(o=>o.x>=Math.floor(width/2)))
     }
    }
    function audit({layout,stats,parts}){
     const sites=layout.items.filter(o=>o.id!==home)
     return [stats.homes,sites.length,sites.reduce((s,o)=>s+o.w*o.h,0),Object.keys(layout.roads).length,stats.missed,
      parts.services.Population,parts.production.Population,parts.services.Money,parts.production.Money]
    }
    console.log([region,home,cityLevel,terrain,width,height,seed,attempts,points.length,...values,...audit(p),...audit(i)].join(','))
   }
  }
 }
}
