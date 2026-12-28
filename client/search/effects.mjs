import {location,isShrine} from '../rules/catalog.mjs'
import {residenceEffects,excluded} from './selection.mjs'

export const empty=()=>({Health:0,FireSafety:0,Happiness:0,Belief:0,Knowledge:0,Money:0,Population:0})
export function add(total,attrs){
 for(const k in total)total[k]+=attrs[k]||0
 return total
}
export const gain=(attrs,key)=>attrs[key==='Labor'?'Population':key]||0

export function eligible(B,region,home,tech=[],selection){
 return Object.values(B).filter(d=>d.regions.includes(region)&&['Production','Services'].includes(d.group))
 .flatMap(d=>{
  if(selection?.buildRules&&(!selection.assumeSites&&location(d.id)||selection.shrineLimit===0&&isShrine(d)))return []
  const {effects,penaltyOnly}=residenceEffects(d,home,tech)
  if(!effects.length||selection&&excluded(d,selection,tech,penaltyOnly))return []
  const attrs=empty()
  for(const e of effects)add(attrs,e.attrs)
  return [{d,attrs}]
 })
}
