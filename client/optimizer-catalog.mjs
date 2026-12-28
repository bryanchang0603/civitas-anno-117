import {layers} from './engine.mjs'
import {needGroups,stageName} from './catalog.mjs'
import {changeResearch,unlock,upgrade} from './drainage.mjs'
import {eligible} from './search/effects.mjs'
import {residenceEffects} from './search/selection.mjs'
import {display,tr} from './language.mjs'

// The editor's layout is untouched until the user applies a proposal. Multiple
// chains can list one building, so every choice is keyed by building ID.
export function createCatalog(root,{plan,B,T,q,source,esc,label,wet,fields,changed}){
 const el=s=>root.querySelector(s)
 const region=()=>fields.namedItem('region').value
 const home=()=>Number(fields.namedItem('home').value)
 const drafts=new Map()
 const draft=()=>{
  const r=region()
  if(!drafts.has(r))drafts.set(r,{
   tech:r===plan.region?[...plan.tech]:[],
   required:new Set(r===q.region?q.required:[]),
   excluded:new Set(r===q.region?q.excluded:[])
  })
  return drafts.get(r)
 }
 function tech(){
  const active=draft().tech
  return wet()&&!active.includes(unlock)?[...active,unlock]:[...active]
 }
 const checkbox=(id,key,on)=>'<label class="goalFirst"><input type="checkbox" id="'+id+'" '+(on?'checked':'')+'>'+tr(key)+'</label>'
 const modes=['Auto','Required','Excluded']
 root.innerHTML='<div class="pickTabs"><button type="button" id="pickBuildings" aria-pressed="true"></button><button type="button" id="pickTech" aria-pressed="false"></button><button type="button" id="clearPicks" class="link">'+tr('Clear')+'</button></div>'+
  '<div id="pickRules">'+checkbox('excludeNegative','Exclude penalty-only buildings',q.excludeNegative)+
   checkbox('requireBoosts','Require a boost to every priority',q.requireBoosts)+
   checkbox('allowOptional','Allow other beneficial buildings',q.allowOptional)+
   '<p id="pickHelp"></p></div>'+
  '<p id="techHelp" hidden>'+tr('Research applies to all matching buildings.')+'</p>'+
  '<div class="pickSearch"><input type="search" id="findPick"><select id="pickGroup" aria-label="'+tr('Filter')+'">'+
   ['All','Production','Services','Required','Excluded'].map(k=>'<option value="'+k+'">'+tr(k)+'</option>').join('')+'</select></div>'+
  '<div id="chosenCount" aria-live="polite"></div><div id="goalList"></div>'
 const list=el('#goalList'),search=el('#findPick'),group=el('#pickGroup')
 const negative=el('#excludeNegative'),strict=el('#requireBoosts'),optional=el('#allowOptional')
 let researching=false,pool=[],penalties=new Set(),available=[],missing=[]
 const settings=()=>({required:[...draft().required],excluded:[...draft().excluded],
  excludeNegative:negative.checked,allowOptional:optional.checked,requireBoosts:strict.checked})
 function mode(id){
  if(draft().required.has(id))return 'Required'
  return draft().excluded.has(id)||(negative.checked&&penalties.has(id))?'Excluded':'Auto'
 }
 function counts(){
  const required=draft().required
  const excluded=pool.filter(d=>mode(d.id)==='Excluded').length
  const category=required.size?'Required':'Auto'
  el('#pickBuildings').textContent=tr('Buildings')+' · '+(pool.length-excluded)
  el('#pickTech').textContent=tr('Technology')+' · '+tech().length
  strict.closest('label').hidden=!!required.size
  optional.closest('label').hidden=!required.size
  fields.namedItem('tolerance').disabled=!required.size&&!strict.checked
  el('#pickHelp').textContent=tr(category==='Required'?'Only required buildings count toward coverage. Safety support is automatic.':'Auto buildings may be skipped. Safety rules still apply.')
  el('#chosenCount').textContent=researching?tr('Technology')+' · '+tech().length+' / '+available.length:
   tr('Required')+' '+required.size+'   ·   '+tr('Excluded')+' '+excluded
  if(missing.length){
   const warning=document.createElement('div')
   warning.className='goalWarn'
   warning.textContent=tr('Required building unavailable')+' · '+missing.map(id=>display(B[id])).join(', ')
   el('#chosenCount').append(warning)
  }
 }
 const signed=n=>(n>0?'+':'')+Number(n.toFixed(4))
 const describe=f=>Object.entries(f.attrs).filter(([,v])=>v).map(([k,v])=>'<span class="'+(v<0?'goalWarn':'pickGain')+'">'+esc(label(k))+' '+signed(v)+'</span>').join(' · ')
 function row(d){
  const status=mode(d.id)
  const detail=layers(d,tech(),fields.namedItem('coverage').value).map(l=>{
   const effects=l.fx.filter(f=>f.targets.includes(home())).map(describe).filter(Boolean)
   if(!effects.length)return ''
   const scope=tr(l.road?(l.estimate?'Road estimate':'Street range'):'Effect radius')
   return '<small>'+scope+' '+(l.fallback?'≈ ':'')+Number(l.r.toFixed(3))+' · '+effects.join(' · ')+'</small>'
  }).join('')
  const blocked=negative.checked&&penalties.has(d.id)
  return '<label class="pickRow" data-status="'+status+'"><img src="'+esc(source(d))+'" alt=""><span>'+esc(display(d))+
   ' <em>'+d.w+' × '+d.h+'</em>'+detail+'</span><select data-id="'+d.id+'" aria-label="'+esc(display(d))+'">'+
   modes.map(k=>'<option value="'+k+'" '+(status===k?'selected ':'')+(k==='Auto'&&blocked?'disabled':'')+'>'+tr(k)+'</option>').join('')+'</select></label>'
 }
 function buildings(){
  const filter=group.value
  const visible=pool.filter(d=>{
   if(filter==='Required'||filter==='Excluded')return mode(d.id)===filter
   if(negative.checked&&penalties.has(d.id)&&mode(d.id)!=='Required')return false
   return filter==='All'||filter===d.group
  })
  const groups=needGroups(visible,search.value,(d,path,parts)=>[display(d),d.id,...parts.filter(Boolean).map(tr),
   ...residenceEffects(d,home(),tech()).effects.flatMap(f=>Object.keys(f.attrs).map(label))])
  const ordered=items=>items.sort((a,b)=>display(a).localeCompare(display(b))).map(row).join('')
  return (filter==='Required'||filter==='All'?ordered(missing.map(id=>B[id])):'')+groups.map(({need,raw,final,ids},i)=>{
   const stage=(title,items)=>items.length?'<h4>'+tr(title)+'</h4>'+ordered(items.map(x=>x.d)):''
   return '<details data-need="'+esc(need)+'" '+(i===0||search.value||['Required','Excluded'].includes(filter)?'open':'')+'><summary>'+tr(need)+' <span>'+ids.size+'</span></summary>'+
    stage(stageName('raw'),raw.filter(x=>x.d.group==='Production'))+stage(stageName('final'),final.filter(x=>x.d.group==='Production'))+
    stage('Services',[...raw,...final].filter(x=>x.d.group==='Services'))+'</details>'
  }).join('')||'<p>'+tr('No matching buildings')+'</p>'
 }
 function research(){
  const norm=s=>s.toLowerCase().replaceAll('\u200b','').trim()
  return available.map(t=>{
   const targets=t.buildings.map(id=>B[id]).filter(d=>d.regions.includes(region()))
   const names=[...new Set(targets.map(display))]
   if(!norm([t.name,tr(t.name),...names,...targets.map(d=>d.name)].join(' ')).includes(norm(search.value)))return ''
   const notes=[unlock,upgrade].includes(t.name)?[esc(tr(t.desc))]:
    [...new Set(targets.flatMap(d=>d.tech.filter(v=>v.name===t.name).flatMap(v=>
     v.pct?[signed(v.pct)+'% '+tr('Effect Range')]:v.effects.map(describe))))]
   return '<label><input type="checkbox" value="'+esc(t.name)+'" '+(tech().includes(t.name)?'checked ':'')+(wet()&&t.name===unlock?'disabled':'')+'>'+
    '<span>'+esc(tr(t.name))+'<small>'+esc(names.join(', '))+'</small><small class="pickGain">'+notes.join(' · ')+'</small></span></label>'
  }).join('')||'<p>'+tr('No matching research.')+'</p>'
 }
 function render(){
  list.innerHTML=researching?research():buildings()
  list.scrollTop=0
 }
 function refresh(){
  const active=tech()
  pool=eligible(B,region(),home(),active,{buildRules:true,assumeSites:fields.namedItem('assumeSites').checked,
   shrineLimit:fields.namedItem('shrineLimit').value===''?null:Number(fields.namedItem('shrineLimit').value)}).map(x=>x.d)
  penalties=new Set(pool.filter(d=>residenceEffects(d,home(),active).penaltyOnly).map(d=>d.id))
  missing=[...draft().required].filter(id=>!pool.some(d=>d.id===id))
  available=Object.values(T).filter(t=>t.buildings.some(id=>B[id].regions.includes(region())))
   .sort((a,b)=>tr(a.name).localeCompare(tr(b.name)))
  counts()
  render()
  changed()
 }
 function tab(isResearch){
  researching=isResearch
  el('#pickRules').hidden=group.hidden=researching
  el('#techHelp').hidden=!researching
  el('#pickBuildings').setAttribute('aria-pressed',!researching)
  el('#pickTech').setAttribute('aria-pressed',researching)
  search.value=''
  search.placeholder=tr(isResearch?'Find technology or building':'Buildings, goods, needs')
  search.setAttribute('aria-label',search.placeholder)
  counts();render()
 }
 el('#pickBuildings').onclick=()=>tab(false)
 el('#pickTech').onclick=()=>tab(true)
 el('#clearPicks').onclick=()=>{
  if(researching)draft().tech=[]
  else{draft().required.clear();draft().excluded.clear();group.value='All'}
  search.value='';refresh()
 }
 search.placeholder=tr('Buildings, goods, needs')
 search.setAttribute('aria-label',search.placeholder)
 search.oninput=group.onchange=render
 negative.onchange=refresh
 strict.onchange=counts
 list.onchange=({target})=>{
  if(researching){
   changeResearch(draft(),target.value,target.checked)
   const scroll=list.scrollTop
   refresh()
   list.scrollTop=scroll
   ;[...list.querySelectorAll('input')].find(x=>x.value===target.value)?.focus({preventScroll:true})
   return
  }
  const id=Number(target.dataset.id)
  const {required,excluded}=draft()
  required.delete(id);excluded.delete(id)
  if(target.value==='Required')required.add(id)
  if(target.value==='Excluded')excluded.add(id)
  if(missing.includes(id)){refresh();return}
  counts()
  if(['Excluded','Required'].includes(group.value)||negative.checked&&penalties.has(id)){render();return}
  for(const select of list.querySelectorAll('[data-id="'+id+'"]')){
   select.value=select.closest('label').dataset.status=mode(id)
  }
 }
 return {refresh,settings,tech,valid:()=>!missing.length}
}
