// A separate, read-only district. This example never reads or writes a player's save.
import {sample} from './engine.mjs'
import {district} from './infrastructure.mjs'
import {districtTotals} from './district-totals.mjs'

export function warehouseExample(B,connected){
 const plan={...sample(B),coverage:'radius',roadCost:'weighted',buildRules:true,operational:true}
 const id=3310,{w,h}=B[id]
 if(connected)plan.items.push({id,w,h,x:-22,y:-13})
 const analysis=district(plan,B)
 return {plan,analysis,totals:districtTotals(plan,B,analysis).totals}
}

// Each unit square corresponds to one tile of the original 47 × 29 district.
export function coverageMap({plan,analysis}){
 const hits=analysis.types.get(3174).hits
 const rect=(x,y,w,h,c,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'"/>'
 const out=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="-23 -14 47 29" width="940" height="580" aria-hidden="true">',
  rect(-23,-14,47,29,'#ede7d7')]
 for(const tile of Object.keys(plan.roads)){
  const [x,y]=tile.split(',').map(Number)
  out.push(rect(x,y,1.02,1.02,'#c1b8a0'))
 }
 if(!plan.items.some(o=>o.id===3310)){
  out.push('<rect x="-21.8" y="-12.8" width="5.6" height="5.6" rx=".45" fill="none" stroke="#746949" stroke-width=".13" stroke-dasharray=".36 .24"/>')
 }
 const homePath='M-.8 0 0-.72 .8 0 M-.56-.13V.64H.56V-.13 M0 .35V.61'
 const warehouse='M-2-.5 0-1.7 2-.5V1.6H-2Z M-1 1.55V-.3H1V1.55 M-1 .36H1 M-1 .94H1'
 const wheat='M-.82 1.36Q.42 0 .44-.93 M.39-.72Q.1-1.31 .73-1.62Q1.24-.89 .39-.72 M.18-.17Q-.67-.3-.56-1.16Q.24-1.03 .18-.17 M-.2 .56Q-1.11 .5-1.06-.45Q-.17-.32-.2 .56 M.18-.17Q.54-.76 1.25-.54Q.97 .27 .18-.17 M-.2 .56Q.19 .14 .96 .39Q.54 1.07-.2 .56'
 for(const o of plan.items){
  const {x,y,w,h,id}=o
  const covered=hits.has(o),home=analysis.incoming.has(o)
  const color=covered?'#2d7958':home?'#fffdf5':id===3310?'#244964':id===3174?'#ca7435':'#a69e89'
  out.push(rect(x+.11,y+.11,w-.22,h-.22,color,.35))
  const glyph=home?homePath:id===3310?warehouse:id===3174?wheat:''
  if(glyph)out.push('<path transform="translate('+(x+w/2)+' '+(y+h/2)+')" d="'+glyph+'" fill="none" stroke="'+(home&&!covered?'#898673':'#fffbed')+'" stroke-linejoin="round" stroke-linecap="round" stroke-width=".17"/>')
 }
 return out.join('')+'</svg>'
}
