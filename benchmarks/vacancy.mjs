// Audit the old 64-attempt endpoints with the exact same facilities, terrain
// and streets. Count possible anchors, never add overlapping homes together.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildings as B} from '../mcp/model.mjs'
import {unlock} from '../client/drainage.mjs'
import {xy,edge} from '../client/engine.mjs'
import {district} from '../client/infrastructure.mjs'
import {optimizeFrontier} from '../client/frontier/solver.mjs'
import {residenceBase} from '../client/search/city.mjs'
import {household} from '../client/search/evaluation.mjs'

function audit(point){
 const {layout,stats}=point,q=layout.objective
 const w=q.width,h=q.height,base=residenceBase(q)
 const taken=new Set([...Object.keys(layout.roads),...Object.keys(layout.channels??{})])
 for(const o of [...layout.items,...(layout.gates??[])]){
  for(let y=o.y;y<o.y+o.h;y++)for(let x=o.x;x<o.x+o.w;x++)taken.add(xy(x,y))
 }
 const homes=[]
 for(let y=0;y<=h-3;y++)for(let x=0;x<=w-3;x++){
  const o={x,y,w:3,h:3,id:q.home}
  if(!edge(o).some(k=>layout.roads[k]))continue
  let free=true
  for(let j=y;j<y+3;j++)for(let i=x;i<x+3;i++)if(taken.has(xy(i,j)))free=false
  if(free)homes.push(o)
 }
 // Residences never affect one another. The probe batch only computes each
 // hypothetical household's incoming effects. It is never submitted as a plan.
 const a=district({...layout,items:layout.items.filter(o=>o.id!==q.home).concat(homes)},B)
 const rows=homes.map(o=>household(o,a,q,base))
 const unsafe=rows.filter(r=>!r.safe).length
 const uncovered=rows.filter(r=>r.safe&&!r.covered).length
 const addable=rows.filter(r=>r.safe&&r.people>0&&(r.covered||
  (stats.missed+r.people)*100<=q.tolerance*(stats.people+r.people)+1e-8)).length
 return [w*h-taken.size,homes.length,unsafe,uncovered,addable]
}
const fields=['unused','anchors','unsafe','safeUncovered','addable']
const rows=readFileSync(new URL('./levels.csv',import.meta.url),'utf8').trim().split('\n').map(r=>r.split(','))
 .filter(r=>r[4]==='frontier'&&r[6]==='verified')
 .sort((a,b)=>a[1]-b[1]||a[2]-b[2]||a[3].localeCompare(b[3]))
console.log(['region','home','level','terrain','width','height',...['p','i'].flatMap(p=>fields.map(f=>p+'_'+f))].join(','))
for(const row of rows){
 const [region,id,level,terrain]=row,home=+id,cityLevel=+level
 if(process.argv[2]&&+process.argv[2]!==home)continue
 if(cityLevel%6&&rows.some(r=>r[1]===id&&+r[2]>cityLevel))continue
 const width=+row[15],height=+row[16],tech=terrain==='dry'?[]:[unlock]
 const r=optimizeFrontier(B,{region,home,cityLevel,width,height},{tech,terrain,seed:117,blocks:false})
 const p=r.alternatives.at(-1),i=r.alternatives[0]
 assert.deepEqual([p.stats.people,i.stats.totals.Money],[+row[8],+row[9]])
 console.log([region,home,cityLevel,terrain,width,height,...audit(p),...audit(i)].join(','))
}
