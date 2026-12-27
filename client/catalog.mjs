// One building may supply several chains. A catalog path is never a copy of a placed item.
const needOrder=['Food','Fashion','Household','Culture','Construction','Industry','Infrastructure',
 'Public Service','Marvels','Public safety','Worship']
const stageTitle={raw:'Raw materials',final:'Final products'}
export function stageName(stage){return stageTitle[stage]}
export const byNeed=d=>d.group==='Production'||d.group==='Services'
function termsMatch(parts,terms){
 const index=parts.filter(Boolean).join(' ').toLowerCase().replaceAll('\u200b','')
 return terms.every(word=>index.includes(word))
}
export function matchesBuilding(d,q,path,local){
 const terms=q.trim().toLowerCase().replaceAll('\u200b','').split(/\s+/)
 const c=d.catalog
 const parts=[d.name,d.group,d.category,...d.tech.map(t=>t.name),
  c?.product,c?.kind,...(c?.inputs||[]),path?.need,stageTitle[path?.stage],
  ...(path?.supplies||[]),path?.stage==='raw'?'ingredients inputs':'']
 return termsMatch(local?[...parts,...local(d,path,parts)]:parts,terms)
}
export function needGroups(list,q='',local){
 const groups=new Map()
 for(const d of list){
  for(const path of d.catalog.classes){
   if(!matchesBuilding(d,q,path,local))continue
   const {need,stage}=path
   if(!groups.has(need))groups.set(need,{need,raw:[],final:[],ids:new Set()})
   const group=groups.get(need)
   group[stage].push({d,path})
   group.ids.add(d.id)
  }
 }
 // Put harvested and extracted goods before the processors they feed.
 for(const {raw} of groups.values()){
  const intermediate=x=>Number(x.d.catalog.kind==='Intermediate Product')
  raw.sort((a,b)=>intermediate(a)-intermediate(b)||a.d.name.localeCompare(b.d.name))
 }
 return [...groups.values()].sort((a,b)=>needOrder.indexOf(a.need)-needOrder.indexOf(b.need))
}
export function productText(d,path){
 const c=d.catalog
 if(!c)return ''
 if(c.kind==='Service')return d.category==='Public Service'?'Direct service':d.category
 if(c.kind==='Support')return 'Support'
 return c.product+(c.kind==='Intermediate Product'?' · Intermediate':'')
}
