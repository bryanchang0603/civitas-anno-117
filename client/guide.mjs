import {warehouseExample,coverageMap} from './warehouse-example.mjs'

async function start(){
 const response=await fetch('data.json')
 if(!response.ok)throw Error('Catalog unavailable')
 const {buildings}=await response.json()
 const cases=[false,true].map(connected=>warehouseExample(buildings,connected))
 const panel=document.querySelector('#example'),map=document.querySelector('#map')
 const controls=panel.querySelector('fieldset')
 const out=panel.querySelector('output')
 const maps=cases.map(coverageMap)
 const rows=panel.querySelectorAll('tbody tr')
 for(const [index,{analysis,totals}] of cases.entries()){
  const values=[analysis.types.get(3174).hits.size,totals.Money,totals.FireSafety]
  for(const [row,value] of values.entries())rows[row].cells[index+1].textContent=(row===2&&value>0?'+':'')+value
 }
 function update(){
  const selected=Number(controls.querySelector(':checked').value)
  panel.dataset.state=selected?'after':'before'
  map.innerHTML=maps[selected]
  const a=cases[selected].analysis
  out.textContent=a.types.get(3174).hits.size+' / '+a.houses.length
 }
 controls.onchange=update
 update()
 panel.querySelector('.interactive').hidden=false
}
// Keep the static comparison available if the catalog fails to load.
start().catch(error=>console.warn('Interactive warehouse example unavailable',error))
