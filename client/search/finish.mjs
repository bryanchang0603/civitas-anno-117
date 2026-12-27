// Shared, optional post-processing. Raw search controls and locked roads
// remain reproducible. Do not compare a repaired point to a stale frontier.
import {reclaim} from './road-space.mjs'
import {Frontier,locate} from '../frontier/archive.mjs'
import {margins} from '../frontier/margins.mjs'

function improve(point,B){
 const next=reclaim(point.layout,B,{passes:2})
 if(!next)return point
 const {analysis,...data}=next
 const parts=point.parts?{parts:margins(analysis,data.layout.objective).parts}:{}
 return {...point,...data,...parts}
}

export function compactResult(result,B,options){
 if(!options.compactRoads||options.strategy==='moveOnly'||result.search.stopped)return result
 const start=performance.now()
 let updated
 if(result.alternatives?.length){
  const front=new Frontier()
  for(const point of result.alternatives){
   const improved=improve(point,B)
   front.consider({...improved,sources:improved.layout.items.length-improved.stats.homes})
  }
  const alternatives=front.points.map(({sources,...p})=>p)
  const selectedIndex=locate(alternatives,options.minPopulation??0)
  const selected=alternatives[selectedIndex]
  const points=alternatives.map(({stats,origin,attempt})=>({population:stats.people,
    income:stats.totals.Money,covered:stats.covered,origin,attempt}))
  updated={...result,alternatives,points,selectedIndex,...selected,reason:selected?null:result.reason}
 }else if(result.layout)updated=improve(result,B)
 else return result
 const search={...result.search,cleanupMs:Math.round(performance.now()-start)}
 search.elapsedMs+=search.cleanupMs
 if(updated.points){
  search.frontierCount=updated.points.length
  search.bestCovered=Math.max(...updated.points.map(p=>p.covered))
 }else if(updated.stats){
  search.bestCovered=updated.stats.covered
  if(search.strategy==='research')search.retainedRoads=Object.keys(updated.layout.roads).length
 }
 return {...updated,search}
}

export function compactCurrent(plan,B){
 const start=performance.now(),next=reclaim(plan,B)
 if(!next)return {reason:'Check layout'}
 const {analysis,...result}=next
 return {...result,search:{strategy:'reclaim',attempts:1,elapsedMs:Math.round(performance.now()-start),
  baselineSources:null,baselineCovered:null}}
}
