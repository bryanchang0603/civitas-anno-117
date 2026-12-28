import {addUtilities,intakes} from './rules/catalog.mjs'
import {ruleSummary,drawRoutes} from './rules/panel.mjs'
import {statusBar} from './status-bar.mjs'
import {openObjectives,objectiveCard} from './objectives.mjs'
import {objective} from './optimizer.mjs'
import {iconURL,peopleRecords,badge} from './residents.mjs'
import {tr,display,level,translateUI,locale} from './language.mjs'
import {byNeed,needGroups,stageName,matchesBuilding,productText} from './catalog.mjs'
import {district} from './infrastructure.mjs'
import {speed,straight,traceRoute} from './engine.mjs'
import {unlock,upgrade,gate,coords,hints,initMarsh,changeResearch,readTerrain,albionSample,flooded,isDrainTool,inside} from './drainage.mjs'
import {bounds,lineBounds,pick,subtract,shift,moveArea,overlaps} from './edit.mjs'
import {cacheImages,localImages,matchImages} from "./images.mjs"
import {offerGameIcons} from './icon-welcome.mjs'
import {layers,routes,xy,center,spec,sample} from './engine.mjs'
const {buildings:B,technologies:T}=await fetch('data.json').then(r=>r.json())
addUtilities(B)
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],icon=n=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+icons[n]+'</svg>',esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
translateUI(()=>{
 regions.Roman=tr('Latium');regions.Celtic=tr('Albion');regions.Egyptian=tr('Aegyptus')
 $('#search').value=''
 refresh(true);status();pageTitle();setImageControls();$('#tip').textContent=''
})
$$('[data-i]').forEach(o=>o.outerHTML=icon(o.dataset.i))
const regions={Roman:tr('Latium'),Celtic:tr('Albion'),Egyptian:tr('Aegyptus')},groups={Homes:'house',Production:'hammer',Services:'landmark',Roads:'route',Infrastructure:'store'},order=['Bakery','Potter','Spinner','Olive Press','Porridge Stand','Garum Works','Soap Maker','Fishing Hut','Market','Tavern','Vigiles','Library','Dirt Road','Paved Road','Marble Road']
const joinLabels=(...values)=>values.map(tr).join(' · ')
const stat=(label,value)=>tr(label)+' '+value
const messageText=m=>typeof m==='function'?m():tr(m)
const initialTitle=document.title
const guideURL=()=>locale.startsWith('zh')?'guide-zh.html':'guide.html'
const pageTitle=()=>{
 document.title=locale==='en'?initialTitle:'Civitas · Anno 117 '+tr('City Planner')
 for(const link of $$('[data-guide]'))link.href=guideURL()
}
pageTitle()
const custom=new Map(),imageRecords={...B,...peopleRecords(B)}
const source=d=>custom.get(d.id)?.src||iconURL(d,display(d))
function img(d){
 const image='<img draggable="false" alt="" src="'+source(d)+'">'
 if(!d.resident)return image
 const src=badge(d,custom)
 return '<span class="homeArt">'+image+'<span class="medal" title="'+esc(level(d))+'"><img draggable="false" alt="'+esc(level(d))+'" src="'+src+'"></span></span>'
}
const label=d=>locale==='en'?display(d).replace(' Residence',''):display(d),fmt=x=>Number(x.toFixed(2)),pct=(n,total)=>total?Math.round(100*n/total):0
const updateBar=statusBar($('#districtBar'),{B,custom,esc,icon,popup})
const board=$('#board'),ctx=board.getContext('2d'),modal=$('#modal'),key='civitas.layout.v1'
let compare=[];let p={...sample(B),sampleTitle:'Aventine District'},a,selected=null,mode='select',build=null,rotation=false,view=3174,overlay=true,grid=true,undo=[],redo=[],ghost=null,drag=null,space=false,w,h,z,cx=0,cy=0,timer,road='Paved Road',ready=false
try{let v=JSON.parse(localStorage.getItem(key));if(v?.region){
 p=v
 // Older bundled examples had no sample flag. Only migrate untouched examples.
 for(const [title,create] of [['Aventine District',()=>sample(B)],['Fenwater',albionSample]]){
  if(p.sampleTitle)break
  if(p.name!==(title==='Fenwater'?'Fenwater · Albion':title))continue
  const example=create()
  example.coverage='radius';example.scopeVersion=2
  initMarsh(example)
  if(JSON.stringify(p)===JSON.stringify(example))p.sampleTitle=title
 }
}}catch{}
const sprites=new Map(),whiteSymbols=new Map()
function whiteMask(image){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=128
 const c=canvas.getContext('2d')
 c.drawImage(image,0,0,128,128)
 c.globalCompositeOperation='source-in'
 c.fillStyle='white'
 c.fillRect(0,0,128,128)
 return canvas
}
let repaint=0
function sprite(src){
 if(!sprites.has(src)){
  const im=new Image()
  im.onload=()=>{if(ready&&!repaint)repaint=requestAnimationFrame(()=>{repaint=0;paint()})}
  sprites.set(src,im);im.src=src
 }
 return sprites.get(src)
}
function drawLevel(d,x,y,u,v){
 const image=whiteSymbols.get(d.resident.workforce)||sprite(badge(d,custom))
 if(!image.width)return
 const span=Math.min(u,v),r=Math.min(21,span*(compare.length ? .185 : .243)),cx=x+1.4+r,cy=y+v-r-1.4
 ctx.save()
 ctx.lineWidth=1.2
 circle(cx,cy,r,'#163c35','#f3f5ee')
 const side=1.52*r
 ctx.drawImage(image,cx-side/2,cy-side/2,side,side)
 ctx.restore()
}
function tell(msg){clearTimeout(timer);$('#status').textContent=messageText(msg);timer=setTimeout(status,2600)}
function status(){if(editHint()){$('#status').textContent=tr(editHint());return}$('#status').textContent=build?display(build)+' · '+(rotation?build.h+' × '+build.w:build.w+' × '+build.h)+' · '+tr('Esc to finish'):mode==='move'?tr('Choose a new location'):''}
function checkpoint(){undo.push(JSON.stringify(p));if(undo.length>60)undo.shift();redo=[]}
function save(){try{localStorage.setItem(key,JSON.stringify(p))}catch{tell('Local saving unavailable. Export a copy.')}}
function restore(from,to){if(!from.length)return;let before=p.name;to.push(JSON.stringify(p));p=JSON.parse(from.pop());if(p.name!==before)fit();reset();refresh(true)}
function reset(){group=offset=cursorTile=null;selected=build=ghost=drag=null;mode='select';rotation=false;status()}
function refresh(catalog=false){
 if(!p.scopeVersion){p.coverage='radius';p.scopeVersion=2}p.coverage=current();initMarsh(p);p.operational=p.operational!==false;p.roadCost=p.roadCost==='uniform'?'uniform':'weighted'
 p.buildRules=true
 if(p.objective)p.objective.buildRules=true
 a=district(p,B);water=a.state.water;streetMap=a.state.roads;compare=compare.filter(id=>a.types.has(id));if(view!==0&&!a.types.has(view))view=a.sources.find(s=>s.fx.length)?.o.id||0
 $('#project').innerHTML='<span>'+esc(p.sampleTitle?tr(p.sampleTitle):p.name)+'</span>'+icon('chevron-down');$('#region').innerHTML=regions[p.region]+icon('chevron-down');$('#techN').textContent=p.tech.length
 if(catalog)library();updateBar(p,a);tools();inspect();paint();save()
}
let water=null,streetMap={},cursorTile=null
const drainageLabels={marsh:'Mark marsh',solid:'Solid land',gate:'Sluice gate',channel:'Channel',removeDrain:'Remove drainage'}
const waterIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 8q2.5-3 5 0t5 0t5 0t5 0M2 13q2.5-3 5 0t5 0t5 0t5 0M2 18q2.5-3 5 0t5 0t5 0t5 0"/></svg>'
function drainagePanel(){
 const el=$('#drainControls')
 if(!water){el.innerHTML='';el.hidden=true;return}
 el.hidden=false
 const tool=(k,id)=>'<button type="button" data-water="'+k+'" title="'+esc(tr(hints[k]))+'" aria-pressed="'+(mode===k)+'">'+(id&&B[id]?'<img src="'+source(B[id])+'" alt="">':'')+drainageLabels[k]+'</button>'
 const check=name=>'<label><input type="checkbox" data-unlock="'+name+'" '+(p.tech.includes(name)?'checked':'')+'>'+tr(name)+(name===upgrade?' +80':'')+'</label>'
 el.innerHTML='<div class="spread"><strong>'+waterIcon+'Drainage</strong><button class="link" data-water="help">Guide</button></div><div class="waterTools">'+tool('marsh')+tool('solid')+tool('gate',9035)+tool('channel',31120)+'</div><div class="waterResearch">'+check(unlock)+check(upgrade)+'</div>'+tool('removeDrain')
}
$('#drainControls').onclick=e=>{
 const k=e.target.closest('[data-water]')?.dataset.water
 if(!k)return
 if(k==='help')return drainageGuide()
 if((k==='gate'||k==='channel')&&!water.enabled){
  popup('Marsh Drainage','<p>Unlock gates and channels for marsh reclamation.</p><p>Flooded buildings and buildings without roads are excluded from operational coverage.</p><button id="useDrain" class="active full">Enable Marsh Drainage</button>')
  $('#useDrain').onclick=()=>{checkpoint();changeResearch(p,unlock,true);refresh();modal.close();action(k);hidePanels()}
  return
 }
 action(mode===k?'select':k);hidePanels()
}
$('#drainControls').onchange=e=>{
 if(!e.target.dataset.unlock)return
 checkpoint();changeResearch(p,e.target.dataset.unlock,e.target.checked)
 if(!p.tech.includes(unlock)&&['gate','channel'].includes(mode))reset()
 refresh()
}
function drainageGuide(){
 popup('Albion drainage','<p>Drag a rectangle to mark marsh</p><p>Place a 3 × 3 gate at a shoreline slot</p><p>Drag through marsh from a gate edge</p><p>Active channels drain up to 8 tiles away. Roads can cross them. Wet roads become walkways.</p><h3>Capacity</h3><p>'+tr('Sluice Gate')+' × 75 · '+tr('Raising Sluices')+' × 155</p><p>Linked gates share capacity. The farthest tiles lose supply first. Red outlines mark flooding. Check coastal slots and marsh industries in game.</p><p>Remove channels or gates by dragging. Roads stay in place.</p><p>Flooded buildings and buildings without roads are excluded from operational coverage.</p>')
}
function waterReport(){
 if(!water)return ''
 const {active,capacity,total,excess,disconnected,dry,wetCount,atRisk,enabled,limit}=water
 const warnings=[]
 if(a.state.locked)warnings.push('Marsh Drainage is off')
 if(disconnected)warnings.push(stat('No gate connection',disconnected))
 if(excess)warnings.push(stat('Over capacity',excess))
 if(atRisk.size)warnings.push(stat('Flooded buildings',atRisk.size)+' · '+tr(p.operational?'Operational coverage':'Potential coverage'))
 const networks=[...water.networks.values()].filter(n=>n.gates.length)
 return '<div class="hydro"><div class="spread"><strong>Marsh drainage</strong><button class="link" data-do="drainHelp">Guide</button></div><div class="spread"><span>Active channels</span><b>'+active.size+' / '+total+'</b></div><div class="waterBar"><i style="width:'+Math.min(100,pct(active.size,capacity))+'%"></i></div><div>'+stat('Sluice Gate',p.gates.length)+' × '+limit+' = '+capacity+'</div>'+(networks.length?networks.map((v,i)=>'<div>'+stat('Network',i+1)+' · '+stat('Active channels',v.used)+' / '+v.tiles+' · '+stat('Capacity',v.capacity)+'</div>').join(''):'')+'<div class="landKey"><span>'+stat('Drained land',dry.size)+'</span><span>'+stat('Wet marsh',wetCount)+'</span></div>'+warnings.map(s=>'<div class="flood">'+s+'</div>').join('')+(!total?'<p class="note">'+joinLabels('Mark marsh','Sluice Gate','Drainage Channel')+'</p>':'')+'</div>'
}
function drawTerrain(){
 if(!water)return
 ctx.save()
 for(const k in p.marsh){
  const [x,y]=coords(k),u=X(x),v=Y(y)
  if(u<-z||u>w||v<-z||v>h)continue
  const wet=water.wet(k)
  ctx.fillStyle=wet?'#95c3c1':'#c5daab';ctx.fillRect(u,v,z+.4,z+.4)
  if(wet&&z>=10&&(x+y*3)%4===0){
   ctx.strokeStyle='#46898785';ctx.lineWidth=1.25;ctx.beginPath()
   ctx.moveTo(u+.2*z,v+.52*z);ctx.quadraticCurveTo(u+.35*z,v+.35*z,u+.5*z,v+.52*z);ctx.quadraticCurveTo(u+.65*z,v+.69*z,u+.8*z,v+.52*z);ctx.stroke()
  }
 }
 ctx.restore()
}
function drawChannels(){
 if(!water)return
 ctx.save()
 for(const k in p.channels){
  const [x,y]=coords(k),u=X(x),v=Y(y),live=water.active.has(k)
  if(u<-z||u>w||v<-z||v>h)continue
  ctx.fillStyle=live?'#106979':'#a65337';ctx.fillRect(u,v,z+.5,z+.5)
  ctx.fillStyle=live?'#53bac6':'#eeb08a';ctx.fillRect(u+z*.18,v+z*.18,z*.64,z*.64)
  for(const [i,j] of [[1,0],[-1,0],[0,1],[0,-1]]){
   if(water.ids.has(xy(x+i,y+j)))ctx.fillRect(u+z*(.18+.22*i),v+z*(.18+.22*j),z*.64,z*.64)
  }
  if(p.roads[k]){
   const vertical=!!(p.roads[xy(x,y-1)]||p.roads[xy(x,y+1)])
   ctx.save();ctx.translate(u+z/2,v+z/2);if(vertical)ctx.rotate(Math.PI/2)
   ctx.fillStyle='#685439';ctx.fillRect(-z/2,-.34*z,z,.68*z)
   ctx.fillStyle=speed(p.roads[k])>1?'#e2d3b8':'#c6975d';ctx.fillRect(-z/2,-.23*z,z,.46*z);ctx.restore()
  }
 }
 for(const g of p.gates)drawGate(g)
 ctx.restore()
}
function drawGate(o){
 const u=X(o.x),v=Y(o.y),size=3*z
 ctx.save()
 rect(u+1,v+1,size-2,size-2,water.enabled?'#234f58':'#825741','#f8f3d8',3)
 const gateArt=custom.get(9035)||sprite(source(B[9035]))
 if(gateArt.naturalWidth)ctx.drawImage(gateArt,u+2,v+2,size-4,size-4)
 else{
  ctx.fillStyle='#dce6cd'
  for(let j of [.21,.46,.71])ctx.fillRect(u+j*size,v+.19*size,.08*size,.6*size)
  for(let j of [.27,.62])ctx.fillRect(u+.12*size,v+j*size,.76*size,.09*size)
 }
 ctx.restore()
}

let group=null,offset=null
const areaModes=['area','erase','eraseBox','removeDrain']
const lineModes=['road','channel','erase','removeDrain']
function editHint(){
 if(hints[mode])return hints[mode]
 if(mode==='area')return 'Drag a rectangle to select buildings and roads'
 if(mode==='placeArea')return 'Click to place selection · Esc to cancel'
 if(mode==='eraseBox')return 'Drag a rectangle to delete · Release to apply'
 if(mode==='erase')return 'Drag a straight line to delete · Release to apply'
 if(mode==='road')return tr(road)+' · '+costLabel(road)+' · '+tr('Drag a straight line')
 return ''
}
function editBar(){
 const el=$('#editBar')
 el.innerHTML=mode==='erase'||mode==='eraseBox'?'<button data-edit="erase" class="'+(mode==='erase'?'active':'')+'">Line</button><button data-edit="eraseBox" class="'+(mode==='eraseBox'?'active':'')+'">Rectangle</button><button data-edit="area">Select area</button>':
 mode==='picked'?'<b>'+stat('Selected',group.count)+'</b><button data-edit="moveGroup" class="active">'+icon('move')+'Move</button><button data-edit="deleteGroup">'+icon('trash-2')+'Delete</button><button data-edit="select" aria-label="Cancel selection">'+icon('x')+'</button>':''
 el.hidden=!el.innerHTML
 $('#status').classList.toggle('withBar',!el.hidden)
}
function groupEdit(k){
 if(k==='deleteGroup'&&group){checkpoint();p=subtract(p,group);reset();refresh();return}
 if(k==='moveGroup'&&group){mode='placeArea';offset=null;editBar();status();tools();paint();return}
 action(k)
}
$('#editBar').onclick=e=>{let k=e.target.closest('button')?.dataset.edit;if(k)groupEdit(k)}
function strokeMode(){return lineModes.includes(mode)||['area','marsh','solid','eraseBox','gate','placeArea'].includes(mode)||mode==='build'&&build?.group==='Homes'}
function stroke(x,y){
 const from=drag||{x,y}
 if(mode==='placeArea'){
  const dx=x-group.box.x-Math.floor(group.box.w/2),dy=y-group.box.y-Math.floor(group.box.h/2)
  offset={dx,dy,plan:moveArea(p,group,dx,dy)}
  return
 }
 if(mode==='gate'){
  const o=gate(x-1,y-1)
  from.gate=o;from.valid=water.enabled&&fits(o)&&p.gates.length<500
  return
 }
 if(!drag)return
 const box=lineModes.includes(mode)?lineBounds(from.x,from.y,x,y):bounds(from.x,from.y,x,y)
 from.box=box
 if(areaModes.includes(mode)){
  from.selection=pick(p,box,mode==='removeDrain')
  $('#status').textContent=box.w+' × '+box.h+' · '+stat(mode==='area'?'Selected':'Delete',from.selection.count)
 }else if(mode==='marsh'||mode==='solid'){
  from.valid=box.w*box.h<=60000
  $('#status').textContent=from.valid?box.w+' × '+box.h+' · '+tr(drainageLabels[mode]):'Select a smaller area'
 }else if(mode==='build'){
  preview(from.x,from.y)
  from.homes=straight(from.x,from.y,x,y,ghost.w,ghost.h).map(([i,j])=>shift(ghost,i-from.x,j-from.y))
  from.validHomes=from.homes.filter(o=>fits(o))
  $('#status').textContent=stat('Residences',from.validHomes.length)+' · '+stat('Blocked',from.homes.length-from.validHomes.length)
  ghost=null
 }else{
  const list=straight(from.x,from.y,x,y)
  from.run=list.map(([i,j])=>{
   const k=xy(i,j)
   const valid=!at(i,j)&&!water?.occupied.has(k)&&(mode==='road'||water.enabled&&p.marsh[k])
   return {i,j,k,valid}
  })
  const n=from.run.filter(o=>o.valid).length
  $('#status').textContent=n+' '+tr('tiles')+' · '+tr(mode==='road'?road:'Drainage Channel')+(n<list.length?' · '+stat('Blocked',list.length-n):'')
 }
}
function finishStroke(){
 const {selection,box,run,gate:g,valid,validHomes}=drag
 if(mode==='placeArea'){
  if(!offset?.plan){tell('Blocked destination · Choose a clear area');return}
  checkpoint();p=offset.plan;reset()
 }else if(mode==='area'){
  if(!selection?.count){tell('No buildings or roads selected');return}
  group=selection;mode='picked'
 }else if(selection){
  if(!selection.count){status();return}
  checkpoint();p=subtract(p,selection)
 }else if(g){
  if(!valid){tell('Gate needs a clear 3 × 3 slot');return}
  checkpoint();p.gates.push(g)
 }else if(validHomes){
  if(!validHomes.length){tell('Place homes on clear, dry land');return}
  checkpoint();p.items.push(...validHomes)
 }else if(run){
  const tiles=run.filter(o=>o.valid&&(mode==='road'?p.roads[o.k]!==road:!p.channels[o.k]))
  if(!tiles.length){status();if(mode==='channel')tell('Draw on marked marsh from a gate edge');return}
  checkpoint()
  for(const {k} of tiles)if(mode==='road')p.roads[k]=road;else p.channels[k]=true
 }else if(box&&valid){
  const next={...p.marsh}
  for(let i=box.x;i<box.x+box.w;i++)for(let j=box.y;j<box.y+box.h;j++){
   const k=xy(i,j)
   if(mode==='marsh')next[k]=true
   else if(!p.channels[k])delete next[k]
  }
  if(Object.keys(next).length>60000){tell('Marsh limit reached · 60,000 tiles');return}
  checkpoint();p.marsh=next
 }
 status();refresh()
}
function drawEdit(){
 const d=drag?.pan?null:drag
 const shade=(o,valid=true,border=true)=>{
  const color=valid?'#0a6959':'#ae3524'
  ctx.lineWidth=1.75
  ctx.fillStyle=valid?'#19866950':'#da452c66'
  ctx.fillRect(X(o.x),Y(o.y),o.w*z,o.h*z)
  if(border){ctx.strokeStyle=color;ctx.strokeRect(X(o.x),Y(o.y),o.w*z,o.h*z)}
 }
 ctx.save()
 if(d?.run)for(const {i,j,valid} of d.run)shade({x:i,y:j,w:1,h:1},valid)
 if(d?.homes)for(const o of d.homes){const valid=d.validHomes.includes(o);if(valid){ctx.globalAlpha=.7;item(o,false,false,false,false);ctx.globalAlpha=1}shade(o,valid)}
 if(d?.gate)shade(d.gate,d.valid)
 else if(mode==='gate'&&cursorTile&&!drag){
  const o=gate(cursorTile[0]-1,cursorTile[1]-1)
  shade(o,fits(o)&&water.enabled)
 }
 if(d?.box&&['marsh','solid'].includes(mode))shade(d.box,d.valid)
 const sel=d?.selection||group
 if(sel){
  const {dx=0,dy=0}=offset||{},valid=mode==='placeArea'?!!offset?.plan:['picked','area'].includes(mode)
  for(const o of [...sel.items,...sel.gates])shade(shift(o,dx,dy),valid)
  for(const k of [...sel.roads,...sel.channels]){const [x,y]=coords(k);shade({x:x+dx,y:y+dy,w:1,h:1},valid,false)}
  ctx.setLineDash([5,3]);shade(shift(sel.box,dx,dy),valid)
 }
 ctx.restore()
}

const regionB=()=>Object.values(B).filter(d=>d.regions.includes(p.region))
const expanded=new Map()
function rememberMenus(root){
 for(const node of root.querySelectorAll('details[data-key]')){
  if(!node.hasAttribute('data-search'))expanded.set(node.dataset.key,node.open)
 }
}
function fold(key,title,count,content,style,initial,q=''){
 const k=p.region+'|'+key
 const on=q||(expanded.get(k)??initial)
 return '<details class="'+style+'" data-key="'+esc(k)+'" '+(q?'data-search ':'')+(on?'open':'')+'><summary>'+title+'<small>'+count+'</small>'+icon('chevron-down')+'</summary>'+content+'</details>'
}
function needMenu(list,group,q,coverage=false){
 const sections=needGroups(list,q,searchTerms)
 const prefix=(coverage?'coverage|':'catalog|')+group
 const ids=new Set(sections.flatMap(s=>[...s.ids]))
 const html=sections.map(({need,raw,final,ids},i)=>{
  const key=prefix+'|'+need
  const levels=['raw','final'].map(stage=>{
   const items=stage==='raw'?raw:final
   if(!items.length)return ''
   const label=stageName(stage)
   const content=coverage?items.map(({d})=>coverageEntry(a.types.get(d.id))).join(''):
    '<div class="cards">'+items.map(({d,path})=>tile(d,path)).join('')+'</div>'
   return fold(key+'|'+stage,label,items.length,content,'stage '+stage,coverage||stage==='final'||!final.length,q)
  }).join('')
  return fold(key,esc(need),ids.size,levels,'needGroup',coverage||i===0,q)
 }).join('')
 return {html,count:ids.size}
}
function tile(d,path){
 const text=productText(d,path).split(' · ').map(tr).join(' · '),shown=d.catalog?.product&&text!==display(d)
 const extra=path?.supplies?.length?' · '+tr('Supplies')+' '+path.supplies.map(tr).join(', '):''
 const title=display(d)+(text?' · '+text:'')+extra+' · '+d.w+' × '+d.h
 const chosen=build?.id===d.id||(mode==='road'&&d.name===road)
 return '<button title="'+esc(title)+'" class="tile'+(chosen?' chosen':'')+'" data-id="'+d.id+'">'+img(d)+esc(label(d))+
  (shown?'<span class="productName">'+esc(text)+'</span>':'')+
  '<small>'+(d.group==='Roads'?costLabel(d.name):d.w+' × '+d.h)+'</small><span title="Building details" class="info">'+icon('info')+'</span></button>'
}
function searchTerms(d,path,parts){
 return [display(d),level(d),tr(d.group==='Homes'?'Residences':d.group),...parts.map(tr)]
}
function library(){
 const el=$('#catalog'),q=$('#search').value.trim().toLowerCase()
 rememberMenus(el)
 const previous=el.dataset.query
 el.dataset.query=q
 el.innerHTML=Object.entries(groups).map(([g,i])=>{
  const list=regionB().filter(d=>d.group===g)
  const rank=d=>order.includes(d.name)?order.indexOf(d.name):d.effects.length?100:200
  if(g!=='Homes')list.sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name))
  let html,count
  if(list.length&&byNeed(list[0]))({html,count}=needMenu(list,g,q))
  else{
   const matches=list.filter(d=>matchesBuilding(d,q,null,searchTerms))
   count=matches.length
   html='<div class="cards">'+matches.map(d=>tile(d)).join('')+'</div>'
  }
  if(!count)return ''
  return fold('catalog|'+g,icon(i)+(g==='Homes'?'Residences':g),count,html,'category',g==='Homes'||g==='Production',q)
 }).join('')||'<p class="empty">'+tr('No matching buildings')+' · '+regions[p.region]+'</p>'
 if(previous!==q||el.dataset.region!==p.region)el.scrollTop=0
 el.dataset.region=p.region
}
function coverageEntry(t){
 const v=pct(t.hits.size,a.houses.length)
 return '<button data-view="'+t.d.id+'" class="entry '+(view===t.d.id?'pick':'')+'">'+img(t.d)+'<div><div class="spread"><span>'+esc(display(t.d))+(t.list.length>1?' ×'+t.list.length:'')+'</span><b>'+(a.houses.length?v+'%':'—')+'</b></div><div class="bar"><i style="width:'+v+'%"></i></div></div></button>'
}
function catalogInfo(d){
 const c=d.catalog
 if(!c)return ''
 const names=c.classes.map(x=>tr(x.need)).join(' · ')
 const feeds=[...new Set(c.classes.flatMap(x=>x.supplies||[]))]
 return '<div class="productInfo"><b>'+esc(names)+'</b>'+
  (c.product?'<div>Produces <strong>'+esc(tr(c.product))+'</strong></div>':'')+
  (c.kind==='Intermediate Product'?'<div>Intermediate product</div>':'')+
  (c.inputs?.length?'<div>'+tr('Uses')+' '+esc(c.inputs.map(tr).join(', '))+'</div>':'')+
  (feeds.length?'<div>'+tr('Supplies')+' '+esc(feeds.map(tr).join(', '))+'</div>':'')+'</div>'
}
$('#search').oninput=library
$('#catalog').onclick=e=>{let t=e.target.closest('[data-id]');if(!t)return;let d=B[t.dataset.id];if(e.target.closest('.info'))return details(d);choose(d)}
function hidePanels(){$$('aside').forEach(v=>v.classList.remove('show'))}
function choose(d){reset();if(d.group==='Roads'){road=d.name;mode='road'}else{mode='build';build=d}hidePanels();tools();status();inspect();paint()}
const btn=(id,title,ic,active=false,disabled=false)=>'<button aria-label="'+title+'" title="'+title+'" data-action="'+id+'" class="'+(active?'active':'')+'" '+(disabled?'disabled':'')+'>'+icon(ic)+'</button>',sep='<div class="sep"></div>'
function tools(){
 editBar();drainagePanel()
 $('#tools').innerHTML=btn('select','Select / move (V)','mouse-pointer-2',mode==='select')+btn('pan','Pan (H)','hand',mode==='pan')+btn('road','Draw road (D)','route',mode==='road')+btn('erase','Delete line or rectangle (E)','eraser',['erase','eraseBox'].includes(mode))+btn('area','Select area to move or delete (B)','scan',['area','picked','placeArea'].includes(mode))+sep+btn('rotate','Rotate footprint (R)','rotate-cw',rotation,!(build||selected))+btn('undo','Undo (Ctrl Z)','undo-2',false,!undo.length)+btn('redo','Redo (Ctrl Y)','redo-2',false,!redo.length)+sep+btn('grid','Toggle grid (G)','grid-2x2',grid)
 $$('.tile').forEach(t=>t.classList.toggle('chosen',build?.id==t.dataset.id||(mode==='road'&&B[t.dataset.id].name===road)))
 board.style.cursor=mode==='pan'?'grab':mode==='select'?'default':'crosshair'
}
function action(k){
 if(k==='erase'&&mode==='erase')k='eraseBox'
 if(k==='undo'||k==='redo')return k==='undo'?restore(undo,redo):restore(redo,undo)
 if(k==='rotate'){
 if(build||mode==='move'){rotation=!rotation;if(ghost)[ghost.w,ghost.h]=[ghost.h,ghost.w]}
 else if(selected){let o={...selected,w:selected.h,h:selected.w};if(!fits(o,selected))return tell('Rotation blocked by another tile');checkpoint();Object.assign(selected,o);refresh();return}
 }else if(k==='grid')grid=!grid
 else if(k==='fit')fit()
 else if(k==='+'||k==='-')zoom(k==='+'?1.2:1/1.2)
 else if(k==='road'&&mode==='road')return roadMenu()
 else{reset();mode=k}
 tools();inspect();paint();status()
}
$('#tools').onclick=$('#zoom').onclick=e=>{let t=e.target.closest('[data-action]');if(t)action(t.dataset.action)}
function names(f){return Object.entries(f.attrs).map(([k,v])=>(v>0?'+':'')+v+' ' +tr(k==='Money'?'Income':k.replace(/([a-z])([A-Z])/g,'$1 $2'))).join(', ')}
function chips(fx){return fx.map(f=>Object.entries(f.attrs).map(([k,v])=>'<span title="'+tr('Effect')+' '+f.id+(f.tech?' · '+tr(f.tech):'')+'" class="chip '+(v<0?'neg':'')+'">'+names({attrs:{[k]:v}})+(f.tech?' · '+tr(f.tech):'')+'</span>').join('')).join('')}
function info(d){
 if(d.group==='Roads')return '<p>'+costLabel(d.name)+'</p>'+roadGuide()
 const {r,fx}=spec(d,p.tech), ranges=layers(d,p.tech,current())
 return catalogInfo(d)+'<div class="stat spread"><div class="row">'+icon('grid-2x2')+'Footprint</div><b>'+d.w+' × '+d.h+'</b></div>'+ranges.map(l=>'<div class="stat spread"><div class="row">'+icon(l.road?'route':'radius')+(l.road?(l.estimate?'Road estimate':'Street range'):'Effect radius')+'</div><b>'+(l.fallback?'≈ ':'')+fmt(l.r)+' '+tr('tiles')+'</b></div>').join('')+(fx.length?chips(fx):d.group==='Homes'?'':'<p class="note">No active residential effect.</p>')+(d.tech.length?'<button class="mini" data-tech="'+d.id+'">'+icon('book-open')+'Technology <small>'+new Set(d.tech.filter(t=>p.tech.includes(t.name)).map(t=>t.name)).size+' / '+new Set(d.tech.map(t=>t.name)).size+'</small>'+icon('chevron-right')+'</button>':'')
}
function compareCount(h){return compare.reduce((n,id)=>n+Number(a.types.get(id)?.hits.has(h)||false),0)}
function comparison(){
 const list=[...a.types.values()].filter(g=>g.d.group==='Production')
 popup('Compare production','<p class="note">Count each type once per residence, including penalties.</p>'+list.map(g=>'<label class="option"><input type="checkbox" value="'+g.d.id+'" '+((compare.length?compare.includes(g.d.id):g.list[0].fx.length)?'checked':'')+'>'+img(g.d)+'<div>'+display(g.d)+'<small>'+g.hits.size+' '+tr('Homes in range')+'</small></div></label>').join('')+'<button class="active full" id="compareNow">Show coverage</button>')
 $('#compareNow').onclick=()=>{
 let ids=$$('.option input:checked').map(i=>+i.value)
 if(!ids.length){$('#compareNow').textContent='Select at least one type';return}
 modal.close();setView(0);compare=ids;inspect();paint()
 }
}
const modes={radius:'Game effect scopes',road:'Road distance',connected:'Connected radius'}
const current=()=>Object.hasOwn(modes,p.coverage)?p.coverage:'radius'
function costLabel(name){
 return stat('Cost',p.roadCost==='uniform'||speed(name)===1?'1':'⅔')
}
function roadGuide(){
 return '<p class="note">Road costs start at the adjacent tile. Fixed radii use building centers.</p><p>Road costs are estimates. Select a home to see its shortest routes.</p><p>'+tr('Cost')+' / '+tr('tiles')+'</p><p>'+joinLabels('Dirt Road','Marsh Walkway')+' = 1<br>'+joinLabels('Paved Road','Marble Road')+' = '+(p.roadCost==='uniform'?'1':'⅔')+'</p>'
}
function routeNote(layer,home){
 if(!layer.road)return ''
 const trace=traceRoute(layer,a.adjacent.get(home),streetMap,p.roadCost)
 return '<small>'+Object.entries(trace.materials).map(([name,n])=>tr(name)+' × '+n).join(' · ')+'</small>'
}
function roadOptions(){
 const option=(id,checked,title,desc)=>'<label class="option"><input type="checkbox" id="'+id+'" '+(checked?'checked':'')+'><span>'+tr(title)+'<small>'+tr(desc)+'</small></span></label>'
 const controls=option('operational',p.operational,'Operational coverage','Flooded buildings and buildings without roads are excluded from operational coverage.')+
  option('weighted',p.roadCost==='weighted','Weighted road costs','When off, every road tile costs 1.')
 popup('Production coverage',controls+'<p class="note">Production uses the configured effect range. Public services follow their own rules.</p>'+Object.entries(modes).map(([k,name],i)=>'<button data-model="'+k+'" class="option">'+icon(k===current()?'circle-check':k==='road'?'route':'radius')+'<div>'+name+'<small>'+['Most production effects use a radius. Markets follow roads.','Estimate along roads using the radius as a distance budget. Faster roads can extend reach beyond the circle.','Both buildings must touch the same road network and be within the original radius.'][i]+'</small></div></button>').join('')+'<p class="note">The two alternative models are estimates. Services and research keep their configured ranges.</p>'+roadGuide())
 $('#operational').onchange=e=>{checkpoint();p.operational=e.target.checked;refresh()}
 $('#weighted').onchange=e=>{checkpoint();p.roadCost=e.target.checked?'weighted':'uniform';refresh(true);roadOptions();$('#weighted').focus()}
 $$('[data-model]').forEach(t=>t.onclick=()=>{checkpoint();p.coverage=t.dataset.model;modal.close();refresh()})
}
function inspect(){
 const isolated=a.state.isolated.length
 $('#roadMode').innerHTML='<button id="modeChoice">'+icon('route')+'<div><small>Coverage model</small>'+modes[current()]+'</div>'+icon('chevron-down')+'</button><div class="network">'+a.net.count+' '+tr(a.net.count===1?'road network':'road networks')+' · '+isolated+' '+tr('without road access')+'<br>'+tr(p.operational?'Operational coverage':'Potential coverage')+' · '+tr(p.roadCost==='weighted'?'Weighted road costs':'Uniform road costs')+'</div>'
 $('#modeChoice').onclick=roadOptions

 $('#overlay').className=overlay?'on':'';$('#overlay').setAttribute('aria-label',tr('Coverage overlay'));$('#overlay').setAttribute('aria-pressed',overlay)
 let html='',g=a.types.get(view),d=g?.d,n=a.houses.length,hit=g?g.hits.size:a.houses.filter(h=>a.incoming.get(h).some(({s})=>s.d.group==='Production')).length,pc=pct(hit,n),obj=build||B[selected?.id],isHome=obj?.group==='Homes'
 if(compare.length){hit=a.houses.filter(o=>compareCount(o)===compare.length).length;pc=pct(hit,n)}
 if(water?.atRisk.has(selected))html+='<p class="flood">This footprint includes wet marsh. Restore drainage to use it.</p>'
 if(obj){
 html+='<div class="source">'+img(obj)+'<div><strong>'+display(obj)+'</strong><small>'+(build?tr('Placing'):selected.x+', '+selected.y)+' · '+obj.w+' × '+obj.h+'</small></div><button data-do="cancel" title="Deselect">'+icon('x')+'</button></div>'
 if(selected&&!intakes.has(selected.id))html+='<p class="note">'+(a.links.get(selected)?.size?tr('Road access · Network')+' '+[...a.links.get(selected)].join(', '):'No adjacent road')+'</p>'
 if(selected)html+='<div class="actions"><button data-do="move">'+icon('move')+'Move</button><button title="Copy" data-do="copy">'+icon('copy')+'</button><button title="Delete" data-do="delete">'+icon('trash-2')+'</button><button title="Details" data-do="detail">'+icon('info')+'</button></div>'
 if(isHome&&selected){
 let list=a.incoming.get(selected)||[]
 if(compare.length){
 let missing=compare.filter(i=>!a.types.get(i).hits.has(selected))
 html+='<p class="note">'+(missing.length?tr('Missing')+' · '+missing.map(i=>display(B[i])).join(', '):'All selected production types reach this home.')+'</p>'
 }
 html+='<div class="section"><h3>'+tr('Effect groups in range')+' ('+list.length+')</h3>'+list.map(({s,applied,dist,layer})=>'<button class="entry" data-select="'+p.items.indexOf(s.o)+'">'+img(s.d)+'<div>'+display(s.d)+'<small>'+fmt(dist)+' / '+fmt(layer.r)+' · '+tr(layer.road?'Road estimate':'Radius')+'</small>'+routeNote(layer,selected)+chips(applied)+'</div></button>').join('')+(!list.length?'<p class="note">No active sources reach this home.</p>':'')+'</div>'
 }else if(!isHome){
 let src=a.sources.find(s=>s.o===selected)
 html+=info(obj)+(src?'<div class="stat spread">Homes in range <b>'+src.hits.size+' / '+n+'</b></div>':'')
 }else html+='<p class="note">Click an empty tile to place. Drag to lay out a row of homes.</p>'
 html+='<div class="section"><h3>District coverage</h3>'
 }
 if(compare.length)html+='<button class="source" data-do="compare">'+icon('layers')+'<div><strong>'+compare.length+' '+tr('production types')+'</strong><small>'+compare.map(i=>display(B[i])).join(', ')+'</small></div>'+icon('settings-2')+'</button><button class="mini" data-do="single">Exit comparison '+icon('x')+'</button>'
 else html+='<button class="source" data-do="filter">'+(d?img(d):icon('layers'))+'<div><strong>'+(d?display(d):'All production')+'</strong><small>'+(d?g.list.length+' '+tr('placed')+' · '+(g.list[0].ranges.map(l=>fmt(l.r)+(' '+tr(l.road?'by road':'tiles'))).join(' / ')||'No effect'):'At least one production effect')+'</small></div>'+icon('chevron-down')+'</button>'
 html+='<div class="meter"><div class="donut" style="background:conic-gradient(#317456 '+pc+'%,#e6e8de 0)"><b>'+(n?pc+'%':'—')+'</b></div><div><strong>'+hit+' / '+n+'</strong><div>Residences covered</div><small>'+(n-hit)+(' '+tr(compare.length?'missing coverage':'uncovered'))+'</small></div></div>'
 if(!compare.length&&a.sources.some(s=>s.d.group==='Production'))html+='<button class="soft full" style="margin-bottom:16px" data-do="compare">'+icon('layers')+'Compare production</button>'
 if(!obj&&d&&!compare.length){html+='<div class="section"><div class="spread"><h3>Building effects</h3><button class="link" data-info="'+d.id+'">Details</button></div>'+info(d)+'</div>'}
 if(obj)html+='</div>'
 rememberMenus($('#analysis'))
 for(let group of ['Production','Services','Infrastructure']){
  const list=[...a.types.values()].filter(t=>t.d.group===group)
  if(!list.length)continue
  const body=byNeed(list[0].d)?needMenu(list.map(t=>t.d),group,'',true).html:list.map(coverageEntry).join('')
  html+='<div class="section"><div class="spread"><h3>'+group+'</h3><small>Coverage</small></div>'+body+'</div>'
 }
 if(!a.sources.length)html+='<p class="empty">Place production buildings and residences to compare their coverage.</p>'
 html+='<button class="mini" data-do="guide">'+icon('info')+'How coverage works</button>'
 $('#analysis').innerHTML=objectiveCard(p,B,a)+ruleSummary(p,B,a.state,selected,esc)+waterReport()+html
 $('#legend').innerHTML=!overlay?'':compare.length&&!(selected&&isHome)?'<b></b>'+stat('All',compare.length)+' <b style="background:#97621e"></b>Some <b style="background:#913e2a"></b>None':selected&&isHome?'<b></b>In range <b class="focus"></b>Selected home':'<b></b>Covered <b class="off"></b>Uncovered <b class="focus"></b><span>Source</span>'
}
function setView(id){compare=[];reset();view=id;overlay=true;inspect();paint();tools();$('#analysis').scrollTop=0;hidePanels()}
function select(o){reset();selected=o;if(o&&!compare.length&&B[o.id].group!=='Homes')view=o.id;inspect();tools();paint();$('#analysis').scrollTop=0}
function remove(){if(selected){checkpoint();p.items.splice(p.items.indexOf(selected),1);reset();refresh()}}
$('#overlay').onclick=()=>{overlay=!overlay;inspect();paint()}
$('#analysis').onchange=e=>{
 if(e.target.id!=='permitInput'||!e.target.checkValidity())return
 checkpoint()
 const q=p.objective||p
 q.shrineLimit=e.target.value===''?null:e.target.valueAsNumber
 refresh()
 const details=$('#permitInput')?.closest('details')
 if(details)details.open=true
}
$('#analysis').onclick=e=>{
 let t=e.target.closest('button')?.dataset;if(!t)return
 if(t.locate!==undefined){
  const o=p.items[+t.locate];if(!o)return
  ;[cx,cy]=center(o);z=Math.max(z,12);select(o);return
 }
 if(t.view)return setView(+t.view)
 if(t.select!==undefined)return select(p.items[t.select])
 if(t.info)return details(B[t.info])
 if(t.tech)return technologies(+t.tech)
 switch(t.do){
 case 'compare':comparison();break
 case 'single':setView(compare[0]);break
 case 'objectives':$('#openGoals').click();break
 case 'guide':guide();break
 case 'drainHelp':drainageGuide();break
 case 'filter':popup('Coverage layer','<button class="option" data-v="0">'+icon('layers')+'All production</button>'+[...a.types.values()].map(t=>'<button class="option" data-v="'+t.d.id+'">'+img(t.d)+display(t.d)+'<small>'+t.list.length+' '+tr('placed')+'</small></button>').join(''));break
 case 'cancel':action('select');break
 case 'delete':remove();break
 case 'copy':choose(B[selected.id]);break
 case 'move':mode='move';hidePanels();status();tools();break
 case 'detail':details(B[selected.id]);break
 }
}

function fit(){
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
 function add(x,y,r,b){x0=Math.min(x0,x);x1=Math.max(x1,r);y0=Math.min(y0,y);y1=Math.max(y1,b)}
 for(let o of p.items)add(o.x,o.y,o.x+o.w,o.y+o.h)
 for(let key in p.roads){let [x,y]=key.split(',').map(Number);add(x,y,x+1,y+1)}
 for(const key in p.marsh){const [x,y]=coords(key);add(x,y,x+1,y+1)}
 for(const g of p.gates||[])add(g.x,g.y,g.x+3,g.y+3)
 if(p.objective)add(0,0,p.objective.width,p.objective.height)
 if(!isFinite(x0))add(-15,-10,15,10)
 cx=(x0+x1)/2;cy=(y0+y1)/2;z=Math.max(.5,Math.min(32,(w-36)/(x1-x0+4),(h-150)/(y1-y0+3)))
}
function resize(){let r=devicePixelRatio||1;w=board.clientWidth;h=board.clientHeight;board.width=w*r;board.height=h*r;ctx.setTransform(r,0,0,r,0,0);fit();paint()}
const X=x=>w/2+(x-cx)*z,Y=y=>h/2+(y-cy)*z
function zoom(f,x=w/2,y=h/2){let old=z;z=Math.min(65,Math.max(.5,z*f));cx+=(x-w/2)*(1/old-1/z);cy+=(y-h/2)*(1/old-1/z);paint()}
function rect(x,y,u,v,color,line,r=0){ctx.beginPath();ctx.roundRect(x,y,u,v,r);if(color){ctx.fillStyle=color;ctx.fill()}if(line){ctx.strokeStyle=line;ctx.stroke()}}
function circle(x,y,r,color,line){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);if(color){ctx.fillStyle=color;ctx.fill()}if(line){ctx.strokeStyle=line;ctx.stroke()}}
function item(o,active,covered,muted,chosen){
 let x=X(o.x),y=Y(o.y),u=o.w*z,v=o.h*z,d=B[o.id],im=custom.get(o.id)||sprite(source(d)),margin=Math.min(1.6,z*.1)
 ctx.save()
 ctx.lineWidth=chosen?2.6:active?2:1.2
 if(z<4){rect(x,y,u,v,active?'#f8c363':covered?'#67a678':muted?'#c5b59e':'#f1dec3',chosen?'white':'#687157');ctx.restore();return}
 let fill=active?'#ffe6a4':covered?'#b6dcb1':muted?'#e4d9bd':'#efdfb9'
 ctx.shadowColor='#49381642';ctx.shadowBlur=2;ctx.shadowOffsetY=2
 rect(x+margin,y+margin,u-2*margin,v-2*margin,fill,chosen?'#073f31':active?'#b46512':covered?'#42805c':muted?'#988968':'#a28b57',Math.min(5,z*.2))
 ctx.shadowColor='transparent'
 if(muted)ctx.globalAlpha=.6
 if(im?.naturalWidth){
 const ratio=Math.min((u-2*margin-2)/im.naturalWidth,(v-2*margin-2)/im.naturalHeight)
 let iw=ratio*im.naturalWidth,ih=ratio*im.naturalHeight
 ctx.drawImage(im,x+(u-iw)/2,y+(v-ih)/2,iw,ih)
 }
 ctx.restore()
 if(d.resident)drawLevel(d,x,y,u,v)
 if(chosen){ctx.lineWidth=1.5;rect(x+3,y+3,u-6,v-6,null,'white',3)}
}
function paint(){
 if(!a||!z)return
 ctx.fillStyle='#e3e6d2';ctx.fillRect(0,0,w,h)
 let minX=Math.floor(cx-w/2/z),maxX=Math.ceil(cx+w/2/z),minY=Math.floor(cy-h/2/z),maxY=Math.ceil(cy+h/2/z)
 const chosenHome=a.incoming.has(selected),sources=chosenHome?a.incoming.get(selected).map(t=>t.s):a.sources.filter(s=>view?s.o.id===view:s.d.group==='Production'&&s.fx.length)
 const hits=new Set(sources.flatMap(s=>[...s.hits.keys()])),highlighted=new Set(sources.map(s=>s.o))
 let gra=ctx.createRadialGradient(w*.45,h*.4,0,w*.5,h*.5,Math.max(w,h)*.7);gra.addColorStop(0,'#ffffff30');gra.addColorStop(1,'#9aaf711f');ctx.fillStyle=gra;ctx.fillRect(0,0,w,h)
 drawTerrain()
 if(grid){
 ctx.lineWidth=1
 let step=z<2?10:z<7?5:1
 for(let j=0;j<2;j++){
 ctx.beginPath()
 for(let x=Math.floor(minX/step)*step;x<maxX;x+=step)if(+(x%(step*5)===0)===j){let i=Math.round(X(x))+.5;ctx.moveTo(i,0);ctx.lineTo(i,h)}
 for(let y=Math.floor(minY/step)*step;y<maxY;y+=step)if(+(y%(step*5)===0)===j){let i=Math.round(Y(y))+.5;ctx.moveTo(0,i);ctx.lineTo(w,i)}
 ctx.strokeStyle=j?'#56694032':'#5669401b';ctx.stroke()}
 }
 function ring(o,r,ghost=false){
 let [x,y]=center(o);ctx.save();ctx.lineWidth=1.7;ctx.setLineDash([7,5]);circle(X(x),Y(y),r*z,ghost?'#ffd47a2f':'#529c651c',ghost?'#b67317':'#347a53');ctx.restore()
 }
 if(!chosenHome&&compare.length){highlighted.clear();for(let o of p.items)if(compare.includes(o.id))highlighted.add(o)}
 let routeSet=new Set(),previewing=ghost&&(mode==='move'||mode==='build')
 if(overlay&&chosenHome&&!previewing){
  for(const {layer} of a.incoming.get(selected))if(layer.road){
   for(const k of traceRoute(layer,a.adjacent.get(selected),streetMap,p.roadCost).path)routeSet.add(k)
  }
 }
 if(overlay&&previewing){
 const gd=B[ghost.id],q=spec(gd,p.tech)
 for(const l of layers(gd,p.tech,current()))if(l.road)for(let k of routes(ghost,streetMap,l.r,p.roadCost).keys())routeSet.add(k)
 }
 if(overlay&&!previewing&&!chosenHome&&view&&!compare.length)for(let s of sources)if(s.fx.length&&!s.blocked){
 for(const l of s.ranges)if(l.streets){for(let k of l.streets.keys())routeSet.add(k)}else ring(s.o,l.r)
 }
 for(let k in p.roads){
 let [x,y]=k.split(',').map(Number),px=X(x),py=Y(y),name=streetMap[k]||p.roads[k],lit=routeSet.has(k)
 if(px<-z||px>w||py<-z||py>h)continue
 ctx.fillStyle=lit?'#469273':name==='Paved Road'?'#c3b394':name==='Marsh Walkway'?'#96724b':name==='Dirt Road'?'#b09367':'#efeee6';ctx.fillRect(px,py,z+.5,z+.5)
 if(z>6){
 ctx.lineWidth=.75;ctx.strokeStyle=lit?'#4d8352':'#7b6a514f'
 ctx.strokeRect(px,py,z,z);ctx.beginPath()
 if(name==='Marsh Walkway'){for(let r of [.2,.5,.8]){ctx.moveTo(px,py+z*r);ctx.lineTo(px+z,py+z*r)}}else if(name!=='Dirt Road'){ctx.moveTo(px,py+z*.5);ctx.lineTo(px+z,py+z*.5);ctx.moveTo(px+z*.5,py);ctx.lineTo(px+z*.5,py+z*.5)}
 ctx.stroke();ctx.fillStyle='#fff5cd55';ctx.fillRect(px+1,py+1,z-2,1)}
 }
 drawChannels()
 drawRoutes(a.state.rules,ctx,X,Y,z)
 if(p.objective){
  ctx.save();ctx.strokeStyle='#735124';ctx.lineWidth=2;ctx.setLineDash([6,4])
  ctx.strokeRect(X(0)-1,Y(0)-1,p.objective.width*z+2,p.objective.height*z+2);ctx.restore()
 }
 for(let o of p.items){
 if(X(o.x)>w||Y(o.y)>h||X(o.x+o.w)<0||Y(o.y+o.h)<0)continue
 let home=a.incoming.has(o),inRange=chosenHome?highlighted.has(o):hits.has(o),active=chosenHome?o===selected:highlighted.has(o)
 if(overlay&&compare.length&&home&&!chosenHome){
 let count=compareCount(o),ok=count===compare.length
 item(o,false,ok,!ok,false)
 let [x,y]=center(o),size=Math.min(14,z*.8);x+=o.w*.12;y-=o.h*.10
 if(z>=7){
 circle(X(x),Y(y),size,ok?'#15573f':count?'#97621e':'#913e2a','white')
 ctx.textAlign='center';ctx.fillStyle='#fff';ctx.font='bold '+size+'px DM, sans-serif';ctx.fillText(count,X(x),Y(y)+size*.36)
 }
 continue
 }
 item(o,overlay&&active,overlay&&inRange,overlay&&!chosenHome&&home&&!inRange&&sources.length,o===selected)
 }
 if(overlay&&a.state.rules)for(const [o] of a.state.rules.issues){
  const x=X(o.x),y=Y(o.y)
  if(x>w||y>h||x+o.w*z<0||y+o.h*z<0)continue
  ctx.save();ctx.strokeStyle='#ac492e';ctx.lineWidth=Math.min(2.5,z*.4)
  ctx.strokeRect(x+1,y+1,o.w*z-2,o.h*z-2);ctx.restore()
 }
 if(ghost&&(mode==='build'||mode==='move')){
 let valid=fits(ghost,mode==='move'?selected:null),d=B[ghost.id],q=spec(d,p.tech)
 if(overlay)for(let l of layers(d,p.tech,current()))if(!l.road)ring(ghost,l.r,true)
 ctx.globalAlpha=.8;item(ghost,true,false,false,false);ctx.globalAlpha=1
 ctx.lineWidth=2;rect(X(ghost.x),Y(ghost.y),ghost.w*z,ghost.h*z,valid?'#85df7d24':'#f6564677',valid?'#146641':'#a63b29',3)
 }
 if(overlay&&z>=6)for(let [o,networks] of a.links)if(!networks.size){
 let x=X(o.x+o.w)-4,y=Y(o.y)+4
 circle(x,y,8,'#9e4328','white');ctx.fillStyle='white';ctx.font='bold 12px DM, sans-serif';ctx.textAlign='center';ctx.fillText('!',x,y+4)
 }
 if(overlay&&!compare.length&&view&&sources.length===1&&!ghost&&!chosenHome&&z>=8){
 let o=sources[0].o,txt=display(B[o.id]),x=X(center(o)[0]),y=Y(o.y)-10
 ctx.font='600 13px DM, sans-serif';let ww=ctx.measureText(txt).width+20
 rect(x-ww/2,y-23,ww,24,'#174938',null,6);ctx.fillStyle='#174938';ctx.beginPath();ctx.moveTo(x-6,y);ctx.lineTo(x,y+6);ctx.lineTo(x+6,y);ctx.fill()
 ctx.textAlign='center';ctx.fillStyle='white';ctx.fillText(txt,x,y-7)
 }
 if(water)for(const o of water.atRisk){
  ctx.lineWidth=2.5;rect(X(o.x)+1,Y(o.y)+1,z*o.w-2,z*o.h-2,'#da482b45','#a43a2a',3)
 }
 drawEdit()
 $('#zoom').innerHTML=btn('-','Zoom out','minus')+'<button data-action="fit" title="Fit district">'+Math.round(z/16*100)+'%</button>'+btn('+','Zoom in','plus')+sep+btn('fit','Fit district (F)','maximize')
}
function at(x,y){return p.items.find(o=>x>=o.x&&x<o.x+o.w&&y>=o.y&&y<o.y+o.h)}
function fits(o,ignore=null,plan=p){
 if(plan.gates?.some(g=>overlaps(o,g)))return false
 if(plan===p&&water&&flooded(o,water.wet))return false
 if(plan.items.some(i=>i!==ignore&&i.x<o.x+o.w&&o.x<i.x+i.w&&i.y<o.y+o.h&&o.y<i.y+i.h))return false
 for(let i=0;i<o.w;i++)for(let j=0;j<o.h;j++)if(plan.roads[xy(o.x+i,o.y+j)]||plan.channels?.[xy(o.x+i,o.y+j)])return false
 return true
}
function point(e){let b=board.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]}
function cell(e){let [x,y]=point(e);return [Math.floor((x-w/2)/z+cx),Math.floor((y-h/2)/z+cy)]}
function preview(x,y){
 let b=build||selected;if(!b)return
 let u=rotation?b.h:b.w,v=rotation?b.w:b.h
 ghost={id:b.id,w:u,h:v,x:x-(drag?.dx??Math.floor(u/2)),y:y-(drag?.dy??Math.floor(v/2))}
}
function apply(x,y){
 if(build){preview(x,y);if(!fits(ghost))return;checkpoint();drag.changed=true;p.items.push({...ghost});if(!compare.length)view=build.id}
}
board.oncontextmenu=e=>{e.preventDefault();action('select')}
board.onpointerdown=e=>{
 if(e.button===2||drag)return
 $('#tip').textContent='';board.setPointerCapture(e.pointerId)
 let [x,y]=cell(e),[u,v]=point(e),o=at(x,y)
 drag={x,y,u,v,cx,cy,pan:mode==='pan'||space||e.button===1,orig:mode}
 if(drag.pan)return
 if(mode==='picked'){group=offset=null;mode='area';tools();status()}
 if(strokeMode()){stroke(x,y);paint();return}
 if(mode==='select'){
 if(o){select(o);drag={x,y,u,v,cx,cy,orig:'select',dx:x-o.x,dy:y-o.y}}
 else{select(null);drag={pan:true,cx,cy,u,v}}
 }else if(mode==='move')preview(x,y)
 else{apply(x,y);paint()}
}
board.onpointermove=e=>{
 let [x,y]=cell(e),[u,v]=point(e)
 if(drag?.pan){cx=drag.cx-(u-drag.u)/z;cy=drag.cy-(v-drag.v)/z;paint();return}
 cursorTile=[x,y]
 if(drag&&strokeMode()){stroke(x,y);paint();return}
 if(!drag&&mode==='placeArea'){stroke(x,y);paint();return}
 if(!drag&&mode==='gate'){paint();return}
 if(drag?.orig==='select'&&selected&&Math.hypot(u-drag.u,v-drag.v)>5)mode='move'
 if(mode==='move'||mode==='build'){preview(x,y);paint()}
 if(!drag&&mode==='select'){
 let o=at(x,y),t=$('#tip');t.textContent=o?display(B[o.id])+(a.incoming.has(o)?' · '+new Set(a.incoming.get(o).map(x=>x.s)).size+' '+tr('sources'):''):tileTip(x,y)
 t.style.left=Math.max(4,Math.min(w-t.offsetWidth-6,u+15))+'px';t.style.top=Math.min(h-42,v+17)+'px'
 }
}
function tileTip(x,y){
 const k=xy(x,y),r=streetMap[k],parts=[]
 if(r)parts.push(tr(r)+' · '+costLabel(r))
 if(water?.occupied.has(k))parts.push(tr('Sluice gate')+' · '+stat('Capacity',water.limit))
 else if(p.channels?.[k]){
  const network=water.networks.get(water.ids.get(k))
  parts.push(water.active.has(k)?'Active channel':!water.enabled?'Marsh Drainage is off':!network.gates.length?'No gate connection':'Over capacity')
 }
 else if(p.marsh?.[k])parts.push(water.dry.has(k)?'Drained land':'Wet marsh')
 return parts.map(tr).join(' · ')
}
board.onpointerleave=()=>{$('#tip').textContent='';if(!drag){ghost=cursorTile=null;paint()}}
board.onpointerup=board.onpointercancel=e=>{
 if(!drag)return
 if(!drag.pan&&strokeMode()){
  if(e.type==='pointercancel')status()
  if(e.type!=='pointercancel'){stroke(...cell(e));finishStroke()}
  drag=null;ghost=null;paint();return
 }
 if(!drag.pan&&mode==='move'&&ghost){
 if(fits(ghost,selected)){checkpoint();Object.assign(selected,ghost);status()}else tell('Placement blocked')
 mode='select';rotation=false;ghost=null;status();refresh()
 }else if(drag.changed)refresh()
 else if(build&&!drag.pan)tell('Placement blocked')
 if(e.pointerType==='touch'){
 ghost=null;if(mode==='select'&&selected)$('#right').classList.add('show')
 }
 drag=null;ghost=null;paint()
}
board.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),...point(e))};board.onauxclick=e=>e.preventDefault()
window.onkeydown=e=>{
 if($('dialog[open]')||e.target.closest?.('#districtBar')&&[' ','Enter'].includes(e.key)||e.target.matches?.('input:not([type=checkbox]),select'))return
 if(e.key===' '){space=true;e.preventDefault();return}
 if(e.ctrlKey||e.metaKey){if(['z','y'].includes(e.key.toLowerCase())){e.preventDefault();action(e.shiftKey||e.key==='y'?'redo':'undo')}return}
 if(mode==='picked'&&['Delete','Backspace','m','M'].includes(e.key)){e.preventDefault();groupEdit(e.key.toLowerCase()==='m'?'moveGroup':'deleteGroup');return}
 let k={v:'select',b:'area',d:'road',g:'grid',r:'rotate',f:'fit',h:'pan',e:'erase',escape:'select','+':'+','-':'-'}[e.key.toLowerCase()]
 if(k)action(k);if(e.key==='Delete'||e.key==='Backspace')remove()
}
window.onkeyup=()=>space=false;window.onblur=()=>space=false
$('#showL').onclick=()=>{hidePanels();$('#left').classList.add('show')};$('#showR').onclick=()=>{hidePanels();$('#right').classList.add('show')};$$('[data-close]').forEach(t=>t.onclick=hidePanels)

function popup(title,html){
 modal.innerHTML='<div class="mhead"><h2>'+tr(title)+'</h2><button id="close" title="Close">'+icon('x')+'</button></div><div class="inside">'+html+'</div>';$('#close').onclick=()=>modal.close()
 if(!modal.open)modal.showModal();modal.scrollTop=0
}
function details(d){
 popup(display(d),'<div class="cardHead">'+img(d)+'<div><strong>'+(d.resident?level(d):tr(d.category))+'</strong><p class="note">'+regions[p.region]+' · GUID '+d.id+'</p></div></div>'+info(d)+'<p class="note">Effects are shown before stacking. Each residence counts once.</p><button id="place" class="active full">Place building</button>')
 $('#place').onclick=()=>{modal.close();choose(d)};let t=modal.querySelector('[data-tech]');if(t)t.onclick=()=>technologies(d.id)
}
function technologies(id){
 let list=Object.values(T).filter(t=>t.buildings.some(i=>id?i===id:B[i].regions.includes(p.region))).sort((a,b)=>a.name.localeCompare(b.name))
 popup('Technology','<p class="note">'+(id?display(B[id])+' · ':'')+regions[p.region]+' · '+tr('Research applies to all matching buildings.')+'</p><div class="field">'+icon('search')+'<input type="search" id="research" placeholder="Find technology or building"></div><div class="spread"><button id="clear" class="link">Clear shown</button><button id="done" class="active">Done</button></div><div id="techList"></div>')
 function render(){
 let q=$('#research').value.toLowerCase()
 $('#techList').innerHTML=list.map(t=>{
 let targets=t.buildings.map(i=>B[i]).filter(d=>d.regions.includes(p.region)),labels=[...new Set(targets.map(display))]
 if(![t.name,tr(t.name),...labels,...targets.map(d=>d.name)].join(' ').toLowerCase().replaceAll("\u200b","").includes(q))return ''
 let notes=[unlock,upgrade].includes(t.name)?[tr(t.desc)]:[...new Set(targets.flatMap(d=>d.tech.filter(v=>v.name===t.name).flatMap(v=>v.pct?['+'+v.pct+'% '+tr('Effect Range')]:v.effects.map(names))))]
 return '<label class="option"><input type="checkbox" value="'+esc(t.name)+'" '+(p.tech.includes(t.name)?'checked':'')+'><div><b>'+tr(t.name)+'</b><small>'+labels.join(', ')+'</small><small style="color:#205a46">'+notes.join(' · ')+'</small></div></label>'}).join('')||'<p class="empty">No matching research.</p>'
 }
 $('#research').oninput=render;render()
 $('#techList').onchange=e=>{checkpoint();let t=e.target;changeResearch(p,t.value,t.checked);if(isDrainTool(mode)&&!p.tech.includes(unlock))reset();render();refresh()}
 $('#clear').onclick=()=>{checkpoint();let visible=$$('#techList input').map(t=>t.value);for(const name of visible)changeResearch(p,name,false);if(isDrainTool(mode)&&!p.tech.includes(unlock))reset();render();refresh()}
 $('#done').onclick=()=>modal.close()
}
function roadMenu(){popup('Road type',regionB().filter(d=>d.group==='Roads').map(d=>'<button class="option" data-road="'+d.id+'">'+icon('route')+display(d)+' · '+costLabel(d.name)+(road===d.name?icon('check'):'')+'</button>').join(''))}
modal.onclick=e=>{let t=e.target.closest('button')?.dataset;if(e.target===modal){let b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)modal.close()}
 if(t?.v){setView(+t.v);modal.close()}if(t?.road){choose(B[t.road]);modal.close()}}
function guide(){
 const controls=[['B','Select area'],['E','Delete line or rectangle'],['R','Rotate footprint'],['D','Draw road'],['H / '+tr('Space'),'Pan'],['F','Fit district'],['Ctrl Z','Undo'],['Esc','Cancel']]
 const shortcuts=controls.map(([key,label])=>'<div class="stat spread">'+tr(label)+'<b>'+key+'</b></div>').join('')
 popup('Planner guide','<h3>Controls</h3><p>Select a building to move it. Right-click or press Esc to finish. Drag to place a straight row of homes, roads or channels.</p>'+shortcuts+'<p>Select the road tool again to change materials. Undo reverses the entire stroke.</p><h3>Buildings</h3><p>Search by building, good or need. Shared suppliers appear under each relevant need and count once.</p><p>'+joinLabels('Raw materials','Intermediate Product')+'<br>'+joinLabels('Final products','Public Service')+'</p><h3>Coverage</h3><p>Gold marks sources, green marks covered homes and red warns of missing roads. Select a residence to inspect overlaps.</p><p>Effects are shown before stacking. Each residence counts once.</p><p>Count each type once per residence, including penalties.</p>'+roadGuide()+'<p>Research applies district-wide. Coverage assumes operating buildings and excludes supply, advisor effects and attribute totals. Verify estimates in game.</p><h3>Storage</h3><p>This browser keeps one layout. Export JSON to save additional versions.</p><p><a href="data.json" download>'+joinLabels('Download','Buildings','Research')+' (JSON)</a></p><p class="note">Anno 117 © Ubisoft · <a href="https://github.com/Taludas/Anno-117-Layout-Tool/tree/fddaff6c7134fb6dc0e94ce2ab67e1c3c1cdde63" target="_blank">Taludas’s Layout Tool v3.0.2.4</a> (<a href="LICENSE.txt" target="_blank">MIT</a>) · <a href="bcdec-license.txt" target="_blank">bcdec</a></p>')
}
$('#help').onclick=guide;$('#tech').onclick=()=>technologies()
function opt(id,i,name,note=''){return '<button class="option" id="'+id+'">'+icon(i)+'<div>'+name+(note?'<small>'+note+'</small>':'')+'</div></button>'}
$('#openGoals').onclick=()=>openObjectives({plan:p,B,T,regions,source,loadPlan,esc,selectedHome:B[selected?.id]?.resident?selected.id:null})
function loadPlan(plan){
 compare=[];checkpoint();p=plan;road=(plan.objective&&Object.values(plan.roads)[0])||'Paved Road';reset();$('#search').value='';view=p.items.find(o=>B[o.id].group==='Production')?.id||0;fit();refresh(true);modal.close();hidePanels()
}
function newPlan(){
 popup('New layout','<p class="note">Replaces this browser’s current layout. Export a copy first to keep it.</p><label>Layout name<input type="text" id="name" maxlength="60" value="'+esc(tr('New District'))+'"></label><h3>Province</h3><select id="province">'+Object.keys(regions).map(k=>'<option value="'+k+'" '+(k===p.region?'selected':'')+'>'+regions[k]+'</option>').join('')+'</select><div class="actions"><button class="active full" id="new">Create blank layout</button></div>'+opt('demo','map','Open sample district',joinLabels('Aventine District','Latium'))+opt('fenDemo','map','Open Albion drainage sample',joinLabels('Fenwater','Sluice Gate','Drainage Channel')))
 $('#new').onclick=()=>loadPlan({name:$('#name').value.trim()||tr('New District'),region:$('#province').value,items:[],tech:[],roads:{}})
 $('#demo').onclick=()=>loadPlan({...sample(B),sampleTitle:'Aventine District'})
 $('#fenDemo').onclick=()=>loadPlan({...albionSample(),sampleTitle:'Fenwater'})
}
$('#region').onclick=newPlan
$('#project').onclick=()=>{
 popup('Layout','<div class="row"><input aria-label="Layout name" id="rename" type="text" maxlength="60" value="'+esc(p.sampleTitle?tr(p.sampleTitle):p.name)+'"><button id="save" class="active">Rename</button></div><p class="note">'+regions[p.region]+' · '+tr('Saved in this browser')+'</p>'+opt('blank','file-plus-2','New layout','Choose a province or open the sample')+opt('read','upload','Import layout','Civitas JSON · Taludas .a117l (90°)')+opt('guide','circle-help','Planner guide'))
 $('#save').onclick=()=>{checkpoint();p.name=$('#rename').value.trim()||p.name;delete p.sampleTitle;modal.close();refresh()};$('#blank').onclick=newPlan;$('#read').onclick=()=>$('#import').click();$('#guide').onclick=guide
}
function download(file,data,type='application/json'){
 let link=document.createElement('a');link.href=URL.createObjectURL(new Blob([data],{type}));link.download=file;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),4000);modal.close()
}
function csv(){
 let rows=[[tr('Residence'),'X','Y',tr('Source'),tr('Source')+' X',tr('Source')+' Y',tr('Coverage model'),tr('Effect Range'),tr('Distance'),tr('Effect')+' ID',tr('Details'),tr('Research'),tr('Active')+' · '+tr('Research')]]
 for(let [h,incoming] of a.incoming){
 let l=[display(B[h.id]),h.x,h.y]
 if(!incoming.length)rows.push([...l,tr('Uncovered'),'','','','','','','','',p.tech.map(tr).join(' | ')])
 for(let {s,dist,applied,layer} of incoming)for(let f of applied)rows.push([...l,display(s.d),s.o.x,s.o.y,tr(layer.road?(layer.estimate?'Road estimate':'Street range'):'Radius'),layer.r,fmt(dist),f.id,names(f),tr(f.tech)||'',p.tech.map(tr).join(' | ')])
 }
 for(const [i,row] of rows.entries())row.push(i?tr(p.operational?'Operational coverage':'Potential coverage'):tr('Coverage'),i?tr(p.roadCost==='weighted'?'Weighted road costs':'Uniform road costs'):tr('Cost'))
 download(p.name+' '+tr('Coverage')+'.csv',rows.map(row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n'),'text/csv')
}
$('#export').onclick=()=>{
 popup('Export',opt('json','file-json','Editable layout',joinLabels('JSON','Buildings','Roads','Marshland','Drainage','Research'))+opt('csv','grid-2x2',joinLabels('Residences','Coverage'),joinLabels('CSV','Each residence with its sources and effects'))+opt('db','book-open',joinLabels('Buildings','Research'),joinLabels('JSON','Latium','Albion','Aegyptus','Effects')))
 $('#json').onclick=()=>download(p.name+'.json',JSON.stringify(p,null,2));$('#csv').onclick=csv;$('#db').onclick=()=>download('Civitas-data.json',JSON.stringify({buildings:B,technologies:T},null,2))
}
$('#import').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return
 try{
 if(f.size>8000000)throw Error()
 let raw=JSON.parse(await f.text()),native=Array.isArray(raw.buildings),items=native?raw.buildings:raw.items,skip=0
 if(!Array.isArray(items)||items.length>35000)throw Error()
 let guess=items.map(o=>B[o.guid]?.regions?.[0]).find(Boolean)
 let region=native?(items.some(o=>[31120,9035,23997].includes(o.guid))?'Celtic':guess):raw.region
 if(!Object.hasOwn(regions,region))throw Error()
 let plan={scopeVersion:2,operational:raw.operational!==false,roadCost:raw.roadCost==='uniform'?'uniform':'weighted',coverage:Object.hasOwn(modes,raw.coverage)?raw.coverage:'radius',name:String(native?f.name.split('.')[0]:raw.name).slice(0,60),region,items:[],roads:{},tech:native?[]:[...new Set(raw.tech.filter(t=>Object.hasOwn(T,t)))]}
 let int=x=>Number.isInteger(x)&&Math.abs(x)<100000
 if(!native)for(let [k,v] of Object.entries(raw.roads)){
 if(!/^-?\d{1,5},-?\d{1,5}$/.test(k)||!['Paved Road','Dirt Road','Marble Road',...(region==='Celtic'?['Marsh Walkway']:[])].includes(v))throw Error()
 plan.roads[k]=v}
 if(!native&&raw.objective)plan.objective=objective(raw.objective,B)
 if(!native&&!plan.objective&&Number.isInteger(raw.shrineLimit)&&raw.shrineLimit>=0&&raw.shrineLimit<=4000)plan.shrineLimit=raw.shrineLimit
 readTerrain(native?{}:raw,plan)
 if(native)items=[...items].sort((a,b)=>Number(a.guid===31120)-Number(b.guid===31120))
 for(let obj of items){
 let id=native?obj.guid:obj.id,d=B[id],x=native?obj.grid_x:obj.x,y=native?obj.grid_y:obj.y,rot=native?(obj.rotation||0):0
 if(!int(id)||!d?.regions?.includes(region)||!int(x)||!int(y)||!int(rot)||rot%90||obj.nibble){if(native){skip++;continue}throw Error()}
 let rev=native?rot%180!==0:obj.w===d.h,o={id,x,y,w:rev?d.h:d.w,h:rev?d.w:d.h}
 if(plan.items.length>4000)throw Error()
 if(d.group==='Drainage'){
  if(!native)throw Error()
  const k=xy(x,y)
  if(id===31120&&!plan.items.some(b=>inside(b,x,y))&&!plan.gates.some(g=>inside(g,x,y))){plan.marsh[k]=plan.channels[k]=true}
  else if(id===9035&&fits(o,null,plan)&&plan.gates.length<500)plan.gates.push(o)
  else skip++
  continue
 }
 if(!fits(o,null,plan)){if(native){skip++;continue}throw Error()}
 if(d.group==='Roads')plan.roads[xy(x,y)]=d.name;else plan.items.push(o)
 }
 if(plan.items.length>4000||Object.keys(plan.roads).length>35000)throw Error()
 popup('Import layout','<p><span translate="no">'+esc(plan.name)+'</span> · '+regions[region]+'</p><p>'+stat('Buildings',plan.items.length)+' · '+stat('Roads',Object.keys(plan.roads).length)+' · '+stat('Skipped',skip)+'</p>'+(skip?'<p>Some pieces overlap or are unsupported.</p>':'')+(native?'<p>Mark marsh and enable research manually. Items are omitted.</p>':'')+'<button id="confirm" class="active full">Replace current layout</button>')
 $('#confirm').onclick=()=>loadPlan(plan)
 }catch{popup('Import failed','<p>Civitas JSON · Taludas .a117l (90°) &lt; 8 MB</p><p>'+tr('Buildings')+' ≤ 4,000 · '+tr('Roads')+' ≤ 35,000</p><p>'+joinLabels('Layout','Unchanged')+'</p>')}
}
const brand=$('.brand'),baseBrand=brand.innerHTML
let filesHere=new Map()
async function readArt(files){
 let images=new Map(),unique=new Map()
 for(const [key,file] of files){
  if(!unique.has(file)){
   const im=new Image()
   try{im.src=URL.createObjectURL(file);await im.decode();if(im.naturalWidth>4096||im.naturalHeight>4096)throw Error();unique.set(file,im)}
   catch{URL.revokeObjectURL(im.src);unique.set(file,null)}
  }
  if(unique.get(file))images.set(key,unique.get(file))
 }
 return images
}
function dispose(pictures){for(const im of new Set(pictures.values()))URL.revokeObjectURL(im.src)}
async function showArt(files){
 const next=await readArt(files)
 dispose(custom);custom.clear();whiteSymbols.clear()
 for(const [k,val] of next){
  custom.set(k,val)
  if(imageRecords[k]&&!B[k])whiteSymbols.set(k,whiteMask(val))
 }
 filesHere=new Map([...files].filter(([id])=>next.has(id)))
 brand.innerHTML=custom.has('logo')?'<img src="'+custom.get('logo').src+'" alt="Imported logo"><strong>Civitas</strong>':baseBrand
 library();updateBar(p,a);tools();inspect();paint()
}
let busy=false
let lastRead=''
function reportRead(message){
 lastRead=message
 for(const output of $$('#imgMsg,#welcomeStatus'))output.textContent=messageText(message)
}
async function importRda(files){
 if(busy||!files.length)return
 busy=true
 setImageControls()
 const skippedMsg=count=>count?' · '+stat('Skipped',count):''
 let entries=new Map(),summary=''
 try{
  reportRead('Looking for building icons…')
  const {findIcons,decoder,toBlob}=await import('./archive.mjs')
  const {found,total,skipped}=await findIcons(files,imageRecords,(n,m)=>reportRead(()=>stat('Checking',n.toLocaleString(locale))+' · '+stat('Game icons',m)))
  if(!found.size){reportRead(()=>joinLabels('No matching icons','maindata/ui.rda',total)+skippedMsg(skipped));return}
  const response=await fetch('blocks.wasm')
  if(!response.ok){reportRead('Refresh and retry.');return}
  const decode=await decoder(await response.arrayBuffer())
  let good=0,fail=0,first=''
  for(const record of found.values()){
   try{
    const blob=await toBlob(record,decode)
    for(let i of record.ids)entries.set(i,blob)
    good++
   }catch(e){fail++;first ||= e.message}
   reportRead(stat('Checking',good+' / '+found.size)+' · '+stat('Game icons',entries.size))
  }
  if(!entries.size){reportRead(()=>stat('Import failed',fail)+' · '+(locale==='en'?first:tr('Invalid file')));return}
  summary=()=>stat('Game icons',good)+(fail?' · '+stat('Unavailable',fail):'')+skippedMsg(skipped)+' · '
 }catch(e){
  reportRead(()=>joinLabels('Import failed',locale==='en'?e.message:'Invalid file','Resource File V2.2 · RDA'))
  if(!$('#imgMsg')&&!$('#welcomeStatus'))tell('Open Game icons to view the import result.')
  return
 }finally{busy=false;setImageControls()}
 return applyImages(entries,false,summary)
}

let cacheMessage='',cacheRetry=false
function cacheStatus(message,retry=false){
 cacheMessage=message;cacheRetry=retry
 if($('#localMsg')){
  $('#localMsg').textContent=messageText(message)
  $('#localRetry').hidden=!retry
 }
}
function localFailure(error){
 const reason=error?.name||''
 cacheStatus(()=>joinLabels('Local images','Unavailable',reason),true)
}
async function writeLocal(entries,clear=false){
 try{
  await cacheImages(entries,clear)
  cacheStatus(clear?'Browser copy removed.':'')
 }catch(e){localFailure(e)}
}
async function recover(){
 if(busy)return
 busy=true
 setImageControls()
 let cached
 try{
  cached=await localImages(imageRecords,(n,total)=>cacheStatus(stat('Local images',n+' / '+total)))
  cacheStatus('')
 }catch(e){localFailure(e)}
 try{
  if(cached){
   const {files,skipped}=cached
   if(files.size){
    const next=new Map([...files,...filesHere])
    await showArt(next)
    const lost=skipped.length+next.size-custom.size
    if(lost)cacheStatus(()=>stat('Skipped',lost),true)
   }else if(skipped.length)cacheStatus(()=>stat('Skipped',skipped.length),true)
   else if(!filesHere.size)cacheStatus('No icons found in this browser.')
  }
 }catch(e){cacheStatus(()=>joinLabels('Local images','Unavailable',e.name),true)}
 finally{busy=false}
 setImageControls()
}

function setImageControls(){
 const menu=document.querySelector('#imgMsg')
 if(!menu)return
 for(const btn of $$('#localRetry,#rda,#folder,#individual,#logo,#clearArt')){
  btn.disabled=busy||btn.id==='clearArt'&&!filesHere.size
 }
}
function imageMenu(message=lastRead){
 let count=[...custom.keys()].filter(id=>imageRecords[id]).length
 popup('Game icons and logo','<p>'+joinLabels(stat('Buildings',Object.keys(B).length),stat('Residences',14),stat('Custom icons',count))+'</p><div id="imagePreview"></div><div id="localMsg" class="note" role="status"></div><button class="soft" id="localRetry" hidden>Retry browser recovery</button><div class="archivebox"><button class="active full" id="rda">'+icon('file-plus-2')+'Choose ui.rda</button><p class="note"><b>maindata/ui.rda</b><br>Local images</p><div role="status" id="imgMsg"></div><input id="archives" type="file" accept=".rda" multiple hidden></div>'+opt('folder','upload','Choose icon folder','PNG · WebP · JPEG')+opt('individual','plus','Choose image files','Match by filename, building name or ID')+opt('logo','landmark','Choose header logo','PNG · WebP · JPEG ≤ 6 MB')+'<p class="note">Layouts exclude images. Unmatched buildings keep their default icons.</p><div class="spread"><button class="link" id="manifest">Icon name list</button><button class="soft" id="clearArt">Clear local images</button></div>')
 reportRead(message)
 cacheStatus(cacheMessage,cacheRetry)
 $('#localRetry').onclick=()=>recover()


 $('#rda').onclick=()=>{if(!busy)$('#archives').click()}
 $('#archives').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';importRda(files)}
 if(![...custom.keys()].some(k=>B[k]))$('#imagePreview').innerHTML=regionB().filter(d=>d.resident).map(img).join('')
 for(let im of [...new Set([...custom].filter(([k])=>B[k]||k==='logo').map(([,im])=>im))].slice(0,6))$('#imagePreview').append(im.cloneNode())
 $('#manifest').onclick=()=>download('Civitas-icon-list.json',JSON.stringify(Object.values(imageRecords).map(({name,id,iconPath})=>({name,id,iconPath})),null,2))
 setImageControls()
 $('#clearArt').onclick=()=>{if(busy)return;$('#clearArt').textContent='Clear this device only?';$('#clearArt').onclick=()=>applyImages(new Map(),true)}
 for(let action of ['folder','individual','logo'])$('#'+action).onclick=()=>{
  if(busy)return
  let picker=document.createElement('input')
  picker.type='file';picker.accept='.png,.webp,.jpeg,.jpg';picker.multiple=action!=='logo'
  if(action==='folder')picker.webkitdirectory=true
  picker.onchange=async()=>{
   if(!picker.files.length)return
   let first=picker.files[0],matches=action==='logo'?new Map([['logo',first]]):matchImages(picker.files,imageRecords)
   if(!matches.size||action==='logo'&&first.size>6*1024*1024){imageMenu(()=>joinLabels('No matching icons','PNG · WebP · JPEG ≤ 6 MB'));return}
   await applyImages(matches,false)
  }
  picker.click()
 }
}
async function applyImages(entries,clear,summary=''){
 if(busy)return
 busy=true
 setImageControls()
 reportRead('Checking images…')
 try{
  const temp=await readArt(entries)
  const valid=new Map([...entries].filter(([k])=>temp.has(k)))
  dispose(temp)
  if(!clear&&!valid.size){reportRead('No readable matching images.');return}
  const next=clear?new Map():new Map([...filesHere,...valid])
  if(clear){
   await cacheImages(new Map(),true)

   cacheStatus('Browser copy removed.')
  }
  const msg=()=>messageText(summary)+(clear?tr('Browser copy removed.'):valid.has('logo')?tr('Header updated.'):stat('Custom icons',valid.size))
  if(!clear)cacheStatus('')
  await showArt(next)
  lastRead=msg
  if(modal.open&&$('#imgMsg'))imageMenu(msg)
  else tell(msg)
  if(!clear)await writeLocal(valid)
  if(!clear&&cacheRetry)tell('Icons are available in this tab only.')
  return true
 }catch(e){
  if(clear)localFailure(e)
  reportRead(()=>joinLabels(clear?'Could not remove browser copy':'Could not display images',e.name))
 }finally{busy=false;setImageControls()}
}
$('#images').onclick=()=>imageMenu()
recover().then(()=>offerGameIcons({images:custom,icon,tr,tell,guide:guideURL(),read:file=>importRda([file])}))

refresh(true);ready=true;new ResizeObserver(resize).observe(board);resize()
