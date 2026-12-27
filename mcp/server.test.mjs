import assert from 'node:assert/strict'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {evaluate,validate,sampleFor} from './model.mjs'

const home={id:3087,x:0,y:0}
const bakery={id:3174,x:5,y:0}
const near={region:'Roman',items:[home,bakery]}
const far={...near,items:[home,{...bakery,x:30}]}

test('stdio handshake, discovery, all six tools, and recovery after rejected input',async t=>{
 const client=new Client({name:'civitas-tests',version:'1.0.0'})
 const transport=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('server.mjs',import.meta.url))]})
 await client.connect(transport)
 t.after(()=>client.close())
 const {tools}=await client.listTools()
 assert.equal(tools.length,6)
 assert.ok(tools.every(tool=>tool.annotations.readOnlyHint))
 async function call(name,args){
   const result=await client.callTool({name,arguments:args})
   assert.ok(!result.isError,result.content[0].text.slice(0,300))
   assert.deepEqual(result.structuredContent,JSON.parse(result.content[0].text))
   return result.structuredContent
 }
 const lookup=await call('list_buildings',{region:'Roman',ids:[3174],full:true})
 assert.equal(lookup.buildings[0].name,'Bakery')
 assert.equal((await call('list_research',{})).research.length,26)
 const {layout}=await call('example_layout',{region:'Roman'})
 assert.equal((await call('validate_layout',{layout})).buildings,73)
 const report=await call('analyze_layout',{layout,required:[3174],detail:true})
 assert.equal(report.matched,63)
 assert.equal(report.perHome.filter(h=>h.missing.length).length,5)
 const both=await call('compare_layouts',{layouts:[far,near],required:[3174]})
 assert.deepEqual(both.candidates.map(c=>c.deltaMatched),[0,1])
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
