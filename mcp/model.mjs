import {optimizePipeline,runPipeline} from '../client/pipeline.mjs'
import {addUtilities} from '../client/rules/catalog.mjs'
import {ruleReport} from '../client/rules/checks.mjs'
// Protocol-independent API. Reuse the web planner's engine, including research exceptions.
import {z} from 'zod'
import data from '../client/data.json' with {type:'json'}
import {traceRoute, xy, sample} from '../client/engine.mjs'
import {albionSample, readTerrain, upgrade, unlock} from '../client/drainage.mjs'

import {optimizeAlns,runAlns} from '../client/alns/solver.mjs'
import {compactResult} from '../client/search/finish.mjs'
import {maxSide,objective as checkObjective} from '../client/search/objective.mjs'
import {optimizeFrontier,runFrontier} from '../client/frontier/solver.mjs'
import {optimizeResearch,runResearch} from '../client/research/solver.mjs'
import {metrics,guards,score,optimize,runSearch} from '../client/optimizer.mjs'
import {district,inspectInfrastructure} from '../client/infrastructure.mjs'

export const {buildings,technologies}=data
addUtilities(buildings)
const coord=z.int().min(-99999).max(99999)
const point={x:coord,y:coord}
const item=z.strictObject({id:z.int().positive(),...point,w:z.int().positive().optional(),h:z.int().positive().optional(),rotated:z.boolean().optional()})
const cell=z.string().regex(/^(?:0|-?[1-9]\d{0,4}),(?:0|-?[1-9]\d{0,4})$/)
const terrain=z.record(cell,z.literal(true))
export const province=z.enum(['Roman','Celtic','Egyptian'])
const ruleFields={
  edgeWater:z.boolean().optional().describe('A lot boundary can supply a routed aqueduct. Defaults to true for bounded lots.'),
  buildRules:z.boolean().optional().describe('Check storage, water and the upgrade chain. Defaults to true in the planner and MCP.'),
  shrineLimit:z.int().min(0).max(4000).nullable().optional().describe('Remaining island shrine permits. Blank means unknown.'),
  assumeSites:z.boolean().optional().describe('Allow sites that need a slot, fields, free area or fertility under a manual assumption.')
}
export const settings=z.strictObject({
  ...ruleFields,
  region:province,home:z.int().positive().describe('Highest allowed residence class. Lower tiers in this province can fill eligible plots.'),
  exactTier:z.boolean().default(false).describe('Require only the selected class for single-class comparisons.'),
  width:z.int().min(8).max(maxSide),height:z.int().min(8).max(maxSide),
  cityLevel:z.int().min(0).max(40).default(0).describe('Island city status, fixed for this lot. 0 disables, Roman 1–40, Celtic 1–25, Egyptian 1–35.'),
  romanisation:z.enum(['Roman','Mixed','Regional']).optional().describe('Defaults to Roman in Latium, Mixed elsewhere.'),
  cityImpact:z.union([z.literal(70),z.literal(100),z.literal(125),z.literal(150)]).default(100).describe('City penalties as a percentage. Easy 70, Normal 100, Advanced 125, Hard 150.'),
  safetyScope:z.enum(['district','home']).default('district').describe('Positive totals for each enabled guard across the lot. Use home only to replay historical per-residence tests.'),
  tolerance:z.number().min(0).max(100).default(10),populationFirst:z.boolean().default(true),
  required:z.array(z.int().positive()).max(352).default([]),
  excluded:z.array(z.int().positive()).max(352).default([]).describe('Forbidden facility IDs, including safety support. Disjoint from required.'),
  excludeNegative:z.boolean().default(false).describe('Skip penalty-only facilities for this residence and technology set, except explicit requirements.'),
  allowOptional:z.boolean().default(false).describe('Allow the solver to add beneficial optional types alongside required facilities.'),
  requireBoosts:z.boolean().default(true).describe('Without required types, require every priority boost for coverage. False keeps bonuses in scoring only.'),
  priorities:z.array(z.enum(metrics)).min(1).max(7).default(metrics.slice(0,4)),
  allowNegative:z.array(z.enum(guards)).max(3).default([])
})
export const layout=z.strictObject({
  ...ruleFields,
  objective:settings.optional(),
  name:z.string().max(120).optional(),sampleTitle:z.string().optional(),scopeVersion:z.literal(2).optional(),
  region:province,coverage:z.enum(['radius','road','connected']).default('radius'),
  operational:z.boolean().default(true),roadCost:z.enum(['weighted','uniform']).default('weighted'),
  items:z.array(item).max(4000),tech:z.array(z.enum(Object.keys(technologies))).max(26).default([]),
  roads:z.record(cell,z.enum(['Dirt Road','Paved Road','Marble Road','Marsh Walkway'])).default({}),
  marsh:terrain.optional(),channels:terrain.optional(),
  gates:z.array(z.strictObject({...point,id:z.literal(9035).optional(),w:z.literal(3).optional(),h:z.literal(3).optional()})).max(500).optional()
})
export const goals=z.array(z.int().positive()).min(1).max(40).optional().describe('Unique production or service GUIDs that must all reach a home. Omit for any production effect.')
export const sampleFor=region=>region==='Celtic'?albionSample():sample(buildings)

function normalize(raw){
  const plan=layout.parse(raw)
  if(plan.objective)checkObjective(plan.objective,buildings)
  const {region,tech,roads,items}=plan
  if(new Set(tech).size!==tech.length)throw Error('Duplicate technology')
  if(tech.includes(upgrade)&&!tech.includes(unlock))throw Error('Raising Sluices requires Marsh Drainage')
  for(const key of tech){
    if(!technologies[key].buildings.some(id=>buildings[id].regions.includes(region)))throw Error('Technology outside province: '+key)
  }
  if(Object.keys(roads).length>35000)throw Error('Road limit is 35000')
  const available=new Set(Object.values(buildings).filter(b=>b.group==='Roads'&&b.regions.includes(region)).map(b=>b.name))
  for(const [key,road] of Object.entries(roads))if(!available.has(road))throw Error('Road outside province at '+key)
  if(region!=='Celtic'&&(plan.gates?.length||Object.keys(plan.channels||{}).length||Object.keys(plan.marsh||{}).length))throw Error('Drainage requires Albion')
  const base={region,roads}
  try{readTerrain(plan,base)}catch{throw Error('Invalid marsh, channel or gate geometry')}
  const occupied=new Set(Object.keys(roads).concat(Object.keys(base.channels||{})))
  function occupy({x,y,w,h}){
    for(let u=x;u<x+w;u++)for(let v=y;v<y+h;v++){
      const k=xy(u,v)
      if(occupied.has(k))throw Error('Footprint collision at '+k)
      occupied.add(k)
    }
  }
  for(const g of base.gates||[])occupy(g)
  const placed=items.map(({id,x,y,w,h,rotated},i)=>{
    const d=buildings[id]
    if(!d?.regions.includes(region)||['Roads','Drainage'].includes(d.group))throw Error('Invalid building at item '+i)
    if((w===undefined)!==(h===undefined))throw Error('Supply both w and h or neither for item '+i)
    const swap=rotated??(w===d.h&&h===d.w)
    const o={id,x,y,w:swap?d.h:d.w,h:swap?d.w:d.h}
    if(w!==undefined&&(w!==o.w||h!==o.h))throw Error('Invalid dimensions at item '+i)
    occupy(o)
    return o
  })
  return {...plan,...base,items:placed}
}

function diagnostics(state,plan){
  const {water,locked,checks,isolated,flooded,net}=state
  return {checks,...(state.rules?{rules:ruleReport(plan,state)}:{}),isolatedItems:isolated,floodedItems:flooded,roadNetworks:net.count,
    drainage:water?{active:water.active.size,total:water.total,capacity:water.capacity,overCapacity:water.excess,
      disconnected:water.disconnected,locked,wet:water.wetCount,floodedItems:flooded,
      networks:[...water.networks.values()].filter(n=>n.gates.length).map(n=>({
        gates:n.gates.map(g=>[g.x,g.y]),tiles:n.tiles,active:n.used,capacity:n.capacity
      }))}:null}
}

export function validate(raw){
  const plan=normalize(raw)
  return {validGeometry:true,buildings:plan.items.length,roads:Object.keys(plan.roads).length,
    ...diagnostics(plan.objective?.buildRules??plan.buildRules?district(plan,buildings).state:inspectInfrastructure(plan),plan)}
}

export function evaluate(raw,required,detail=false,paths=false){
  const plan=normalize(raw)
  const objective=goals.parse(required)
  if(objective){
    if(new Set(objective).size!==objective.length)throw Error('Duplicate required GUID')
    for(const id of objective){
      const d=buildings[id]
      if(!d?.regions.includes(plan.region)||!['Production','Services'].includes(d.group))throw Error('Invalid source GUID: '+id)
    }
  }
  const homes=plan.items.filter(o=>buildings[o.id].group==='Homes').length
  const sources=plan.items.length-homes
  if(sources*(homes+Object.keys(plan.roads).length)>2_000_000)throw Error('Split this layout into smaller districts for analysis')
  const result=district(plan,buildings)
  const {water,roads,blocked}=result.state
  let pathTiles=0
  function routeFor(layer,home){
    const route=traceRoute(layer,result.adjacent.get(home),roads,plan.roadCost)
    pathTiles+=route.path.length
    if(pathTiles>100000)throw Error('Too many route tiles. Disable paths or analyze a smaller district.')
    return route
  }
  function matches(rows,ids){
    return objective?objective.every(id=>ids.has(id)):rows.some(({s})=>s.d.group==='Production')
  }
  const indices=new Map(plan.items.map((o,i)=>[o,i]))
  let matched=0, dryMatched=0, operationalMatched=0
  const perHome=[]
  for(const home of result.houses){
    const reached=result.incoming.get(home)
    const ids=new Set(reached.map(({s})=>s.d.id))
    const covered=matches(reached,ids)
    let eligible=covered
    if(covered&&!plan.operational){
      const live=blocked.has(home)?[]:reached.filter(({s})=>!blocked.has(s.o))
      eligible=matches(live,new Set(live.map(({s})=>s.d.id)))
    }
    if(eligible)operationalMatched++
    if(covered){
      matched++
      if(!water?.atRisk.has(home))dryMatched++
    }
    if(detail)perHome.push({...(result.state.rules?{upgrades:result.state.rules.stages.get(home),standard:result.state.rules.next.get(home)}:{}),item:indices.get(home),covered,operationalCovered:eligible,roadAccess:!!result.links.get(home).size,flooded:!!water?.atRisk.has(home),
      sources:[...ids],missing:objective?.filter(id=>!ids.has(id))??[],
      effects:reached.map(({s,layer,dist,applied})=>({item:indices.get(s.o),distance:dist,range:layer.r,
        scope:layer.estimate?'roadEstimate':layer.road?'StreetDistance':'Radius',fallback:layer.fallback,
        sourceOperational:!blocked.has(s.o),
        ...(paths&&layer.road?{route:routeFor(layer,home)}:{}),
        effectIds:applied.map(f=>f.id)}))})
  }
  return {region:plan.region,mode:plan.coverage,required:objective??null,homes,matched,dryMatched,
    fraction:homes?matched/homes:0,operational:plan.operational,roadCost:plan.roadCost,operationalMatched,
    ...diagnostics(result.state,plan),
    ...(plan.objective?{objectiveScore:score(plan,buildings,plan.objective,result)}:{}),
    bySourceType:[...result.types.values()].map(t=>({id:t.d.id,count:t.list.length,homes:t.hits.size})),
    ...(detail?{perHome}:{})}
}

export function generate({objective,current,road,coverage,roadCost,tech,budgetSeconds,extraTrials,strategy,stages,rounds,seed,minPopulation,terrain,compactRoads=false},signal){
  const finish=r=>compactResult(r,buildings,{strategy,compactRoads,minPopulation})
  if(current&&strategy!=='alns'&&strategy!=='pipeline')throw Error('current requires alns or pipeline')
  if(strategy!=='pipeline'&&(stages!==undefined||rounds!==undefined))throw Error('stages and rounds require pipeline')
  const q=settings.parse(objective??current?.objective)
  q.buildRules??=true
  if(strategy==='alns'||strategy==='pipeline'){
    if(minPopulation!==undefined)throw Error('minPopulation requires frontier')
    if(current&&terrain!==undefined)throw Error('Use terrain from the current layout')
    const start=current?normalize({...current,objective:q}):undefined
    const base=start??normalize({region:q.region,items:[],tech,coverage,roadCost})
    const opts={current:start,road,tech:base.tech,coverage:base.coverage,roadCost:base.roadCost,
      seed,budgetSeconds,extraTrials,terrain,compactRoads}
    if(strategy==='pipeline'){
      const options={...opts,stages,rounds}
      const reduce=({alternatives,...rest})=>rest
      return signal?runPipeline(buildings,q,options,()=>{},signal).then(reduce):reduce(optimizePipeline(buildings,q,options))
    }
    return signal?runAlns(buildings,q,opts,()=>{},signal):optimizeAlns(buildings,q,opts)
  }
  const base=normalize({region:q.region,items:[],tech,coverage,roadCost})
  const options={road:road??'Paved Road',tech:base.tech,coverage:base.coverage,roadCost:base.roadCost,
    budgetSeconds,extraTrials,strategy}
  if(strategy==='frontier'){
    const frontier={...options,seed,minPopulation,terrain}
    // The editor retains every layout. Send a compact frontier and just the
    // selected layout over stdio so the response stays within the output cap.
    const compact=r=>{const {alternatives,...result}=finish(r);return result}
    return signal?runFrontier(buildings,q,frontier,()=>{},signal).then(compact)
      :compact(optimizeFrontier(buildings,q,frontier))
  }
  if(terrain!==undefined)throw Error('terrain requires frontier or alns')
  if(minPopulation!==undefined)throw Error('minPopulation requires frontier')
  if(strategy==='research'){
    const research={...options,seed}
    return signal?runResearch(buildings,q,research,()=>{},signal).then(finish):finish(optimizeResearch(buildings,q,research))
  }
  if(seed!==undefined)throw Error('seed is only supported with research, frontier or alns')
  if(signal)return runSearch(buildings,q,options,()=>{},signal).then(finish)
  return finish(optimize(buildings,q,options))
}
