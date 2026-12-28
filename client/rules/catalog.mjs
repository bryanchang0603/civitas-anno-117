import {parent,services,sites} from './data.mjs'
export const wells={Roman:19691,Celtic:29524,Egyptian:149791}
export const cisterns={Roman:19753,Celtic:29526,Egyptian:149794}
export const storage={Roman:3310,Celtic:7055,Egyptian:149842}
export const intakes=new Set([...Object.values(wells),153010])
export const depots=new Set([...Object.values(storage),182646])
export const waterUse={3617:15,3620:25,8062:25,152072:25,3621:50}
export const isShrine=d=>d.group==='Services'&&d.name.includes('Shrine')
export const location=id=>sites[id]??([5299,31759,5847,5851,5975].includes(id)?'Marshland':null)
export const needsStorage=d=>d.group==='Production'&&![182854,152969,153059,153060].includes(d.id)
const haul={
 40:[8586,2955,3168,2956,8580,3169,2200,31750,31762,2693,8887,3129,5299,5278,3079,3171,152143,152144,152151],
 45:[2699,152153],70:[2669,8893,2694,152141,152142],80:[2957,2958]
}
export const haulRange=id=>Number(Object.keys(haul).find(k=>haul[k].includes(id))??30)
const utilities=[
 [19691,'Roman','Aqueduct Source',8,3],[29524,'Celtic','Aqueduct Source',8,3],
 [149791,'Egyptian','Noria',6,7],[153010,'Egyptian','Water Basin',8,3]
]
export function addUtilities(B){
 for(const [id,region,name,w,h] of utilities)B[id]??={id,name,regions:[region],w,h,group:'Infrastructure',
  category:'Infrastructure',effects:[],tech:[],range:0,scope:'',iconPath:''}
}
export function steps(id){
 const chain=[]
 while(parent[id]){id=parent[id];chain.unshift(id)}
 return chain
}
export function requirement(home,products){
 const tier=steps(home).length
 let points=0,wonders=0
 for(const product of products){
  const value=services[home]?.[product]??0
  if(value>0)points+=value
  else wonders-=value
 }
 const minPublic=[1,3,7,15][tier],minWonders=[0,0,4,12][tier]
 return {home,points,minPublic,wonders,minWonders,met:points>=minPublic&&wonders>=minWonders}
}
export function stageChecks(id,products){
 return steps(id).map(home=>requirement(home,products))
}
export function supports(q,selected,pool,requireTop=true){
 if(!q.buildRules)return selected
 const result=selected.slice(),defs=pool.map(b=>b.d)
 const products=new Set()
 const record=d=>{for(const f of d.effects)if(f.product&&f.targets.includes(q.home))products.add(f.product)}
 for(const d of result)record(d)
 // Add only as many distinct types as the preceding tiers actually need.
 for(const home of requireTop?steps(q.home):[]){
  let stage=requirement(home,products)
  while(!stage.met){
   let best,high=0
   for(const d of defs)for(const f of d.effects){
    if(!f.product||!f.targets.includes(q.home)||products.has(f.product))continue
    const value=services[home][f.product]||0
    const gain=value>0?Math.min(value,stage.minPublic-stage.points):Math.min(-value,stage.minWonders-stage.wonders)
    const ratio=gain/(d.w*d.h+(waterUse[d.id]?33:0))
    if(ratio>high){best=d;high=ratio}
   }
   if(!best)break
   result.push(best);record(best)
   stage=requirement(home,products)
  }
 }
 if(result.some(d=>waterUse[d.id])&&!result.some(d=>d.id===cisterns[q.region])){
  const d=defs.find(d=>d.id===cisterns[q.region])
  if(d)result.push(d)
 }
 if(result.some(needsStorage))result.push({id:storage[q.region],w:6,h:6})
 return result
}
