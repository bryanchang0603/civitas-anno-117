import {checkServices,checkPromotions} from './rules/checks.mjs'
import {intakes} from './rules/catalog.mjs'
// Shared by the interactive planner and the local MCP server. No supply simulation.
import {analyze,components,edge} from './engine.mjs'
import {drainage,streets} from './drainage.mjs'

export function inspectInfrastructure(plan,water=drainage(plan)){
 const roads=streets(plan,water),net=components(roads)
 const adjacent=new Map(),links=new Map(),blocked=new Set(),isolated=[],flooded=[]
 plan.items.forEach((o,index)=>{
  const tiles=edge(o).filter(k=>net.ids.has(k))
  adjacent.set(o,tiles)
  links.set(o,new Set(tiles.map(k=>net.ids.get(k))))
  if(!tiles.length&&!intakes.has(o.id)){isolated.push(index);blocked.add(o)}
  if(water?.atRisk.has(o)){flooded.push(index);blocked.add(o)}
 })
 const locked=!!water&&!water.enabled&&!!(water.total||plan.gates.length)
 const drainageOK=!locked&&!flooded.length&&!water?.disconnected&&!water?.excess
 const checks={roads:!isolated.length,drainage:drainageOK,passed:!isolated.length&&drainageOK}
 return {water,roads,net,adjacent,links,blocked,isolated,flooded,locked,checks}
}

export function district(plan,buildings,state=inspectInfrastructure(plan),collect=false){
 const operational=plan.operational!==false
 const enforce=plan.objective?.buildRules??plan.buildRules
 if(enforce)checkServices(plan,buildings,state)
 const result=analyze({...plan,roads:state.roads},buildings,state,operational?state.blocked:undefined,collect)
 if(enforce)checkPromotions(result,state,operational)
 return {...result,state,operational}
}
