import {display,level,tr} from '../language.mjs'
import {depots} from './catalog.mjs'
export function ruleSummary(plan,B,state,selected,esc){
 const rules=state.rules
 if(!rules||!plan.items.length)return ''
 const {issues,haul,water,stages,next,reviews}=rules
 const count=plan.items.filter(o=>depots.has(o.id)).length
 const row=(text,value)=>'<div class="spread"><span>'+tr(text)+'</span><b>'+value+'</b></div>'
 const stage=t=>'<div class="ruleStage"><b>'+esc(level(B[t.home]))+' '+(t.met?'✓':'×')+'</b>'+
  row('Public services',t.points+' / '+t.minPublic)+(t.minWonders?row('Wonders',t.wonders+' / '+t.minWonders):'')+'</div>'
 const ref=([o,reason])=>'<button class="ruleIssue" data-locate="'+plan.items.indexOf(o)+'">'+
  '<span>'+esc(display(B[o.id]))+' · '+o.x+', '+o.y+'</span><b>'+tr(reason)+'</b></button>'
 let focus=''
 if(selected){
  if(issues.has(selected))focus+='<p class="ruleWarn">'+tr(issues.get(selected))+'</p>'
  if(reviews.has(selected))focus+='<p>'+tr('Verify on island')+' · '+tr(reviews.get(selected))+'</p>'
  if(stages.has(selected)){
   const prev=stages.get(selected)
   if(prev.length)focus+=row('Residence upgrade',prev.every(t=>t.met)?'✓':'×')+prev.map(stage).join('')
   focus+='<small>'+tr('Current standard')+'</small>'+stage(next.get(selected))
  }
  if(haul.has(selected)){
   const {limit,distance}=haul.get(selected)
   focus+=row('Warehouse',(distance===null?'—':Number(distance.toFixed(2)))+' / '+limit)
  }
 }
 const list=[...issues].sort(([,x],[,y])=>Number(x==='Residence upgrade')-Number(y==='Residence upgrade'))
 const review=[...reviews]
 const lines=water.networks.map(n=>row(n.o.boundary?'Lot edge':display(B[n.o.id]),n.capacity===null?n.tiles.size:n.used+' / '+n.capacity)).join('')
 return '<section class="ruleCard"><details data-key="rules" '+(focus?'open':'')+'><summary>'+
  tr('Building requirements')+' <b class="'+(issues.size?'ruleWarn':'')+'">'+(issues.size?'× '+issues.size:'✓')+'</b></summary>'+
  focus+row('Warehouse',count)+row('Warehouse access',(haul.size-rules.missing)+' / '+haul.size)+
  row('Residence upgrade',(stages.size-rules.failedUpgrades)+' / '+stages.size)+
  row('Shrine permits',rules.shrines+' / '+(plan.objective?.shrineLimit??plan.shrineLimit??tr('Unknown')))+
  '<label class="rulePermits">'+tr('Shrine permits')+'<input id="permitInput" type="number" min="0" max="4000" placeholder="'+tr('Unknown')+'" value="'+(plan.objective?.shrineLimit??plan.shrineLimit??'')+'"></label>'+
  (lines?'<small>'+tr('Water capacity')+'</small>'+lines:'')+
  (plan.objective?.edgeWater!==false&&plan.objective?'<p>'+tr('Allow water from the lot edge')+' ✓</p>':'')+
  (list.length?'<div class="ruleList">'+list.slice(0,80).map(ref).join('')+'</div>':'')+
  (review.length?'<small>'+tr('Verify on island')+'</small><div class="ruleList">'+review.slice(0,40).map(ref).join('')+'</div>':'')+
  '<p>'+tr('Check elevation and available water on the island. Blue lines show planned channels.')+'</p></details></section>'
}
export function drawRoutes(rules,ctx,X,Y,z){
 if(!rules?.water.tiles.size)return
 ctx.save();ctx.strokeStyle='#f6f1d6';ctx.fillStyle='#146e9b';ctx.lineWidth=1
 for(const t of rules.water.tiles){
  const [x,y]=t.split(',').map(Number)
  ctx.fillRect(X(x)+.08*z,Y(y)+.08*z,.84*z,.84*z)
  if(z>6)ctx.strokeRect(X(x)+.1*z,Y(y)+.1*z,.8*z,.8*z)
 }
 for(const n of rules.water.networks)if(n.o.boundary){
  ctx.beginPath();ctx.arc(X(n.o.x+.5),Y(n.o.y+.5),Math.max(3,z*.5),0,Math.PI*2);ctx.fill();ctx.stroke()
 }
 ctx.restore()
}
