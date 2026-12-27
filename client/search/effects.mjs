import {spec} from '../engine.mjs'

export const empty=()=>({Health:0,FireSafety:0,Happiness:0,Belief:0,Knowledge:0,Money:0,Population:0})
export function add(total,attrs){
 for(const k in total)total[k]+=attrs[k]||0
 return total
}
export const gain=(attrs,key)=>attrs[key==='Labor'?'Population':key]||0

export function eligible(B,region,home,tech=[]){
 return Object.values(B).filter(d=>d.regions.includes(region)&&['Production','Services'].includes(d.group))
 .flatMap(d=>{
  const effects=spec(d,tech).fx.filter(e=>e.targets.includes(home))
  if(!effects.length)return []
  const attrs=empty()
  for(const e of effects)add(attrs,e.attrs)
  return [{d,attrs}]
 })
}
