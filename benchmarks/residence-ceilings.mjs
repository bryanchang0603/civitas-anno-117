// Compare equal numbers of ALNS proposals on fixed, repeatable synthetic lots.
// Usage: node benchmarks/residence-ceilings.mjs [exact|mixed] > comparison.csv
import {strict as assert} from 'node:assert'
import {generate,validate,evaluate,buildings as B} from '../mcp/model.mjs'
import {districtTotals} from '../client/district-totals.mjs'
import {unlock,upgrade} from '../client/drainage.mjs'
const variant=process.argv[2]
const required=process.argv.includes('--hearth')
if(variant&&!['mixed','exact','both'].includes(variant))throw Error('Choose mixed, exact or both')
const sizes=[[8,8],[12,12],[20,16],[18,55],[55,18],[35,29],[60,48],[90,90],[104,76],[138,24],[138,138]]
const runs=required?[[18,55],[55,18],[60,48],[90,90]].flatMap(([w,h])=>
 ['dry','marsh','border'].map(t=>[w,h,t,6514])):[...sizes.flatMap(([w,h])=>['dry','marsh','border'].map(t=>[w,h,t,6514])),
 ...[3145,150585,150587].flatMap(id=>[[20,16],[35,29],[64,48],[90,90]].map(([w,h])=>[w,h,'dry',id]))]
console.log('province,ceiling,terrain,width,height,mode,required,attempts,homes,people,covered,income,labor,health,fireSafety,happiness,roads,classes,result,ms')
for(const [width,height,terrain,home] of runs)for(const exactTier of [true,false]){
 const mode=exactTier?'exact':'mixed'
 if(variant&&variant!=='both'&&variant!==mode)continue
 const region=B[home].regions[0]
 const objective={region,home,width,height,exactTier,buildRules:true,
  priorities:['Money','Labor','Belief','Knowledge'],populationFirst:true,tolerance:20,
  required:required?[6727]:[],excludeNegative:true,allowOptional:true,requireBoosts:false}
 const result=generate({objective,terrain,tech:region==='Celtic'?[unlock,upgrade]:[],
  strategy:'alns',budgetSeconds:0,seed:117,compactRoads:true})
 const {stats:s,search,layout}=result
 const classes={}
 if(layout){
  const copy=JSON.parse(JSON.stringify(layout))
  const audit=validate(copy),replay=evaluate(copy).objectiveScore
  assert.ok(audit.checks.passed&&audit.roadNetworks===1&&s.passes)
  assert.deepEqual(replay,s)
  assert.ok(s.missed*100<=20*s.people)
  if(required)assert.ok(layout.items.some(o=>o.id===6727))
  const n=Object.values(s.classes)
  assert.equal(n.reduce((a,c)=>a+c.homes,0),s.homes)
  assert.equal(n.reduce((a,c)=>a+c.people,0),s.people)
  assert.equal(n.reduce((a,c)=>a+c.covered,0),s.covered)
  const {totals}=districtTotals(copy,B)
  for(const k in s.totals)assert.equal(s.totals[k],totals[k],k)
  const houses=copy.items.filter(o=>B[o.id].resident)
  assert.equal(houses.length,s.homes)
  for(const o of houses){
   assert.ok(o.id===home||!exactTier&&B[o.id].resident.tier<B[home].resident.tier)
   const label=B[o.id].name.replace(' Residence','')
   classes[label]=(classes[label]||0)+1
  }
  if(terrain==='border'){
   const end=Math.floor(width/2)
   assert.ok(houses.some(o=>o.x+o.w<=end)&&houses.some(o=>o.x>=end))
  }
 }
 const a=s?.totals
 console.log([region,B[home].name,terrain,width,height,mode,required?'Bardic Hearth':'none',search.attempts,s?.homes,s?.people,s?.covered,a?.Money,a?.Labor,a?.Health,a?.FireSafety,a?.Happiness,layout&&Object.keys(layout.roads).length,Object.entries(classes).map(([k,n])=>k+' '+n).join(' | '),layout?'validated':result.reason,search.elapsedMs].join(','))
}
