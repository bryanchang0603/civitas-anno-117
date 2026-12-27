import assert from 'node:assert/strict'
import test from 'node:test'
import {buildings as B,validate,evaluate} from './model.mjs'
import {makeScreen} from '../client/frontier/screen.mjs'
import {makeBlocks} from '../client/frontier/blocks.mjs'
import {strips,makePacking} from '../client/frontier/packing.mjs'
import {makeTerrain} from '../client/frontier/terrain.mjs'
import {optimizeFrontier} from '../client/frontier/solver.mjs'
import {eligible,objective} from '../client/optimizer.mjs'
import {evaluateTrial} from '../client/search/evaluation.mjs'
import {district} from '../client/infrastructure.mjs'
import {unlock,upgrade} from '../client/drainage.mjs'
import {margins,insertionGain} from '../client/frontier/margins.mjs'

const roman={region:'Roman',home:3087,width:45,height:45}
const settings={priorities:['Money','Labor'],populationFirst:false}
const paved={road:'Paved Road',tech:[],roadCost:'weighted',coverage:'radius',name:'Test'}
const compare=(plan,q,screen)=>{
 const compact=screen.analyze(plan)
 assert(compact)
 const full=district(plan,B)
 for(const h of compact.houses){
  const hits=a=>a.incoming.get(h).map(e=>[e.s.o,e.applied.map(f=>f.id)])
  assert.deepEqual(hits(compact),hits(full))
 }
 assert.deepEqual(evaluateTrial(plan,B,q,compact),evaluateTrial(plan,B,q,full))
}

test('compact reach agrees at road boundaries, across costs and coverage modes',()=>{
 const q=objective({...roman,...settings,width:90,height:8},B)
 for(const road of ['Dirt Road','Paved Road','Marble Road','Marsh Walkway']){
  for(const roadCost of ['uniform','weighted'])for(const coverage of ['road','connected','radius']){
   const base={...paved,road,roadCost,coverage}
   const screen=makeScreen(B,q,base)
   const site={id:3527,x:0,y:2,w:5,h:6}
   const homes=Array.from({length:28},(_,i)=>({id:q.home,x:5+3*i,y:2,w:3,h:3}))
   const roads=Object.fromEntries(Array.from({length:q.width},(_,x)=>[x+',1',road]))
   const p={...base,items:[site,...homes],region:q.region,roads,objective:q}
   compare(p,q,screen)
   const prior={...p,items:homes}
   const parent={layout:prior,...margins(district(prior,B),q)}
   const value=(net)=>insertionGain(parent,site,B[3527],'Population',net)
   assert.equal(value(screen.network(prior)),value())
   const cut={...roads};delete cut['35,1']
   assert.equal(screen.analyze({...p,roads:cut}),undefined)
   const mixed={...roads,'20,1':road==='Paved Road'?'Dirt Road':'Paved Road'}
   assert.equal(screen.analyze({...p,roads:mixed}),undefined)
   assert.equal(screen.analyze({...p,tech:['different']}),undefined)
  }
 }
})

test('strip dynamic programming picks two disjoint homes over a tempting central one',()=>{
 const candidates=[[0,0,4],[1,0,7],[3,0,4],[0,2,11],[0,3,5],[3,3,5]]
 for(const swap of [false,true]){
  const rows=candidates.map(([x,y,value])=>({home:swap?{x:y,y:x}:{x,y},value}))
  const answer=strips(rows,6,6,swap)
  assert.deepEqual(answer.map(r=>r.value).sort(),[4,4,5,5])
 }
})

test('block starts, cached drainage and strip packing respect the full spatial model',()=>{
 for(const [home,terrain] of [[3087,'dry'],[6414,'marsh'],[6471,'border'],[150586,'dry']]){
  const q=objective({...settings,region:B[home].regions[0],home,width:47,height:44,cityLevel:12},B)
  const base={...paved,tech:terrain==='dry'?[]:[unlock,upgrade]}
  const land=makeTerrain(q,terrain,base.tech,base.road)
  const screen=makeScreen(B,q,base,land)
  const blocks=makeBlocks(q,eligible(B,q.region,q.home,base.tech),base,land)
  let plan=blocks(0)
  assert(plan)
  if(land)plan=land.project(plan)
  compare(plan,q,screen)
  const parent=evaluateTrial(plan,B,q)
  assert(parent?.stats.passes)
  const before=JSON.stringify(parent.layout)
  const repair=makePacking(q,screen)
  for(const axis of ['Money','Population']){
   const next=repair(parent,axis)
   assert(next)
   assert.equal(repair(parent,axis),undefined)
   assert.equal(JSON.stringify(parent.layout),before)
   compare(next,q,screen)
   const result=evaluateTrial(next,B,q)
   assert(result.stats.passes)
   const v=validate(result.layout)
   assert(v.checks.passed&&v.roadNetworks===1)
   if(land){
    assert(land.meets(result.layout))
    assert(v.drainage.active>0&&!v.drainage.wet)
    assert.equal(screen.analyze({...next,gates:[]}),undefined)
    assert(!validate({...result.layout,gates:[]}).checks.passed)
   }
  }
 }
})

test('large-lot packing can improve both endpoints without increasing the budget',()=>{
 const q={...roman,cityLevel:18,safetyScope:'home'}
 const reference=optimizeFrontier(B,q,{blocks:false})
 assert.equal(reference.points.at(-1).population,81)
 const quick=optimizeFrontier(B,q)
 const longer=optimizeFrontier(B,q,{extraTrials:64})
 assert.equal(quick.search.attempts,64)
 assert.equal(longer.search.attempts,128)
 assert(quick.points.at(-1).population>reference.points.at(-1).population)
 assert(quick.points[0].income>reference.points[0].income)
 assert(longer.points.at(-1).population>=quick.points.at(-1).population)
 assert(longer.points[0].income>=quick.points[0].income)
 for(const {layout,stats} of longer.alternatives){
  assert.deepEqual(evaluate(layout).objectiveScore,stats)
  assert(stats.passes&&stats.missed*10<=stats.people)
 }
 const manual={...roman,required:[3174,3187,3199,4831],tolerance:0,cityLevel:6}
 const tested=optimizeFrontier(B,manual,{extraTrials:64})
 assert(tested.points.length)
 for(const {layout,stats} of tested.alternatives){
  assert(stats.passes&&!stats.missed)
  assert(manual.required.every(id=>layout.items.some(o=>o.id===id)))
  assert.equal(validate(layout).roadNetworks,1)
 }
})
