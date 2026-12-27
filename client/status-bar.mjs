import {districtTotals} from './district-totals.mjs'
import {level,tr,locale} from './language.mjs'
import {badge} from './residents.mjs'

const metrics=['Health','FireSafety','Happiness','Belief','Knowledge','Prestige','Money']
const names={Homes:'Residences',Labor:'Workforce',Balance:'Balance',Jobs:'Workers needed',Money:'Income',Belief:'Faith',FireSafety:'Fire Safety'}
const title=k=>tr(names[k]||k)
const shapes={
 Population:'<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a7 6 0 0 1 14 0v2m0-17a3.5 3.5 0 0 1 0 7m2 3c3 1 4 3 4 6"/>',
 Health:'<path d="M12 21 4 13C-3 6 6-1 12 6c6-7 15 0 8 7Z"/><path d="M9 12h6m-3-3v6"/>',
 FireSafety:'<path d="M12 2Q8 5 3 5v5q0 8 9 12 9-4 9-12V5q-5 0-9-3Z"/><path d="M12 7c0 4-3 4-3 7a3 3 0 0 0 6 0q0-3-3-7Z"/>',
 Happiness:'<circle cx="12" cy="12" r="9"/><path d="M8 14q4 5 8 0M9 9v1m6-1v1"/>',
 Prestige:'<path d="M6 4C1 9 4 18 14 21M18 4c5 5 2 14-8 17M3 9l3 1 1-3m-3 7 4 1v-3m13-3-3 1-1-3m3 7-4 1v-3"/><path d="m12 4 2 3-2 3-2-3Z"/>',
 Money:'<ellipse cx="10" cy="7" rx="7" ry="3"/><path d="M3 7v9a7 3 0 0 0 8 3m6-12v3M3 11a7 3 0 0 0 7 3"/><circle cx="17" cy="16" r="5"/>'
}
function symbol(k,icon){
 if(k==='Belief')return icon('landmark')
 if(k==='Knowledge')return icon('book-open')
 return '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">'+shapes[k]+'</svg>'
}
const guard=k=>['Health','FireSafety','Happiness'].includes(k)
const tone=(k,n,active)=>n<0?'loss':guard(k)&&n===0&&active?'zero':n>0&&(k==='Balance'||guard(k))?'gain':''
const reportRows=['Homes','Blocked','Population','Labor','Jobs','Balance',...metrics]

// Refresh on committed edits, never on pan, hover or an uncommitted drag.
export function statusBar(host,{B,custom,esc,icon,popup}){
 let data
 const mark=id=>'<span class="classMark"><img alt="" draggable="false" src="'+esc(badge(B[id],custom))+'"></span>'
 const label=id=>esc(level(B[id]))
 let formatter
 const number=(k,n)=>((k==='Balance'||guard(k))&&n>0?'+':'')+formatter.format(n)
 const txt=(k,row)=>title(k)+' '+number(k,row[k])
 function showDetails(focus){
  const {byClass,totals,potential,cityLevel}=data
  const ids=[...byClass.keys()]
  const highlight=id=>String(id)===focus?' class="highlight"':''
  const columns=ids.map(id=>'<th scope="col"'+highlight(id)+'><div>'+mark(id)+label(id)+'</div></th>').join('')
  const amount=(k,row)=>'<span class="'+tone(k,row[k],row.Homes)+'">'+number(k,row[k])+'</span>'
  const rows=reportRows.filter(k=>k!=='Blocked'||totals.Blocked).map(k=>
   '<tr'+highlight(k)+'><th scope="row">'+title(k)+'</th><td>'+amount(k,totals)+'</td>'+
   ids.map(id=>'<td'+highlight(id)+'>'+amount(k,byClass.get(id))+'</td>').join('')+'</tr>').join('')
  const basis=tr(potential?'Potential coverage':'Operational coverage')
  popup('District totals','<div class="districtReport"><div class="reportBasis">'+basis+' · '+tr('City level')+' '+cityLevel+'</div>'+
   '<div class="reportScroll" tabindex="0"><table aria-label="'+esc(tr('District totals'))+'"><thead><tr><th scope="col">'+tr('Details')+'</th><th scope="col">'+tr('Total')+'</th>'+columns+'</tr></thead><tbody>'+rows+'</tbody></table></div>'+
   '<p>'+tr('Workforce comes from residents. Balance subtracts the jobs at all placed buildings. Each class fills its own jobs.')+'</p>'+
   '<p>'+tr('These estimates assume full goods supply. Income is before upkeep.')+' '+
   (potential?tr('Potential coverage includes homes and buildings without road access or drainage.'):tr('Flooded buildings and buildings without roads are excluded from operational coverage.'))+'</p></div>')
  const highlighted=document.querySelector('.districtReport thead .highlight')
  if(highlighted)highlighted.scrollIntoView({block:'nearest',inline:'center'})
 }
 host.onclick=e=>{
  const trigger=e.target.closest('[data-summary]')
  if(trigger)showDetails(trigger.dataset.summary)
 }
 function button(key,style,description,content){
  return '<button type="button" data-summary="'+key+'" class="'+style+'" aria-haspopup="dialog" aria-label="'+esc(description)+'" title="'+esc(description)+'">'+content+'</button>'
 }
 return (plan,analysis)=>{
  data=districtTotals(plan,B,analysis)
  formatter=new Intl.NumberFormat(locale,{maximumFractionDigits:4})
  const {totals:t,byClass,potential}=data
  host.setAttribute('aria-label',tr('District totals'))
  const sub=potential?tr('Potential coverage'):t.Blocked?txt('Blocked',t):txt('Homes',t)
  const main=button('Population','peopleTotal',txt('Population',t)+' · '+txt('Homes',t)+' · '+txt('Labor',t)+(t.Blocked?' · '+txt('Blocked',t):''),
   '<span>'+symbol('Population',icon)+title('Population')+'</span><strong>'+number('Population',t.Population)+'</strong>'+
   '<small class="'+(t.Blocked&&!potential?'loss':'')+'">'+esc(sub)+'</small>')
  const workforce='<div class="laborSummary"><div class="laborLegend"><span>'+title('Labor')+'</span><span>'+title('Balance')+'</span></div>'+
   [...byClass].map(([id,row])=>button(id,'laborClass',[
    level(B[id]),...['Population','Labor','Jobs','Balance'].map(k=>txt(k,row))].join(' · '),
    '<span>'+mark(id)+'<span>'+label(id)+'</span></span><strong>'+number('Labor',row.Labor)+'</strong>'+
    '<b class="'+tone('Balance',row.Balance,true)+'">'+number('Balance',row.Balance)+'</b>')).join('')+'</div>'
  const stats='<div class="districtStats">'+metrics.map(k=>
   button(k,'summaryStat '+tone(k,t[k],t.Homes),txt(k,t),symbol(k,icon)+'<strong>'+number(k,t[k])+'</strong><span>'+title(k)+'</span>')).join('')+'</div>'
  const open=button('all','reportButton',tr('District totals')+' · '+tr('Details'),icon('chart-no-axes-column'))
  host.innerHTML=main+workforce+stats+open
 }
}
