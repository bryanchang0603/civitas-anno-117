import {levels} from './city-data.mjs'
import {profiles} from '../profiles.mjs'

export const cultures=['Roman','Mixed','Regional']
export const impacts=[70,100,125,150]
export const defaultCulture=region=>region==='Roman'?'Roman':'Mixed'
const attributes=['Health','FireSafety','Happiness','Belief','Knowledge','Prestige']
const round=x=>Math.round(x*10000)/10000

// The lot can be just one district. Never derive island status from the lot.
// Level 0 explicitly disables the modifier. The first game entry is level 1.
export function cityStatus({region,cityLevel=0,romanisation=defaultCulture(region),cityImpact=100}){
 const table=levels[region]
 if(!Number.isInteger(cityLevel)||!Array.isArray(table)||cityLevel<0||cityLevel>table.length)throw Error('City level')
 if(!cultures.includes(romanisation)||region==='Roman'&&romanisation!=='Roman')throw Error('Romanisation')
 if(!impacts.includes(cityImpact))throw Error('City status impact')
 const row=table[cityLevel-1]
 const values=row?.[cultures.indexOf(romanisation)+1]
 const effects={}
 for(const [i,k] of attributes.entries()){
  const n=values?.[i]??0
  effects[k]=n<0&&i<3?round(n*cityImpact/100):n
 }
 return {level:cityLevel,romanisation,impact:cityImpact,threshold:row?.[0]??null,effects}
}

// Use the same per-residence adjustment in roster construction and scoring.
// The values in profiles represent fulfilled goods and must never be mutated.
export function residenceBase(q){
 const goods=profiles[q.home].goods
 if(!q.cityLevel)return goods
 const attrs={...goods}
 for(const [k,v] of Object.entries(cityStatus(q).effects))attrs[k]=round((attrs[k]||0)+v)
 return attrs
}

// City effects can have fractional points. Avoid tiny positive residues at zero.
export function roundCity(attrs){
 for(const k of attributes)if(k in attrs)attrs[k]=round(attrs[k])
 return attrs
}
