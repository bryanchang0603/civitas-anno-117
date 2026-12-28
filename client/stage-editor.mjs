import {stageNames,maxStages,maxRounds} from './stage-settings.mjs'
import {tr} from './language.mjs'

const key='civitas.search.sequence.v1'
export function stageName(s,short=false){
 if(s==='alns')return short?'ALNS':'ALNS · '+tr('Rebuild neighborhoods')
 if(s==='refine')return tr('Original')
 if(s==='research')return tr(short?'Research':'Research · Flexible roads')
 return tr('Pareto frontier')
}
function savedOrder(){
 let first='research'
 try{
  const saved=JSON.parse(localStorage.getItem(key))
  if(Array.isArray(saved?.stages)&&saved.stages.length&&saved.stages.length<=maxStages&&
   saved.stages.every(s=>stageNames.includes(s))&&Number.isInteger(saved.rounds)&&saved.rounds>=1&&saved.rounds<=maxRounds)return saved
  const prior=localStorage.getItem('civitas.search.method')
  if(stageNames.includes(prior)&&prior!=='alns')first=prior
  if(prior==='original')first='refine'
 }catch{}
 return {stages:[first,'alns'],rounds:1}
}
export function editStages(host,change){
 const state=savedOrder(),list=state.stages
 host.innerHTML='<div class="spread"><strong>'+tr('Optimizer order')+'</strong><label>'+tr('Rounds')+
  ' <select id="stageRounds" aria-label="'+tr('Rounds')+'"></select></label></div>'+
  '<ol class="stageList"></ol><div class="addStages"></div><p id="stageHelp"></p>'
 const rows=host.querySelector('ol'),add=host.querySelector('.addStages'),rounds=host.querySelector('select')
 for(let i=1;i<=maxRounds;i++)rounds.add(new Option(i+'×',i,false,i===state.rounds))
 const get=()=>({stages:list.slice(),rounds:state.rounds})
 function commit(){
  try{localStorage.setItem(key,JSON.stringify(get()))}catch{}
  change()
 }
 rounds.onchange=()=>{state.rounds=Number(rounds.value);commit()}
 function render(focus){
  rows.innerHTML=list.map((s,i)=>{
   const title=stageName(s),move=(n,mark)=>'<button type="button" data-move="'+n+'" aria-label="'+title+' '+mark+'" '+(!list[i+n]?'disabled':'')+'>'+mark+'</button>'
   return '<li data-stage="'+s+'"><span class="stageGrip"><i></i><b>'+(i+1)+'</b><span>'+title+'</span></span>'+
    move(-1,'↑')+move(1,'↓')+'<button type="button" data-remove aria-label="'+tr('Remove stage')+' · '+title+'" '+(list.length===1?'disabled':'')+'>×</button></li>'
  }).join('')
  add.innerHTML=stageNames.map(s=>'<button type="button" data-add="'+s+'" '+(list.length>=maxStages?'disabled':'')+'>+ '+stageName(s,true)+'</button>').join('')
  if(focus!==undefined)rows.children[focus]?.querySelector('button:not(:disabled)')?.focus({preventScroll:true})
 }
 function move(i,j){
  if(i<0||j<0||j>=list.length||i===j)return
  list.splice(j,0,...list.splice(i,1))
  render(j);commit()
 }
 rows.onclick=e=>{
  const b=e.target.closest('button')
  if(!b||b.disabled)return
  const i=[...rows.children].indexOf(b.parentElement)
  if(b.hasAttribute('data-remove')&&list.length>1){
   list.splice(i,1);render(Math.min(i,list.length-1));commit()
  }else move(i,i+Number(b.dataset.move))
 }
 add.onclick=e=>{
  const name=e.target.closest('button')?.dataset.add
  if(!stageNames.includes(name)||list.length>=maxStages)return
  // Keep the final refinement pass at the end unless explicitly moved.
  const at=list.at(-1)==='alns'&&name!=='alns'?list.length-1:list.length
  list.splice(at,0,name);render();commit()
 }
 // Pointer capture keeps a drag live across rows on desktop and touch.
 // Arrow buttons expose the same operation to keyboards and small screens.
 rows.onpointerdown=e=>{
  const grip=e.target.closest('.stageGrip')
  if(!grip||e.button!==0||!e.isPrimary||list.length<2)return
  const nodes=[...rows.children],row=grip.parentElement,i=nodes.indexOf(row)
  const rects=nodes.map(n=>n.getBoundingClientRect()),start=e.clientY
  const h=rects[i].height+5
  let dest=i
  grip.setPointerCapture(e.pointerId)
  row.classList.add('dragging')
  grip.onpointermove=event=>{
   const dy=event.clientY-start,center=rects[i].top+rects[i].height/2+dy
   dest=rects.reduce((n,r,j)=>Math.abs(r.top+r.height/2-center)<Math.abs(rects[n].top+rects[n].height/2-center)?j:n,0)
   nodes.forEach((node,j)=>{
    const offset=j===i?dy:j>i&&j<=dest?-h:j<i&&j>=dest?h:0
    node.style.transform='translateY('+offset+'px)'
   })
  }
  grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=event=>{
   grip.onpointermove=grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=null
   row.classList.remove('dragging')
   for(const n of nodes)n.style.transform=''
   if(event.type==='pointerup')move(i,dest)
  }
 }
 render()
 return get
}

export function stageReport(search,fmt){
 const keys=['people','income','labor']
 const header=['Population','Income','Workforce'].map(k=>'<th>'+tr(k)+'</th>').join('')
 const row=(label,stats,cls='')=>'<tr class="'+cls+'"><th scope="row">'+label+'</th>'+
  keys.map(k=>'<td>'+(stats?fmt(stats[k]):'—')+'</td>').join('')+'</tr>'
 const table=search.stages.map((s,i)=>{
  const start=search.rounds>1&&(!i||search.stages[i-1].round!==s.round)
  const label=(start?tr('Round')+' '+s.round+' · ':'')+(i+1)+'. '+stageName(s.strategy,true)
  const info=s.reason?tr(s.reason):s.accepted?'✓':tr('Unchanged')
  return row(label+'<small>'+info+' · '+tr('Attempts')+' '+s.attempts+'</small>',s.after,start?'nextRound':'')
 }).join('')
 return '<table class="passResults"><thead><tr><th>'+tr('Optimizer')+'</th>'+header+'</tr></thead><tbody>'+
  (search.stages[0]?.before?row(tr('Input layout'),search.stages[0].before):'')+table+'</tbody></table>'
}
