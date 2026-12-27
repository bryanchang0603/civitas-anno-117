// These additional textures are listed in the game's file index under 3dicons.
// The other workforce symbols come from each population level's workforce GUID.
const limestone={2181:'libertus',2184:'plebeian',2185:'equites',2186:'patrician',2192:'waders',2196:'smiths',2197:'aldermen',2198:'mercators',2199:'nobles'}
// Text markers keep the public planner usable without redistributed game artwork.
export function iconURL(d,name=d.name){
 const words=name.replaceAll('\u200b','').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
 const label=d.group==='Homes'?'⌂':(words.length>1?words.map(w=>w[0]).slice(0,3).join(''):words[0]?.slice(0,2)||'?').toUpperCase()
 return marker(label,'#255248',d.group==='Homes'?92:44,true)
}
function marker(label,fill,size,frame=false){
 const plate=frame?'<rect width="114" height="108" x="7" y="10" rx="22" fill="#f4ebd1" stroke="#af935c" stroke-width="4"/>':''
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128">'+plate+'<text x="64" y="67" dominant-baseline="central" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="'+size+'" fill="'+fill+'">'+label+'</text></svg>'
 return 'data:image/svg+xml,'+encodeURIComponent(svg)
}
export function peopleRecords(buildings){
 const result={}
 for(const b of Object.values(buildings)){
  const r=b.resident
  if(!r)continue
  const id=r.workforce,key=limestone[id]
  if(buildings[id]||result[id])throw Error('Duplicate workforce ID')
  const name=b.name.replace(' Residence','')
  const alias=r.workforcePath.split('/').pop().split('_workforce')[0].replace('icon_2d_','')
  const aliases=[alias,key,name.toLowerCase()].filter(Boolean).map(v=>'icon_workforce_'+v+'_0')
  result[id]={id,name:name+' workforce',aliases,iconPath:key?'data/ui/2kimages/main/3dicons/limestone_workforce/icon_'+key+'.png':r.workforcePath}
 }
 return result
}
// Render imported workforce images as white masks. Fall back to the class code.
export function badge(d,images){
 const id=d.resident.workforce
 const codes={2181:'L',2184:'Pl',2185:'E',2186:'Pa',2192:'W',2196:'S',2197:'A',2198:'M',2199:'N',149685:'Th',150543:'Po',150544:'Ch',150545:'Sc',150546:'G'}
 return images.get(id)?.src||marker(codes[id]||String(d.resident.tier),'white',78)
}
