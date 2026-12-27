// A building may have positive and negative effects in different layers.
// A positive effect on another residence class never rescues this one.
import {spec} from '../engine.mjs'

export function residenceEffects(d,home,tech=[]){
 const effects=spec(d,tech).fx.filter(f=>f.targets.includes(home))
 const values=effects.flatMap(f=>Object.values(f.attrs))
 return {effects,penaltyOnly:values.some(n=>n<0)&&!values.some(n=>n>0)}
}

export function excluded(d,q,tech,penaltyOnly){
 return q.excluded?.includes(d.id)||(q.excludeNegative&&!q.required?.includes(d.id)&&
  (penaltyOnly??residenceEffects(d,q.home,tech).penaltyOnly))
}

// Required types define coverage when supplied. Other bonuses can improve
// the ranking without being conditions for a home to count as covered.
export const optionalBonuses=q=>!q.required.length&&q.requireBoosts===false
export const mayAdd=q=>!q.required.length||q.allowOptional
export const tryBonuses=(q,index)=>mayAdd(q)&&((!q.required.length&&q.requireBoosts!==false)||index%4!==0)

// A mixed building that is harmful under full overlap can still work on
// part of a district. Periodically try it without extra safety facilities.
// The trial must still pass every enabled total once the streets are built.
export const partialStart=(q,index)=>q.safetyScope==='district'&&index%4===3
