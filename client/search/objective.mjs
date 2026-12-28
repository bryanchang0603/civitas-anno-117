// Request validation and lexicographic ordering are independent of the solver.
import {cityStatus,defaultCulture} from './city.mjs'
import {profiles} from '../profiles.mjs'

export const maxSide=138
export const guards=['Health','FireSafety','Happiness']
export const metrics=['Belief','Knowledge','Money','Labor',...guards]
export function objective(raw,B){
 const q={exactTier:false,safetyScope:'district',cityLevel:0,romanisation:defaultCulture(raw?.region),cityImpact:100,width:36,height:28,populationFirst:true,tolerance:10,required:[],excluded:[],
  excludeNegative:false,allowOptional:false,requireBoosts:true,allowNegative:[],priorities:metrics.slice(0,4),...raw}
 if(typeof q.populationFirst!=='boolean'||!Number.isInteger(q.home)||!B[q.home]?.resident||!B[q.home].regions.includes(q.region)||!profiles[q.home])throw Error('Residence')
 for(const key of ['width','height'])if(!Number.isInteger(q[key])||q[key]<8||q[key]>maxSide)throw Error('Lot size')
 cityStatus(q)
 if(!['district','home'].includes(q.safetyScope))throw Error('Safety scope')
 for(const key of ['exactTier','allowOptional','excludeNegative','requireBoosts'])if(typeof q[key]!=='boolean')throw Error(key)
 if(!Number.isFinite(q.tolerance)||q.tolerance<0||q.tolerance>100)throw Error('Tolerance')
 for(const [key,list] of [['priorities',metrics],['allowNegative',guards],['required',null],['excluded',null]]){
  const values=q[key]
  if(!Array.isArray(values)||new Set(values).size!==values.length||
     values.some(x=>list?!list.includes(x):!Number.isInteger(x)))throw Error(key)
 }
 const types=[...q.required,...q.excluded]
 if(new Set(types).size!==types.length||types.some(id=>!['Production','Services'].includes(B[id]?.group)||
  !B[id].regions.includes(q.region)))throw Error('Invalid building selection')
 for(const k of ['buildRules','assumeSites','edgeWater'])if(q[k]!==undefined&&typeof q[k]!=='boolean')throw Error('Invalid building selection')
 if(q.shrineLimit!=null&&(!Number.isInteger(q.shrineLimit)||q.shrineLimit<0||q.shrineLimit>4000))throw Error('Shrine permits')
 if(!q.priorities.length)throw Error('Choose a priority')
 return q
}

export function rank(stats,q,sources){
 const goals=q.priorities.map(k=>stats.totals[k])
 return [...(q.populationFirst?[stats.covered,...goals]:[...goals,stats.covered]),stats.people,stats.homes,-sources]
}

export function better(a,b){
 if(!b)return true
 for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]>b[i]
 return false
}
