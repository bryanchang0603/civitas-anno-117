import assert from 'node:assert/strict'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {evaluate,validate,sampleFor} from './model.mjs'

const home={id:3087,x:0,y:0}
const bakery={id:3174,x:5,y:0}
const near={region:'Roman',operational:false,items:[home,bakery]}
const far={...near,items:[home,{...bakery,x:30}]}

test('stdio handshake, discovery, all seven tools, and recovery after rejected input',async t=>{
 const client=new Client({name:'civitas-tests',version:'1.0.0'})
 const transport=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('server.mjs',import.meta.url))]})
 await client.connect(transport)
 t.after(()=>client.close())
 const {tools}=await client.listTools()
 assert.equal(tools.length,7)
 assert.ok(tools.every(tool=>tool.annotations.readOnlyHint))
 async function call(name,args){
   const result=await client.callTool({name,arguments:args})
   assert.ok(!result.isError,result.content[0].text.slice(0,300))
   assert.deepEqual(result.structuredContent,JSON.parse(result.content[0].text))
   return result.structuredContent
 }
 const opt=await call('optimize_layout',{objective:{region:'Roman',home:3087,width:30,height:24,required:[3174,3527]}})
 assert.ok(opt.stats.passes&&opt.stats.covered>0)
 assert.deepEqual((await call('analyze_layout',{layout:opt.layout})).objectiveScore,opt.stats)
 assert.ok((await call('validate_layout',{layout:opt.layout})).checks.passed)
 const objective={region:'Roman',home:3087,width:24,height:20}
 const picked=await call('optimize_layout',{objective:{...objective,home:3141,required:[3527],excluded:[3174],
  allowOptional:true,excludeNegative:true,requireBoosts:false},tech:['Market Forces'],compactRoads:true})
 assert.ok(picked.stats.passes&&picked.space.after<=picked.space.before)
 assert.deepEqual(picked.layout.tech,['Market Forces'])
 assert.ok(picked.layout.items.some(o=>o.id===3527)&&picked.layout.items.every(o=>o.id!==3174))
 assert.deepEqual((await call('analyze_layout',{layout:picked.layout})).objectiveScore,picked.stats)
 const repaired=await call('optimize_layout',{strategy:'alns',current:picked.layout,compactRoads:true})
 assert.equal(repaired.search.fromCurrent,true)
 assert.deepEqual(repaired.layout.tech,picked.layout.tech)
 assert.deepEqual((await call('analyze_layout',{layout:repaired.layout})).objectiveScore,repaired.stats)
 const pipeline=await call('optimize_layout',{strategy:'pipeline',current:picked.layout,stages:['research','alns'],rounds:2})
 assert.deepEqual(pipeline.search.stages.map(s=>s.strategy),['research','alns','research','alns'])
 assert.deepEqual(evaluate(pipeline.layout).objectiveScore,pipeline.stats)
 assert.equal(pipeline.alternatives,undefined)
 const extra=await call('optimize_layout',{objective,extraTrials:8,strategy:'moveOnly'})
 assert.equal(extra.search.attempts,extra.search.baselineAttempts+8)
 assert.equal(extra.search.baselineSources,extra.search.bestSources)
 assert.ok((await client.callTool({name:'optimize_layout',arguments:{objective,extraTrials:1,budgetSeconds:1}})).isError)
 const experimental=await call('optimize_layout',{objective,strategy:'research',seed:961,extraTrials:10})
 assert.equal(experimental.search.strategy,'research')
 assert.equal(experimental.search.seed,961)
 assert.equal(experimental.search.attempts,74)
 assert.ok(experimental.stats.passes&&experimental.search.retainedRoads<=experimental.search.potentialRoads)
 assert.deepEqual((await call('analyze_layout',{layout:experimental.layout})).objectiveScore,experimental.stats)
 assert.ok((await client.callTool({name:'optimize_layout',arguments:{objective,seed:961}})).isError)
 const frontier=await call('optimize_layout',{objective:{...objective,cityLevel:3},strategy:'frontier',minPopulation:1})
 assert(frontier.points.length>0&&!frontier.alternatives)
 assert.equal(frontier.stats.city.effects.FireSafety,-.5)
 assert.deepEqual((await call('analyze_layout',{layout:frontier.layout})).objectiveScore,frontier.stats)
 const mixed=await call('optimize_layout',{objective:{region:'Celtic',home:6471,width:36,height:28,cityLevel:6},
  strategy:'frontier',terrain:'border',tech:['Marsh Drainage']})
 assert((await call('validate_layout',{layout:mixed.layout})).drainage.active>0)
 const lookup=await call('list_buildings',{region:'Roman',ids:[3174],full:true})
 assert.equal(lookup.buildings[0].name,'Bakery')
 assert.equal((await call('list_research',{})).research.length,26)
 const {layout}=await call('example_layout',{region:'Roman'})
 assert.equal((await call('validate_layout',{layout})).buildings,73)
 const checked=await call('analyze_layout',{layout,required:[3174]})
 assert.equal(checked.matched,0)
 assert(checked.rules.missingWarehouse>0)
 const report=await call('analyze_layout',{layout:{...layout,buildRules:false},required:[3174],detail:true})
 assert.equal(report.matched,63)
 assert.equal(report.perHome.filter(h=>h.missing.length).length,5)
 const both=await call('compare_layouts',{layouts:[far,near],required:[3174]})
 assert.deepEqual(both.candidates.map(c=>c.deltaMatched),[0,1])
 assert.equal(both.candidates[1].checks.roads,false)
 assert.equal(both.candidates[1].operationalMatched,0)
 const route=await call('analyze_layout',{layout:{...near,buildRules:false,operational:true,coverage:'road',roads:{'3,0':'Dirt Road','4,0':'Paved Road'}},paths:true})
 assert.deepEqual(route.perHome[0].effects[0].route.path,['4,0','3,0'])
 assert.equal(route.perHome[0].effects[0].route.distance,5/3)
 const error=await client.callTool({name:'analyze_layout',arguments:{layout:{...near,items:[home,home]}}})
 assert.equal(error.isError,true)
 const albion=(await call('example_layout',{region:'Celtic'})).layout
 assert.equal((await call('validate_layout',{layout:albion})).drainage.active,38)
})
test('shared planner research, road models, overlaps and flood risks',()=>{
 const roman=sampleFor('Roman')
 assert.equal(evaluate(roman,[3174,3187,3199,4831]).matched,25)
 assert.equal(evaluate(roman,[3527]).matched,68)
 assert.equal(evaluate({...near,coverage:'connected'}).matched,0)
 const connected={...near,roads:{'3,0':'Dirt Road','4,0':'Paved Road'},coverage:'road'}
 const r=evaluate(connected,[3174],true)
 assert.equal(r.matched,1)
 assert.ok(Math.abs(r.perHome[0].effects[0].distance-5/3)<1e-10)
 const albion=sampleFor('Celtic')
 assert.equal(validate({...albion,tech:[...albion.tech,'Raising Sluices']}).drainage.capacity,155)
 assert.ok(evaluate({...albion,tech:[]}).floodedItems.length>0)
 assert.equal(validate({region:'Egyptian',items:[{id:149684,x:-2,y:1}]}).buildings,1)
 assert.equal(evaluate({region:'Roman',items:[]}).fraction,0)
})
test('reject invalid input without evaluating impossible candidates',()=>{
 for(const bad of [{...near,items:[home,{...bakery,x:2}]},{...near,roads:{'2,0':'Paved Road'}},
  {...near,items:[{...home,w:4,h:4}]},{...near,items:[{...home,id:6414}]},{...near,tech:['invented']},
  {...near,roads:{'00,0':'Paved Road'}},{...near,channels:{'1,1':true}},{...near,tech:['Marsh Drainage']}])
   assert.throws(()=>validate(bad))
 assert.throws(()=>evaluate(near,[3174,3174]))
 assert.throws(()=>evaluate(near,[3087]))
 assert.equal(validate({...near,items:[{...bakery,rotated:true}]}).buildings,1)
})
test('separate road access, network reach and potential radius',()=>{
 const layout={region:'Roman',items:[home,bakery]}
 assert.equal(evaluate(layout).matched,0)
 assert.equal(evaluate(near).operationalMatched,0)
 assert.equal(validate(layout).checks.roads,false)
 const split={...layout,roads:{'0,-1':'Dirt Road','5,-1':'Dirt Road'}}
 assert.equal(evaluate(split).matched,1)
 assert.equal(evaluate({...split,coverage:'connected'}).matched,0)
 assert.equal(evaluate({...split,coverage:'road'}).matched,0)
 const market={region:'Roman',items:[{id:3527,x:0,y:0},{id:3087,x:35,y:1}],
  roads:Object.fromEntries(Array.from({length:30},(_,i)=>[(5+i)+',1','Paved Road']))}
 assert.equal(evaluate(market,[3527]).matched,1)
 assert.equal(evaluate({...market,roadCost:'uniform'},[3527]).matched,0)
 assert.equal(evaluate({...market,roadCost:'uniform',tech:['Market Forces']},[3527]).matched,1)
})
test('a dry home cannot receive operational effects from a flooded brewery or vice versa',()=>{
 const p={region:'Celtic',items:[{id:6414,x:0,y:0},{id:5570,x:5,y:0}],roads:{'3,0':'Paved Road','4,0':'Paved Road'}}
 for(const k of ['5,0','0,0']){
  const layout={...p,marsh:{[k]:true}}
  const r=evaluate(layout,[5570],true)
  assert.equal(r.checks.roads,true)
  assert.equal(r.checks.drainage,false)
  assert.equal(r.homes,1)
  assert.equal(r.matched,0)
  assert.deepEqual(r.perHome[0].missing,[5570])
  const potential=evaluate({...layout,operational:false},[5570])
  assert.equal(potential.matched,1)
  assert.equal(potential.operationalMatched,0)
 }
 const route=evaluate({...p,coverage:'road',marsh:{'4,0':true}},[5570],true,true).perHome[0].effects[0].route
 assert.equal(route.distance,5/3)
 assert.deepEqual(route.materials,{'Marsh Walkway':1,'Paved Road':1})
})
