// Local 0/1 integer program. One variable per legal 3x3 anchor. Maximize
// sum(x) subject to sum(x covering tile t) <= 1 and connected frontage.
// Specialized branch-and-bound with lazy connectivity cuts. The road tree
// breaks cardinality ties heuristically, never as a feasibility relaxation.
import {edge} from '../engine.mjs'
import {house,cells,connector,replace,hasAccess} from './grid.mjs'

export function binaryPack(area,roads,id,{limit=6000,reverse=false,expired=()=>false}={}){
 const land=new Set(area),placements=[]
 for(const k of land){
  const o=house(id,...k.split(',').map(Number)),tiles=cells(o)
  if(tiles.every(t=>land.has(t)))placements.push({o,tiles,door:edge(o)})
 }
 placements.sort((a,b)=>a.o.y-b.o.y||a.o.x-b.o.x)
 if(reverse)placements.reverse()
 const link=connector(land,roads),picked=[],busy=new Set()
 let result={add:[],streets:[]},nodes=0,cutoff=false
 // Every 3x3 anchor consumes one tile from each of nine residue classes.
 // Anchors inside any 3x3 window also form a clique, for every grid offset.
 const residues=new Int16Array(9)
 for(const k of land){
  const [x,y]=k.split(',').map(Number)
  residues[(y%3)*3+x%3]++
 }
 const upper=Math.min(...residues)
 const groups=placements.map(({o})=>Array.from({length:9},(_,i)=>
  Math.floor((o.y+Math.floor(i/3))/3)*256+Math.floor((o.x+i%3)/3)))
 const conflict=placements.map(({o:a})=>placements.map(({o:b})=>Math.abs(a.x-b.x)<3&&Math.abs(a.y-b.y)<3))
 const bound=choices=>{
  let max=choices.length
  for(let j=0;j<9&&max+picked.length>=result.add.length;j++){
   const s=new Set()
   for(const i of choices)s.add(groups[i][j])
   max=Math.min(max,s.size)
  }
  return max
 }
 function search(choices,added=false){
  if(cutoff||result.add.length===upper&&!result.streets.length)return
  if(++nodes>limit||(nodes%64===1&&expired())){cutoff=true;return}
  if(added&&picked.length>=result.add.length){
   const streets=link(busy,picked.map(p=>p.door))
   if(!streets)return
   if(picked.length>result.add.length||streets.length<result.streets.length)result={add:picked.map(p=>p.o),streets}
  }
  if(!choices.length||picked.length===upper||picked.length+bound(choices)<result.add.length)return
  const [i,...rest]=choices,p=placements[i]
  picked.push(p)
  for(const t of p.tiles)busy.add(t)
  search(rest.filter(j=>!conflict[i][j]),true)
  for(const t of p.tiles)busy.delete(t)
  picked.pop()
  search(rest)
 }
 search(placements.map((_,i)=>i))
 return {...result,nodes,complete:!cutoff}
}

export function integerRepair(ctx,visit,expired){
 const {plan,q,road,gaps,grid}=ctx
 const candidates=gaps.filter(g=>g.patch.length<=120&&(g.slots.length||g.patch.length>=9&&g.homes.length))
 if(!candidates.length)return
 const g=candidates[visit%candidates.length],round=Math.floor(visit/candidates.length)
 const doors=g.homes.filter(o=>hasAccess(o,plan.roads))
 // The most useful opening often runs alongside much of the cavity.
 const set=new Set(g.patch.map(i=>grid.keys[i]))
 const touches=o=>edge(o).filter(k=>set.has(k)).length
 doors.sort((a,b)=>touches(b)-touches(a))
 if(g.open)doors.unshift(null)
 let best,nodes=0
 for(let k=0;k<Math.min(doors.length,8)&&nodes<16000&&!expired();k++){
  const old=doors[(k+round)%doors.length]
  const region=old?[...set,...cells(old)]:set
  const r=binaryPack(region,plan.roads,q.home,{limit:Math.min(4500,16000-nodes),reverse:round%2===1,expired})
  nodes+=r.nodes
  const gain=r.add.length-Number(!!old)
  if(gain>0&&(!best||gain>best.gain||gain===best.gain&&r.streets.length<best.streets.length))best={...r,old,gain}
 }
 if(!best)return
 return replace(plan,new Set([best.old]),best.add,best.streets,road)
}
