import {tr} from '../language.mjs'
import {locate} from './archive.mjs'

// One dot per feasible, non-dominated score pair. Do not interpolate between
// dots. Navigating the chart only selects a layout already found by this run.
export function tradeoffs(host,result,apply,preview){
 const {points,alternatives}=result
 const first=points[0],last=points.at(-1)
 const caption=p=>tr('Population')+' '+p.population+' · '+tr('Income')+' '+p.income
 const x=p=>100*(p.population-first.population)/(last.population-first.population||1)
 const y=p=>100*(first.income-p.income)/(first.income-last.income||1)
 const dots=points.map((p,i)=>'<button type="button" data-index="'+i+'" title="'+caption(p)+'" aria-label="'+caption(p)+
  '" style="left:'+x(p)+'%;top:'+y(p)+'%"></button>').join('')
 host.innerHTML='<div class="spread"><b>'+tr('Pareto frontier')+'</b><output aria-live="polite"></output></div>'+
  '<div class="pricePlot" '+(points.length===1?'hidden':'')+'><div class="spread"><span>'+tr('Income')+' ↑ '+first.income+
  '</span></div><div class="pointField">'+dots+'<span class="incomeLow">'+last.income+'</span></div>'+
  '<div class="spread"><span>'+first.population+'</span><span>'+tr('Population')+' → '+last.population+'</span></div></div>'+
  '<div class="choiceRow"><label>'+tr('Minimum population')+'<input type="number" min="0" step="1" value="0" required></label>'+
  '<label>'+tr('Layout')+'<input type="range" min="0" max="'+(points.length-1)+'" step="1" value="0"></label></div>'+
  '<span class="goalWarn" role="alert" hidden>'+tr('Minimum population not reached')+'</span>'
 const range=host.querySelector('[type=range]'),floor=host.querySelector('[type=number]')
 const output=host.querySelector('output'),error=host.querySelector('[role=alert]')
 const buttons=[...host.querySelectorAll('[data-index]')]
 const set=i=>{
  apply.disabled=i<0
  result.selectedIndex=i
  error.hidden=i>=0
  host.closest('#proposal').classList.toggle('noSelection',i<0)
  output.textContent=(i<0?'—':i+1)+' / '+points.length
  buttons.forEach((button,index)=>button.setAttribute('aria-pressed',index===i))
  if(i<0)return
  range.value=i
  range.setAttribute('aria-valuetext',caption(points[i]))
  preview(alternatives[i])
 }
 function filter(){
  const index=floor.validity.valid?locate(alternatives,floor.valueAsNumber):-1
  range.disabled=index<0||index===points.length-1
  range.min=Math.max(index,0)
  buttons.forEach((button,i)=>button.disabled=index<0||i<index)
  set(index)
 }
 buttons.forEach((button,i)=>button.onclick=()=>set(i))
 range.oninput=()=>set(Number(range.value))
 floor.oninput=filter
 if(result.search.strategy==='pipeline')set(result.selectedIndex)
 else filter()
}

export function breakdown({parts,stats}){
 const row=(name,attrs)=>'<tr><th scope="row">'+tr(name)+'</th><td>'+attrs.Population+'</td><td>'+attrs.Money+'</td></tr>'
 return '<table class="incomeParts"><thead><tr><th></th><th>'+tr('Population')+'</th><th>'+tr('Income')+'</th></tr></thead><tbody>'+
  row('Goods',parts.goods)+row('Services',parts.services)+row('Production',parts.production)+
  '</tbody><tfoot>'+row('Total',stats.totals)+'</tfoot></table>'
}
