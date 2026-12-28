import {districtTotals} from './district-totals.mjs'
import {editStages,stageName,stageReport} from './stage-editor.mjs'
import {tiers} from './search/tiers.mjs'
import {district} from './infrastructure.mjs'
import {maxSide} from './search/objective.mjs'
import {createCatalog} from './optimizer-catalog.mjs'
import {optionalBonuses} from './search/selection.mjs'
import {guards,metrics,objective,score} from './optimizer.mjs'
import {tradeoffs,breakdown} from './frontier/view.mjs'
import {levels} from './search/city-data.mjs'
import {cultures,defaultCulture,cityStatus,impacts} from './search/city.mjs'
import {solve} from './solve.mjs'
import {profiles} from './profiles.mjs'
import {display,level,tr} from './language.mjs'

const label=k=>tr(({Money:'Income',Labor:'Workforce',FireSafety:'Fire Safety',Belief:'Faith'})[k]||k)
const fmt=n=>Number(n.toFixed(4))
const effectsLine=status=>Object.entries(status.effects).filter(([,n])=>n)
 .map(([k,n])=>label(k)+' '+(n>0?'+':'')+fmt(n)).join(' · ')||tr('None')
const number=(id,title,n,min=8,max=maxSide)=>'<label>'+tr(title)+'<input type="number" name="'+id+'" value="'+n+'" required min="'+min+'" max="'+max+'" step="1"></label>'
const select=(id,title)=>'<label>'+tr(title)+'<select aria-label="'+tr(title)+'" name="'+id+'"></select></label>'
const options=(el,list,id)=>el.replaceChildren(...list.map(([key,name])=>new Option(name,key,false,String(key)===String(id))))
const balanceLine=s=>guards.map(k=>label(k)+' '+fmt(s.totals[k])).join(' · ')
const pct=s=>fmt(100-s.missedPercent)+'%'
function summary(s,q){
 if(optionalBonuses(q))return '<div class="goalScore"><strong>'+s.people+'</strong><b>'+tr('Optional bonuses')+'</b></div><div>'+tr('Population')+'</div>'
 return '<div class="goalScore"><strong>'+s.covered+' / '+s.people+'</strong><b>'+pct(s)+'</b></div><div class="goalTrack"><i style="width:'+pct(s)+'"></i></div><div class="spread"><span>'+tr('Population')+'</span><span>'+tr('Uncovered')+' · '+s.missed+'</span></div>'
}
export function objectiveCard(plan,B,analysis){
 if(!plan.objective)return ''
 const q=plan.objective,s=score(plan,B,q,analysis)
 return '<button class="goalCard" data-do="objectives"><span class="spread"><b>'+tr('Optimize')+' · '+q.width+' × '+q.height+'</b><span class="'+(s.passes?'':'goalWarn')+'">'+(s.passes?'✓':tr('Check layout'))+'</span></span>'+summary(s,q)+
  (q.cityLevel?'<small>'+tr('City level')+' '+q.cityLevel+' · '+tr(q.romanisation)+' · '+q.cityImpact+'%</small>':'')+
  '<small>'+q.priorities.map(k=>label(k)+' '+fmt(s.totals[k])).join(' · ')+'</small>'+
  '<small>'+tr('District totals')+' · '+balanceLine(s)+'</small>'+
  (s.failedGuards.length?'<span class="goalWarn">'+tr('Check layout')+' · '+s.failedGuards.map(label).join(', ')+'</span>':'')+'</button>'
}

export function openObjectives({plan,B,T,regions,source,loadPlan,esc,selectedHome}){
 const dialog=document.querySelector('#optimizer')
 const el=s=>dialog.querySelector(s)
 const saved=plan.objective
 const count=new Intl.NumberFormat(document.documentElement.lang)
 const getHomes=region=>Object.values(B).filter(b=>b.resident&&b.regions.includes(region))
 const q=objective(saved??{excludeNegative:true,allowOptional:true,requireBoosts:false,region:plan.region,home:selectedHome||plan.items.find(o=>B[o.id].resident)?.id||getHomes(plan.region)[0].id},B)
 const order=[...q.priorities,...metrics.filter(k=>!q.priorities.includes(k))]
 const active=new Set(q.priorities)
 let worker=null,result=null,controller=null
 const seconds=n=>new Intl.NumberFormat(document.documentElement.lang,{style:'unit',unit:'second',unitDisplay:'short',maximumFractionDigits:1}).format(n)
 const storageKey='civitas.search.seconds'
 let budget=5
 try{const saved=localStorage.getItem(storageKey);if(saved!==null)budget=Number(saved)}catch{}
 dialog.innerHTML='<div class="mhead"><h2>'+tr('Optimize')+'</h2><button type="button" id="endGoals" aria-label="'+tr('Close')+'">×</button></div>'+
 '<form id="goals"><div class="goalBody"><div class="goalConfig">'+
 '<div class="goalPair">'+select('region','Province')+select('home','Highest residence class')+'</div>'+
 '<label class="goalFirst"><input type="checkbox" name="lowerTiers" '+(!q.exactTier?'checked':'')+'>'+tr('Allow lower-tier homes')+'</label>'+
 '<div class="goalTriple">'+number('width','Width',q.width)+number('height','Height',q.height)+number('tolerance','Uncovered %',q.tolerance,0,100)+'</div>'+
 '<div class="goalPair">'+select('road','Road type')+select('coverage','Coverage model')+'</div>'+
 '<div class="stageEditor"></div>'+
 '<div class="goalPair">'+select('cityLevel','City level')+select('cityImpact','City status impact')+'</div>'+
 '<div id="cityDetail" hidden>'+select('romanisation','Romanisation')+'<p id="cityEffects"></p></div>'+
 '<div id="landPicker" hidden>'+select('terrain','Terrain')+'<p id="landHelp"></p></div>'+
 '<details class="ruleSettings"><summary>'+tr('Building requirements')+'</summary><p>'+tr('Checks warehouse access, water supply and every upgrade step. Goods are assumed supplied.')+'</p>'+
 '<label>'+tr('Shrine permits')+'<input type="number" name="shrineLimit" min="0" max="4000" placeholder="'+tr('Unknown')+'" value="'+(q.shrineLimit??plan.shrineLimit??'')+'"></label>'+
 '<label class="goalFirst"><input type="checkbox" name="edgeWater" '+(q.edgeWater!==false?'checked':'')+'>'+tr('Allow water from the lot edge')+'</label>'+
 '<label class="goalFirst"><input type="checkbox" name="assumeSites" '+(q.assumeSites?'checked':'')+'>'+tr('Assume special sites and fields are available')+'</label></details>'+
 '<div class="budgetLine"><label for="goalBudget">'+tr('Search budget')+'</label><select id="goalBudget" name="budget"></select></div>'+
 '<label class="goalFirst lockRoster"><input type="checkbox" name="lockRoster">'+tr('Keep baseline roads and source buildings. Only move buildings and repack homes.')+'</label>'+
 '<label class="goalFirst lockRoster"><input type="checkbox" name="compactRoads" checked>'+tr('Remove spare roads and fill gaps')+'</label>'+
 (saved?'<div class="rebuildActions"><button type="button" id="improveCurrent">'+tr('Improve current layout')+'</button><p>'+tr('Uses the saved objective and selected budget. Roads, homes and facilities may move.')+'</p></div>':'')+
 (saved?'<button type="button" id="compactCurrent" class="link">'+tr('Reclaim roads in current layout')+'</button>':'')+
 '<div id="goalRanks"><h3>'+tr('Priorities')+'</h3><label class="goalFirst"><input type="checkbox" name="populationFirst" '+(q.populationFirst?'checked':'')+'>'+tr('Population first')+'</label><p>'+tr('Rank selected attributes in order. Turn off population first to prioritize attributes.')+'</p><div id="priorities"></div></div>'+
 '<h3>'+tr('Allow zero or negative')+'</h3><p>'+tr('Each unchecked attribute must be positive across the whole lot. Individual homes can be negative.')+'</p><div class="guardRow">'+
 guards.map(k=>'<label><input type="checkbox" name="guard" value="'+k+'" '+(q.allowNegative.includes(k)?'checked':'')+'>'+label(k)+'</label>').join('')+'</div>'+
 '<details><summary>'+tr('Settings')+'</summary><div id="estimate"></div></details></div>'+
 '<div class="goalBuildings"></div>'+
 '<section id="proposal" hidden></section></div>'+
 '<div class="goalFooter"><span id="goalMessage" role="status"></span><button type="button" id="stopGoals" hidden>'+tr('Keep best so far')+'</button><button type="button" id="editGoals" hidden>'+tr('Settings')+'</button><button type="submit" class="active" id="runGoals">'+tr('Generate layout')+'</button><button type="button" class="active" id="useGoals" hidden>'+tr('Apply layout')+'</button></div></form>'
 const form=el('form'),fields=form.elements,msg=el('#goalMessage'),run=el('#runGoals')
 const region=fields.namedItem('region'),home=fields.namedItem('home'),lower=fields.namedItem('lowerTiers')
 const stopButton=el('#stopGoals')
 const presets=[0,1,5,10,30,60,120,300]
 options(fields.namedItem('budget'),presets.map(n=>[n,n?seconds(n):tr('Quick baseline')]),presets.includes(budget)?budget:5)
 const budgetControl=fields.namedItem('budget'),lock=fields.namedItem('lockRoster')
 const terrain=fields.namedItem('terrain')
 const sequence=editStages(el('.stageEditor'),configure)
 const engine=()=>{
  const {stages,rounds}=sequence()
  return rounds>1||stages.length>1?'pipeline':stages[0]
 }
 const compact=fields.namedItem('compactRoads')
 lock.onchange=()=>{compact.disabled=lock.checked&&!lock.disabled}
 const initialLand=saved&&plan.region==='Celtic'?Object.keys(plan.marsh||{}).length:0
 const terrainNames={dry:'Solid land',marsh:'Marshland',border:'Dry land and marsh'}
 options(terrain,Object.entries(terrainNames).map(([key,value])=>[key,tr(value)]),
  initialLand===q.width*q.height?'marsh':initialLand===Math.floor(q.width/2)*q.height?'border':'dry')
 const useLand=()=>region.value==='Celtic'&&['frontier','alns','pipeline'].includes(engine())
 const wet=()=>useLand()&&terrain.value!=='dry'
 const assumptions=()=>tr(wet()?'Assumes full goods supply, shoreline gates and no advisors. Labor is gross workforce.':'Assumes full goods supply, solid land and no advisors. Labor is gross workforce.')
 function updateLand(){
  el('#landPicker').hidden=!useLand()
  el('#landHelp').textContent=wet()?tr('Adds Marsh Drainage and reserves space for gates and channels.'):''
 }
 const originalLabel=tr('Original · Independent'),researchLabel=tr('Research · Flexible roads')
 const alnsLabel=stageName('alns')
 function configure(){
  const selected=engine(),frontier=selected==='frontier',original=selected==='refine'
  updateLand()
  if(home.value)catalog.refresh()
  el('#goalRanks').hidden=frontier
  const note=selected==='pipeline'?tr('Each stage starts from the best layout so far. The time budget covers all rounds.'):
   selected==='alns'?tr('Rebuilds small gaps, long strips and road networks. Keeps the best valid layout found.'):
   frontier?tr('Population')+' / '+tr('Income'):original?tr('The original search runs independently using street grids.'):
   tr('Simulated annealing places buildings, then removes unused road tiles.')
  el('#stageHelp').textContent=tr('Drag to reorder.')+' '+note
  lock.closest('label').hidden=!original
  lock.disabled=!original||budgetControl.value==='0'
  lock.onchange()
  if(saved)el('#improveCurrent').disabled=lock.checked&&!lock.disabled
  budgetControl.options[0].textContent=original||selected==='pipeline'?tr('Quick baseline'):tr('64 attempts')
 }
 budgetControl.onchange=configure
 lock.addEventListener('change',()=>{if(saved)el('#improveCurrent').disabled=lock.checked&&!lock.disabled})
 configure()
 options(region,Object.entries(regions),q.region)
 options(fields.namedItem('coverage'),[['radius',tr('Game effect scopes')],['road',tr('Road distance')],['connected',tr('Connected radius')]],plan.coverage)
 function priorities(){
  let rank=0
  el('#priorities').innerHTML=order.map((k,i)=>'<div class="priority"><label><input type="checkbox" data-metric="'+k+'" '+(active.has(k)?'checked':'')+'><b>'+(active.has(k)?++rank:'·')+'</b>'+label(k)+'</label>'+
   [-1,1].map(step=>'<button type="button" data-step="'+step+'" data-at="'+i+'" aria-label="'+label(k)+' '+(step<0?'↑':'↓')+'" '+(!order[i+step]?'disabled':'')+'>'+(step<0?'↑':'↓')+'</button>').join('')+'</div>').join('')
 }
 const catalog=createCatalog(el('.goalBuildings'),{plan,B,T,q,source,esc,label,wet,fields,changed:estimate})
 const {tech}=catalog
 function estimate(){
  lower.closest('label').hidden=B[home.value].resident.tier===1
  const rows=tiers({home:+home.value,exactTier:!lower.checked}).map(id=>{
   const profile=profiles[id]
   return '<b>'+esc(level(B[id]))+'</b> · '+tr('Population')+' +'+profile.goods.Population+' · '+tr('Workforce')+' × '+profile.labor
  })
  el('#estimate').innerHTML='<p>'+assumptions()+'</p><p>'+rows.join('<br>')+'<br>'+tr('Research')+' · '+(tech().map(tr).join(', ')||'0')+'<br>'+tr(plan.roadCost==='uniform'?'Uniform road costs':'Weighted road costs')+'</p>'
 }
 const city=fields.namedItem('cityLevel'),impact=fields.namedItem('cityImpact'),culture=fields.namedItem('romanisation')
 options(impact,impacts.map((v,i)=>[v,tr(['Easy','Normal','Advanced','Hard'][i])+' · '+v+'%']),q.cityImpact)
 function updateCity(){
  const level=Number(city.value)
  el('#cityDetail').hidden=!level
  impact.disabled=!level
  culture.closest('label').hidden=region.value==='Roman'
  const status=cityStatus({region:region.value,cityLevel:level,romanisation:culture.value,cityImpact:+impact.value})
  el('#cityEffects').textContent=tr('Effect per Residence')+' · '+effectsLine(status)
 }
 city.onchange=impact.onchange=culture.onchange=updateCity
 function resetRegion(initial){
  const r=region.value
  if(!initial)terrain.value='dry'
  updateLand()
  options(city,[[0,'0 · '+tr('None')],...levels[r].map(([n],i)=>[i+1,(i+1)+' · '+count.format(n)+'+'])],initial?q.cityLevel:0)
  options(culture,(r==='Roman'?['Roman']:cultures).map(c=>[c,tr(c)]),initial?q.romanisation:defaultCulture(r))
  updateCity()
  options(home,getHomes(region.value).map(d=>[d.id,level(d)]),initial?q.home:null)
  options(fields.namedItem('road'),['Dirt Road','Paved Road','Marble Road'].map(k=>[k,tr(k)]),saved&&initial?Object.values(plan.roads)[0]:'Paved Road')
  catalog.refresh()
 }
 resetRegion(true);priorities()
 region.onchange=()=>resetRegion(false)
 lower.onchange=home.onchange=fields.namedItem('coverage').onchange=catalog.refresh
 fields.namedItem('assumeSites').onchange=catalog.refresh
 fields.namedItem('shrineLimit').onchange=catalog.refresh
 terrain.onchange=()=>{updateLand();catalog.refresh()}
 el('#priorities').onchange=e=>{const k=e.target.dataset.metric;e.target.checked?active.add(k):active.delete(k);priorities()}
 el('#priorities').onclick=e=>{
  const {at,step}=e.target.dataset
  if(!step)return
  const i=+at,j=i+Number(step)
  ;[order[i],order[j]]=[order[j],order[i]]
  priorities()
 }
 function stage(preview){
  form.classList.toggle('previewing',preview)
  el('#proposal').hidden=!preview
  el('#useGoals').hidden=el('#editGoals').hidden=!preview
  run.hidden=preview
  el('#useGoals').disabled=false
  if(!preview)el('#proposal').replaceChildren()
  el('#proposal').classList.remove('noSelection')
  el('.goalBody').scrollTop=0
  msg.textContent=preview?tr('Replaces this browser’s current layout. Export a copy first to keep it.'):''
 }
 function preview(){
  const {search}=result
  const panel=el('#proposal')
  stage(true)
  const compare=search.baselineCovered===null?'':'<div class="spread"><span>'+tr('Baseline coverage')+'</span><b>'+search.baselineCovered+'</b></div>'
  const change=search.baselineSources===null?'':'<div class="spread"><span>'+tr('Sources before / after')+'</span><b>'+search.baselineSources+' / '+search.bestSources+'</b></div>'
  const research=search.strategy==='research'
  const alns=search.strategy==='alns',current=search.strategy==='reclaim'||search.fromCurrent
  const pipeline=search.strategy==='pipeline'
  const identity='<b>'+(pipeline?tr('Optimizer order'):alns?alnsLabel:current?tr('Reclaim roads in current layout'):result.points?tr('Pareto frontier'):research?researchLabel:originalLabel)+'</b>'
  const trim=research&&!result.space?'<div class="spread"><span>'+tr('Road tiles before / after')+'</span><b>'+search.potentialRoads+' / '+search.retainedRoads+'</b></div>':''
  const water=!current&&wet()?'<div class="spread"><span>'+tr(terrainNames[terrain.value])+'</span><b>'+tr('Sluice gate')+' × '+result.layout.gates.length+' · '+tr('Channel')+' × '+Object.keys(result.layout.channels).length+'</b></div>':''
  const names={integer:'Integer programming',strip:'Strip packing',network:'Roads and buildings',facilities:'Facility changes'}
  const repairs=alns?'<div class="alnsReport"><b>'+tr('Before / after')+'</b>'+
   [['Population','people'],['Income','income'],['Workforce','labor']].map(([label,k])=>'<div class="spread"><span>'+tr(label)+'</span><b>'+search.before[k]+' / '+search.after[k]+'</b></div>').join('')+
   '<div class="spread"><b>ALNS</b><small>'+tr('Improvements')+' / '+tr('Attempts')+'</small></div>'+
   search.operators.map(o=>'<div class="spread"><span>'+tr(names[o.name])+'</span><b>'+o.improvements+' / '+o.attempts+'</b></div>').join('')+'</div>':''
  const report='<div class="searchReport">'+identity+water+trim+compare+change+repairs+(pipeline?stageReport(search,n=>count.format(n)):'')+'<div class="spread"><span>'+tr('Attempts')+'</span><b>'+search.attempts+' · '+seconds(search.elapsedMs/1000)+'</b></div></div>'
  panel.innerHTML='<div class="lotPreview"><div id="tradeoffs" hidden></div><div class="chosenPlot"><canvas></canvas><p id="lotName"></p>'+
   '<p>'+(optionalBonuses(result.layout.objective)?tr('Optional bonuses'):tr('Covered')+' ● <span class="goalWarn">● '+tr('Uncovered')+'</span>')+'</p></div>'+report+'</div><div class="goalResults"></div>'
  function choose(point){
   const {layout,stats:s,coveredKeys}=point
   const q=layout.objective
   const counts=new Map()
   for(const o of layout.items)if(!B[o.id].resident)counts.set(o.id,(counts.get(o.id)||0)+1)
   const mix=tiers(q).filter(id=>s.classes[id])
   el('#lotName').textContent=regions[layout.region]+' · '+q.width+' × '+q.height+' · '+tr('Residence')+' × '+s.homes
   const byClass=mix.map(id=>{
    const row=s.classes[id]
    return '<div class="spread"><span>'+esc(level(B[id]))+' × '+row.homes+'</span><b>'+count.format(row.people)+'</b></div>'
   }).join('')
   const space=point.space??(pipeline&&layout===result.layout?result.space:null)
   const roadReport=space?'<div class="roadReport"><div class="spread"><span>'+tr('Road tiles before / after')+'</span><b>'+(research?search.potentialRoads:space.before)+' / '+space.after+'</b></div><div class="spread"><span>'+tr('Residence')+'</span><b>'+(space.added>0?'+':'')+space.added+'</b></div></div>':''
   const analysis=district(layout,B),checks=analysis.state.rules
   const workforce=districtTotals(layout,B,analysis)
   const balance='<div class="roadReport">'+
    [['Workforce','Labor'],['Workers needed','Jobs'],['Balance','Balance']].map(([name,key])=>
     '<div class="spread"><span>'+tr(name)+'</span><b>'+count.format(workforce.totals[key])+'</b></div>').join('')+
    [...workforce.byClass].filter(([,r])=>r.Balance<0).map(([id,r])=>'<div class="spread goalWarn"><span>'+
     esc(level(B[id]))+'</span><b>'+count.format(r.Balance)+'</b></div>').join('')+'</div>'
   const valid=checks?'<div class="roadReport"><div class="spread"><b>'+tr('Building requirements')+'</b><b>✓</b></div>'+
    [[tr('Warehouse access'),checks.haul.size],[tr('Residence upgrade'),checks.stages.size],[tr('Aqueduct'),checks.water.paths.length],[tr('Shrine permits'),checks.shrines+' / '+(q.shrineLimit??tr('Unknown'))]].map(([title,value])=>'<div class="spread"><span>'+title+'</span><b>'+value+'</b></div>').join('')+
    (checks.reviews.size?'<p>'+tr('Verify on island')+' · '+checks.reviews.size+'</p>':'')+'</div>':''
   let removed=''
   if(search.fromCurrent){
    const old=new Map()
    for(const o of plan.items)if(!B[o.id].resident)old.set(o.id,(old.get(o.id)||0)+1)
    const changes=[...old].filter(([id,n])=>n>(counts.get(id)||0))
    const gained=[...counts].filter(([id,n])=>n>(old.get(id)||0))
    if(gained.length)removed='<h3>'+tr('Added buildings')+'</h3>'+gained.map(([id,n])=>'<div class="spread"><span>'+esc(display(B[id]))+'</span><b>+'+(n-(old.get(id)||0))+'</b></div>').join('')
    if(changes.length)removed+='<h3>'+tr('Removed buildings')+'</h3>'+changes.map(([id,n])=>'<div class="spread"><span>'+esc(display(B[id]))+'</span><b>−'+(n-(counts.get(id)||0))+'</b></div>').join('')
   }
   el('.goalResults').innerHTML=roadReport+valid+removed+(point.parts?breakdown(point):'')+
    '<h3>'+tr('Population')+'</h3>'+summary(s,q)+byClass+balance+
    (point.parts?'':'<h3>'+tr('Priorities')+'</h3>'+q.priorities.map(k=>'<div class="spread"><span>'+label(k)+'</span><b>'+fmt(s.totals[k])+'</b></div>').join(''))+
    (s.city?'<h3>'+tr('City level')+' '+q.cityLevel+' · '+tr(q.romanisation)+' · '+q.cityImpact+'%</h3><p>'+tr('Effect per Residence')+' · '+effectsLine(s.city)+'</p>':'')+
    '<h3>'+tr('District totals')+'</h3>'+guards.map(k=>'<div class="spread"><span>'+label(k)+'</span><b class="'+(s.failedGuards.includes(k)?'goalWarn':'')+'">'+fmt(s.totals[k])+'</b></div>').join('')+
    '<h3>'+tr('Buildings')+'</h3>'+[...counts].map(([id,n])=>'<div class="spread"><span>'+(q.required.includes(id)?'✓ ':'')+esc(display(B[id]))+'</span><b>× '+n+'</b></div>').join('')+
    '<h3>'+tr('Technology')+'</h3><p>'+(layout.tech.map(tr).map(esc).join(', ')||tr('None'))+'</p>'+(current?'':'<p>'+assumptions()+'</p>')
   drawLot(el('canvas'),layout,B,new Set(coveredKeys),checks)
  }
  if(result.alternatives){
   el('#tradeoffs').hidden=false
   tradeoffs(el('#tradeoffs'),result,el('#useGoals'),choose)
  }else choose(result)
 }
 el('#editGoals').onclick=()=>stage(false)
 el('#endGoals').onclick=()=>dialog.close()
 el('#useGoals').onclick=()=>{const chosen=result?.alternatives?result.alternatives[result.selectedIndex]:result
  if(chosen?.stats?.passes){dialog.close();loadPlan(chosen.layout)}}
 dialog.onclose=()=>{controller?.abort();controller=null;worker?.terminate();worker=null}
 if(saved){
  el('#compactCurrent').onclick=()=>start('reclaim')
  el('#improveCurrent').onclick=()=>start(engine()==='alns'?'alns':'pipeline')
 }
 form.onsubmit=e=>{e.preventDefault();start(false)}
 function start(current){
  if(controller||form.classList.contains('previewing'))return
  if(!current&&engine()!=='frontier'&&!active.size){msg.textContent=tr('Choose a priority');return}
  if(!current&&!catalog.valid()){msg.textContent=tr('Required building unavailable');return}
  const data=new FormData(form)
  const checks={buildRules:true,exactTier:!lower.checked,edgeWater:data.has('edgeWater'),assumeSites:data.has('assumeSites'),shrineLimit:data.get('shrineLimit')===''?null:Number(data.get('shrineLimit'))}
  const settings={...checks,safetyScope:'district',cityLevel:+city.value,cityImpact:+impact.value,romanisation:culture.value,populationFirst:data.has("populationFirst"),region:region.value,home:+home.value,width:+data.get('width'),height:+data.get('height'),tolerance:+fields.namedItem('tolerance').value,
   ...catalog.settings(),allowNegative:data.getAll('guard'),priorities:engine()==='frontier'?['Money','Labor']:order.filter(k=>active.has(k))}
  budget=Number(data.get('budget'))
  try{localStorage.setItem(storageKey,String(budget));localStorage.setItem('civitas.search.method',engine())}catch{}
  const cap=current&&current!=='reclaim'&&region.value===plan.region?{home:+home.value}:{}
  const opts=current?{current:{...plan,objective:{...plan.objective,...checks,...cap}},strategy:current,budgetSeconds:budget,compactRoads:compact.checked}:{compactRoads:data.has('compactRoads'),budgetSeconds:budget,strategy:data.has('lockRoster')?'moveOnly':engine(),coverage:data.get('coverage'),roadCost:plan.roadCost||'weighted',tech:tech(),road:data.get('road'),name:regions[region.value]+' · '+(lower.checked?'≤ ':'')+level(B[home.value])}
  if(opts.strategy==='pipeline')Object.assign(opts,sequence())
  if(!current&&['frontier','alns','pipeline'].includes(engine()))opts.terrain=useLand()?terrain.value:'dry'
  const task=controller=new AbortController()
  const panel=el('.goalBody')
  panel.inert=true
  run.hidden=true
  stopButton.disabled=true
  stopButton.hidden=current==='reclaim'
  stopButton.onclick=()=>{
   stopButton.disabled=true
   task.abort()
   if(worker)worker.postMessage({stop:true})
  }
  function update(status){
   if(task!==controller)return
   stopButton.disabled=task.signal.aborted||status.bestCovered===null
   const best=status.bestCovered===null?'—':status.bestCovered
   const time=seconds(status.elapsedMs/1000)+(budget?' / '+seconds(budget):'')
   const progress=opts.strategy==='frontier'?tr('Layouts')+' <b>'+(status.frontierCount||0)+'</b>':tr('Best covered population')+' <b>'+best+'</b>'
   const prefix=status.stage?status.index+' / '+status.total+' · '+stageName(status.stage,true)+' · ':''
   msg.innerHTML='<span class="searchLine">'+prefix+time+' · '+tr('Attempts')+' '+status.attempts+' · '+progress+'</span>'+
     '<progress max="100" value="'+status.progress+'"></progress>'
  }
  if(current)msg.textContent=tr(current!=='reclaim'?'Improve current layout':'Reclaim roads in current layout')+'…'
  else update({progress:0,attempts:0,bestCovered:null,elapsedMs:0})
  function stop(){
   worker?.terminate();worker=null;controller=null
   run.hidden=false;panel.inert=false;stopButton.hidden=true
  }
  function fail(error){
   if(task!==controller)return
   stop();msg.textContent=tr(error||'Generation failed')
  }
  function finish(candidate){
   if(task!==controller)return
   if(candidate?.bound){
    const {attributes,needed,available}=candidate.bound
    stop()
    msg.textContent=tr('Safety limit unreachable')+' · '+attributes.map(label).join(' + ')+' · '+available+' < '+needed
    return
   }
   if(!candidate?.stats?.passes){fail(candidate?.reason);return}
   result=candidate;stop();preview()
  }
  // A cooperative fallback keeps the controls responsive without module workers.
  async function fallback(){
   if(task!==controller||!dialog.open)return
   worker?.terminate();worker=null
   try{finish(await solve(B,settings,opts,update,task.signal))}catch{fail()}
  }
  try{
   worker=new Worker(new URL('./optimizer-worker.mjs',import.meta.url),{type:'module'})
   worker.onerror=e=>{e.preventDefault();fallback()}
   worker.onmessage=({data})=>{
    if(data.status){update(data.status);return}
    if(data.error){fail(data.error);return}
    finish(data.result)
   }
   worker.postMessage({catalog:B,settings,options:opts})
  }catch{fallback()}
 }
 dialog.showModal()
}
function drawLot(canvas,layout,B,covered,checks){
 const {width,height}=layout.objective,scale=12
 canvas.width=width*scale;canvas.height=height*scale
 const ctx=canvas.getContext('2d')
 ctx.scale(scale,scale)
 ctx.fillStyle='#e3e6d2';ctx.fillRect(0,0,width,height)
 ctx.fillStyle='#cadbbe'
 for(const key of Object.keys(layout.marsh||{}))ctx.fillRect(...key.split(',').map(Number),1,1)
 ctx.fillStyle='#b9ac92'
 for(const key of Object.keys(layout.roads))ctx.fillRect(...key.split(',').map(Number),1,1)
 ctx.fillStyle='#4787a6'
 for(const key of Object.keys(layout.channels||{})){
  const [x,y]=key.split(',').map(Number)
  ctx.fillRect(x,y+.12,1,.76)
 }
 ctx.fillStyle='#146e9b'
 for(const key of checks?.water.tiles||[])ctx.fillRect(...key.split(',').map(Number),1,1)
 ctx.fillStyle='#225576'
 for(const g of layout.gates||[])ctx.fillRect(g.x,g.y,g.w,g.h)
 for(const o of layout.items){
  ctx.fillStyle=B[o.id].resident?(covered.has(o.x+','+o.y)?'#388465':'#b45635'):'#c79238'
  ctx.fillRect(o.x+.1,o.y+.1,o.w-.2,o.h-.2)
  if(B[o.id].resident&&o.id!==layout.objective.home){
   ctx.fillStyle='#fff';ctx.font='bold 1.65px Arial';ctx.textAlign='center'
   ctx.fillText(String(B[o.id].resident.tier),o.x+1.5,o.y+2.05)
  }else if(!B[o.id].resident){
   ctx.fillStyle='#3a311b';ctx.font='bold 1.3px Arial';ctx.textAlign='center'
   ctx.fillText(display(B[o.id]).slice(0,2),o.x+o.w/2,o.y+o.h/2+.45,o.w-.3)
  }
 }
}
