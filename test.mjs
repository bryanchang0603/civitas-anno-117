import assert from 'node:assert/strict'
import {sample,analyze,spec,xy} from './client/engine.mjs'
import data from './client/data.json' with {type:'json'}
const B=data.buildings,p={...sample(B),coverage:"radius"},base=analyze(p,B)
assert.equal(base.houses.length,68)
assert.deepEqual(base.sources.map(s=>s.hits.size),[63,45,34,59,68])
const after=analyze({...p,tech:['Sewing Circles']},B)
assert.equal(after.types.get(3187).hits.size,45)
assert.equal(after.sources[1].fx[1].attrs.Knowledge,1)
assert.equal(after.sources[0].fx.length,base.sources[0].fx.length)
assert.equal(spec(B[3171],[]).fx.length,0)
assert.equal(spec(B[3171],['Thermopolia']).fx[0].attrs.Population,1)
assert.equal(spec(B[3527],['Market Forces']).r,35)
const scenario={items:[{id:3527,x:0,y:0,w:5,h:6},{id:3087,x:35,y:1,w:3,h:3}],roads:{},tech:[]}
for(let x=5;x<35;x++)scenario.roads[xy(x,1)]='Dirt Road'
const check=n=>assert.equal(analyze(scenario,B).sources[0].hits.size,n)
check(0);scenario.tech=['Market Forces'];check(1)
scenario.tech=[];for(let x=5;x<35;x++)scenario.roads[xy(x,1)]='Paved Road'
check(1);delete scenario.roads['10,1'];check(0)
const multi=analyze({...p,items:[...p.items,{id:3174,x:-20,y:-13,w:4,h:5}]},B)
assert.equal(multi.types.get(3174).list.length,2)
assert.ok(multi.types.get(3174).hits.size<68)
for(let d of Object.values(B)){
 assert.ok(d.w>0&&d.h>0)
 for(let t of d.tech)assert.ok(data.technologies[t.name].buildings.includes(d.id))
}
console.log('Passed sample, scope, overlap, technology, road connectivity and catalog checks')
assert.equal(base.houses.filter(h=>[3174,3187,3199,4831].every(id=>base.types.get(id).hits.has(h))).length,25)

const home={id:3087,x:6,y:0,w:3,h:3},oven={id:3174,x:0,y:0,w:4,h:5}
const plan={items:[oven,home],roads:{},tech:[]}
const covered=(coverage="road")=>analyze({...plan,coverage},B).incoming.get(home).length
assert.equal(covered(),0)
assert.equal(covered('radius'),1)
assert.equal(covered('connected'),0)
plan.roads['4,0']='Dirt Road'
plan.roads['5,1']='Dirt Road'
assert.equal(covered(),0)
plan.roads['5,0']='Dirt Road'
assert.equal(covered(),1)
assert.equal(covered('connected'),1)
plan.roads={}
for(let y=0;y<=15;y++)for(let x of [3,6])if(y>=5)plan.roads[xy(x,y)]='Dirt Road'
for(let y=3;y<=4;y++)plan.roads[xy(6,y)]='Dirt Road'
for(let x=4;x<=5;x++)plan.roads[xy(x,15)]='Dirt Road'
assert.equal(covered(),0)
assert.equal(covered('connected'),1)
for(let k in plan.roads)plan.roads[k]='Marble Road'
assert.equal(covered(),1)
assert.equal(Object.values(B).filter(d=>d.iconPath).length,352)
console.log('Passed production isolation, diagonal, detour, road material, and icon mapping tests')
import {matchImages} from './client/images.mjs'
const imageFiles=[{name:'ICON_3D_BREAD_GOODS.PNG',size:900},{name:'123.rda',size:900}]
assert.equal(matchImages(imageFiles,B).get(3174),imageFiles[0])
assert.equal(matchImages(imageFiles,B).get(5960),imageFiles[0])
assert.equal(matchImages([{name:'3174.png',size:200}],B).size,1)
assert.equal(matchImages(imageFiles.slice(1),B).size,0)
console.log('Passed shared, GUID and unsupported file checks')

import {layers} from './client/engine.mjs'
assert.equal(analyze(plan,B).incoming.get(home)[0].layer.road,false)
assert.equal(layers(B[182854],[])[0].road,true)
assert.equal(layers(B[3527],[])[0].road,true)
assert.equal(layers(B[3174],[])[0].road,false)
assert.deepEqual(layers(B[30754],["Vulcan's Vigiles"]).map(l=>[l.r,l.road]),[[30,true],[26,false]])
console.log('Verified game scopes and research-specific exceptions')
import {fixture} from './fixture.mjs'
import {findIcons,decoder} from './client/archive.mjs'
import {readFileSync} from 'node:fs'
let file=fixture(),res=await findIcons([file],B)
assert.equal(res.found.size,1)
let record=[...res.found.values()][0]
assert.ok(record.ids.includes(3174))
const decode=await decoder(readFileSync('client/blocks.wasm'))
let decoded=await decode(record)
assert.equal(decoded.pixels.length,64)
console.log('Virtual RDA',file.size,'bytes, read',file.bytes,'bytes, 64-bit lookup and BC7 decode passed')

import {straight,speed,routes} from './client/engine.mjs'
import {gate,drainage,changeResearch,unlock,upgrade,readTerrain,albionSample,streets} from './client/drainage.mjs'
import {bounds,lineBounds,pick,subtract,moveArea} from './client/edit.mjs'
assert.deepEqual(straight(0,3,3,4),[[0,3],[1,3],[2,3],[3,3]])
assert.deepEqual(straight(0,0,1,-3),[[0,0],[0,-1],[0,-2],[0,-3]])
assert.deepEqual(straight(-4,3,6,1,3,3),[[-4,3],[-1,3],[2,3],[5,3]])
assert.equal(lineBounds(1,1,12,4).h,1)
assert.equal(lineBounds(0,0,2,7).w,1)
for(const [r,expected] of [['Dirt Road',10],['Paved Road',15],['Marble Road',15],['Marsh Walkway',10]]){
 const roads=Object.fromEntries(straight(1,0,20,0).map(([x,y])=>[xy(x,y),r]))
 assert.equal(routes({x:0,y:0,w:1,h:1},roads,10).size,expected)
 assert.equal(speed(r),expected/10)
}
const line=Object.fromEntries(straight(1,0,20,0).map(([x,y])=>[xy(x,y),x<5?'Dirt Road':'Marble Road']))
assert.equal(routes({x:0,y:0,w:1,h:1},line,10).size,13)
const fen=albionSample(),sampleWater=drainage(fen)
assert.equal(sampleWater.active.size,38)
assert.equal(sampleWater.atRisk.size,0)
assert(sampleWater.dry.has('0,8'))
assert(!sampleWater.dry.has('0,9'))
assert(!sampleWater.dry.has('17,8'))
const cut=pick(fen,bounds(-6,0,-6,0),true),broken=subtract(fen,cut)
assert.equal(cut.roads.length,0)
assert(broken.roads['-6,0'])
assert.equal(drainage(broken).disconnected,22)
assert(drainage(broken).atRisk.size>0)
assert.equal(streets(broken,drainage(broken))['7,4'],'Marsh Walkway')
assert.equal(streets(fen,sampleWater)['7,4'],'Paved Road')
const canal={region:'Celtic',channels:{},marsh:{},gates:[gate(-3,-1)],items:[],roads:{},tech:[unlock]}
for(let i=0;i<135;i++)canal.channels[xy(i,0)]=canal.marsh[xy(i,0)]=true
let state=drainage(canal)
assert.equal(state.active.size,75)
assert.equal(state.excess,60)
assert(state.active.has('74,0')&&!state.active.has('75,0'))
canal.gates.push(gate(135,-1))
assert.equal(drainage(canal).active.size,135)
canal.gates.pop()
changeResearch(canal,upgrade,true)
assert.equal(drainage(canal).capacity,155)
assert.equal(drainage(canal).active.size,135)
changeResearch(canal,unlock,false)
assert.equal(drainage(canal).active.size,0)
assert(!canal.tech.includes(upgrade))
const restored={...fen,gates:[],channels:{},marsh:{}}
readTerrain(JSON.parse(JSON.stringify(fen)),restored)
assert.deepEqual(restored,fen)
const s=pick(fen,bounds(-18,-7,-12,-6))
assert.equal(s.items.length,3)
assert.equal(subtract(fen,s).items.length,fen.items.length-3)
assert.equal(moveArea(fen,s,3,0),null)
assert.equal(moveArea(fen,s,0,-3),null)
const moved=moveArea(fen,s,0,-12)
assert.equal(moved.items.length,fen.items.length)
assert.equal(moved.items.at(-1).y,-19)
assert.deepEqual(fen,albionSample())
assert.equal(drainage(subtract(fen,pick(fen,bounds(-23,0,-23,0)))).active.size,0)
console.log('Passed straight strokes, mixed road reach, marsh recovery, research, pooling, crossings, saved terrain and area edits')

import {needGroups,byNeed,matchesBuilding} from './client/catalog.mjs'
const regional=(r,g)=>Object.values(B).filter(b=>b.regions.includes(r)&&b.group===g)
for(const r of ['Roman','Celtic','Egyptian'])for(const group of ['Production','Services']){
 const all=regional(r,group),nested=needGroups(all)
 assert(all.every(d=>byNeed(d)&&d.catalog.classes.length))
 assert.deepEqual(new Set(nested.flatMap(g=>[...g.ids])),new Set(all.map(d=>d.id)))
 for(const g of nested){
  for(const stage of ['raw','final']){
   const ids=g[stage].map(i=>i.d.id)
   assert.equal(new Set(ids).size,ids.length)
  }
  if(group==='Services')assert.equal(g.raw.length,0)
 }
}
const chain=(r,q)=>needGroups(regional(r,'Production'),q)
const rawNames=grp=>grp.raw.map(({d})=>d.name)
const [bread]=chain('Roman','bread')
assert.equal(bread.need,'Food')
assert.deepEqual(rawNames(bread),['Wheat Farm','Grain Mill'])
assert.deepEqual(bread.final.map(i=>i.d.name),['Bakery'])
assert.equal(bread.raw[1].d.catalog.kind,'Intermediate Product')
assert.deepEqual(rawNames(chain('Celtic','beer')[0]),['Barley Farm','Malthouse'])
assert(chain('Egyptian','scribing sets')[0].raw.some(i=>i.d.name==='Papyrus Maker'))
const hive=chain('Roman','apiary')
assert.deepEqual(hive.map(g=>g.need),['Food','Household'])
assert.equal(new Set(hive.flatMap(g=>[...g.ids])).size,1)
assert.equal(chain('Roman','fashion raw materials').every(g=>!g.final.length),true)
assert.equal(needGroups(regional('Roman','Services'),'temple')[0].need,'Public Service')
assert.equal(needGroups(regional('Celtic','Services'),'temple')[0].need,'Marvels')
assert.equal(needGroups(regional('Egyptian','Services'),'library')[0].need,'Marvels')
assert.equal(B[2970].name,'Clay Pit')
assert.deepEqual(layers(B[2970],[]),[])
console.log('Passed provincial need classes, raw and final stages, shared ingredients, intermediate suppliers and search')

import {badge,iconURL,peopleRecords} from './client/residents.mjs'
import {targets as iconTargets} from './client/archive.mjs'
{
 const people=peopleRecords(B),homes=Object.values(B).filter(b=>b.group==='Homes')
 assert.equal(homes.length,14)
 assert.equal(Object.keys(people).length,14)
 const badgePaths=homes.map(h=>badge(h,new Map()))
 assert.equal(new Set(badgePaths).size,14)
 assert.equal(badge(B[3141],new Map([[2184,{src:'blob:override'}]])),'blob:override')
 for(const path of new Set([...badgePaths,...Object.values(B).map(d=>iconURL(d))])){
  assert.ok(path.startsWith('data:image/svg+xml,'))
 }
 const imported=matchImages(['plebeians','equites'].map(k=>({name:'icon_workforce_'+k+'_0.webp',size:1720})),{...B,...people})
 assert.deepEqual([...imported.keys()],[2184,2185])
 const paths=iconTargets({...B,...people})
 assert.deepEqual(paths.get('data/ui/2kimages/main/3dicons/limestone_workforce/icon_equites_0.dds').ids,[2185])
 for(const id of 'en de fr es it pt-BR pl ru ja ko zh-CN zh-TW'.split(' ')){
  const l=JSON.parse(readFileSync('client/locale/'+id+'.json'))
  for(const d of Object.values(B)){
   assert.ok(l.names[d.id])
   if(id==='en')assert.equal(l.names[d.id],d.name)
   if(d.resident)assert.ok(l.levels[d.id])
   if(d.catalog?.product)assert.ok(l.terms[d.catalog.product],d.catalog.product)
  }
  for(const k of Object.keys(data.technologies))assert.ok(l.terms[k],k)
  if(id==='zh-CN'){
   assert.equal(l.names[3142].replaceAll('\u200b',''),'骑士住所')
   assert.ok(matchesBuilding(B[3142],'骑士住所',null,d=>[l.names[d.id]]))
  }
 }
 console.log('Passed local markers, 14 residence badges, game locale names, research, workforce imports and Chinese search')
}

import {rememberIconChoice,shouldOfferIcons} from './client/icon-welcome.mjs'
import {iconLabels} from './client/icon-labels.mjs'
import {guideLabels} from './client/guide-labels.mjs'
{
 const data=new Map(),storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)}
 assert.ok(shouldOfferIcons(new Map(),storage))
 assert.ok(shouldOfferIcons(new Map([['logo',{}]]),storage))
 for(const id of [3141,2184])assert.equal(shouldOfferIcons(new Map([[id,{}]]),storage),false)
 rememberIconChoice(storage)
 assert.equal(shouldOfferIcons(new Map(),storage),false)
 assert.equal(data.size,1)
 const unavailable={getItem(){throw Error('Storage disabled')},setItem(){throw Error('Storage disabled')}}
 assert.ok(shouldOfferIcons(new Map(),unavailable))
 assert.doesNotThrow(()=>rememberIconChoice(unavailable))
 assert.equal(shouldOfferIcons(new Map([[3141,{}]]),unavailable),false)
 for(const lang of 'en de fr es it pt-BR pl ru ja ko zh-CN zh-TW'.split(' ')){
  const labels=iconLabels(lang)
  for(const key of Object.keys(iconLabels('en')))assert.ok(labels[key]?.trim(),lang+' missing '+key)
  assert.ok(labels['Choose ui.rda from your game folder to see building and population icons in the planner.'].includes('ui.rda'))
 }
 console.log('Passed optional icon prompt, cached artwork, blocked storage and 12 languages')
}

// Check the visible markup and interpolated labels against every non-English locale.
{
 // The no-script fallback links directly to both languages and never uses the JS translator.
 const source=['app.mjs','index.html','icon-welcome.mjs'].map(file=>readFileSync('client/'+file,'utf8')).join('\n').replace(/<noscript>.*?<\/noscript>/gs,'')
 const keys=new Set(['Coverage overlay','Game icons and logo','Select area','Albion drainage','Active channels','Private backup','New District','Aventine District','Fenwater'])
 for(const pattern of [/(?:\btr|\bstat|\btell|\bpopup)\('([^']+)'/g,/(?:aria-label|title|placeholder)="([a-zA-Z /]+)"/g, />([A-Z][a-zA-Z ,.:!?·0-9×’\-]+)</g]){
  for(const [,text] of source.matchAll(pattern)){
   const k=text.trim()
   if(!['Taludas’s Layout Tool v3.0.2.4','Civitas','ANNO 117','Anno 117 - Pax Romana','MIT','Civitas · Anno 117 City Planner'].includes(k))keys.add(k)
  }
 }
 for(const lang of 'de fr es it pt-BR pl ru ja ko zh-CN zh-TW'.split(' ')){
  const {ui,terms}=JSON.parse(readFileSync('client/locale/'+lang+'.json'))
  const prompts={...iconLabels(lang),...guideLabels(lang)}
  for(const k of keys)assert.ok(ui[k]||terms[k]||prompts[k],lang+' missing '+k)
 }
 console.log('Verified '+keys.size+' interface strings across all translated locales')
}

import {district,inspectInfrastructure} from './client/infrastructure.mjs'
import {traceRoute} from './client/engine.mjs'
{
 const intact=district(fen,B)
 assert.equal(intact.state.checks.passed,true)
 assert.equal(intact.sources[0].hits.size,30)
 const two=structuredClone(fen)
 delete two.channels['-6,0']
 const damaged=district(two,B)
 assert.equal(damaged.state.checks.drainage,false)
 assert.equal(damaged.state.water.disconnected,22)
 assert.equal(damaged.sources[0].hits.size,0)
 assert.equal(damaged.houses.length,36)
 assert.equal(district({...two,operational:false},B).sources[0].hits.size,30)
 two.channels['-6,0']=true
 assert.equal(district(two,B).sources[0].hits.size,30)
 const over={...canal,tech:[unlock],gates:[gate(-3,-1),gate(200,-1)]}
 const problem=inspectInfrastructure(over)
 assert.equal(problem.water.excess,60) // spare capacity on a separate network is unavailable
 assert.equal(problem.checks.drainage,false)
 assert.equal(inspectInfrastructure({...over,tech:[unlock,upgrade]}).checks.drainage,true)
 assert.equal(inspectInfrastructure({...over,tech:[]}).locked,true)
}
// Independent relaxation oracle for both cost models, with negative coordinates,
// mixed materials, competing paths, unreachable islands and fractional budgets.
{
 const o={x:-1,y:-1,w:2,h:2}
 let seed=117
 const random=n=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n
 for(let run=0;run<24;run++){
  const roads={},weights={}
  for(let i=-7;i<=7;i++)for(let j=-7;j<=7;j++){
   if((i>=-1&&i<=0&&j>=-1&&j<=0)||random(7)<2)continue
   const k=xy(i,j),kind=random(4)
   roads[k]=['Dirt Road','Marsh Walkway','Paved Road','Marble Road'][kind]
   weights[k]=kind<2?3:2
  }
  for(const cost of ['weighted','uniform']){
   const budget=12+random(20),actual=routes(o,roads,budget/3,cost)
   const expected=new Map(),starts=new Set(['-2,-1','-2,0','1,-1','1,0','-1,-2','0,-2','-1,1','0,1'])
   let changed=true
   while(changed){
    changed=false
    for(const k of Object.keys(roads)){
     const [x,y]=k.split(',').map(Number)
     const best=starts.has(k)?0:Math.min(...[xy(x,y+1),xy(x,y-1),xy(x+1,y),xy(x-1,y)].map(t=>expected.get(t)??Infinity))
     const d=best+(cost==='uniform'?3:weights[k])
     if(d<=budget&&d<(expected.get(k)??Infinity)){expected.set(k,d);changed=true}
    }
   }
   assert.deepEqual(actual,expected)
   for(const [end,d] of actual){
    const {path,distance}=traceRoute({streets:actual},[end],roads,cost)
    assert.equal(distance,d/3)
    assert(starts.has(path[0]))
    assert.equal(path.at(-1),end)
    assert.equal(path.reduce((n,k)=>n+(cost==='uniform'?3:weights[k]),0),d)
   }
  }
 }
 console.log('Verified 48 road cost fields against independent relaxation and checked Albion network failure and recovery')
}

// The non-JavaScript comparison must agree with the coverage and income engines.
import {warehouseExample,coverageMap} from './client/warehouse-example.mjs'
{
 const before=warehouseExample(B,false),after=warehouseExample(B,true)
 assert.deepEqual(before.plan.roads,after.plan.roads)
 assert.deepEqual(before.plan.items,after.plan.items.slice(0,-1))
 assert.equal(after.plan.items.at(-1).id,3310)
 const values=[before,after].map(model=>{
  const {analysis,totals}=model
  assert.equal(analysis.houses.length,68)
  const reach=analysis.types.get(3174).hits.size
  assert.equal(coverageMap(model).match(/fill="#2d7958"/g)?.length||0,reach)
  return [reach,totals.Money,totals.FireSafety]
 })
 assert.deepEqual(values,[[0,408,22],[43,550,-114]])
 const baseURL='https://bryanchang0603.github.io/civitas-anno-117/'
 const sitemap=readFileSync('client/sitemap.xml','utf8')
 for(const page of ['','guide.html','guide-zh.html']){
  const html=readFileSync('client/'+(page||'index.html'),'utf8')
  assert.ok(sitemap.includes('<loc>'+baseURL+page+'</loc>'))
  assert.ok(html.includes('rel="canonical" href="'+baseURL+page+'"'))
  assert.ok(html.includes('property="og:image" content="'+baseURL+'coverage.png"'))
  if(!page)continue
  const cells=[...html.matchAll(/<td[^>]*>([+-]?\d+)<\/td>/g)].map(m=>Number(m[1]))
  assert.deepEqual(cells,values[0].flatMap((n,i)=>[n,values[1][i]]))
 }
 console.log('Verified the warehouse example, bilingual fallback tables and public URLs')
}
