// Summarize only the simple, unquoted numeric and identifier columns generated
// by the benchmark scripts. Compare matched cases before taking medians.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

function read(file){
 const [title,...rows]=readFileSync(new URL(file,import.meta.url),'utf8').trim().split(/\r?\n/)
 const names=title.split(',')
 return rows.map(s=>{
  const values=s.split(',')
  assert.equal(names.length,values.length)
  return Object.fromEntries(names.map((k,i)=>[k,values[i]]))
 })
}
function median(a){
 a.sort((x,y)=>x-y)
 return (a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2
}
const pct=ratios=>(100*(median(ratios)-1)).toFixed(2)+'%'
function comparison(file){
 const cases=new Map()
 for(const r of read(file)){
  const key=[r.region,r.home,r.cityLevel,r.seed].join('/')
  if(!cases.has(key))cases.set(key,{})
  const c=cases.get(key)
  assert(!c[r.method])
  c[r.method]=r
 }
 const rows=[...cases.values()]
 assert.equal(rows.length,file==='frontier-36x28.csv'?84:28)
 console.log(file,rows.length,'pairs')
 for(const method of ['original','research','best','uniform','unguided']){
  if(method!=='best'&&!rows[0][method])continue
  const ratios=rows.map(c=>{
   const ref=method==='best'?Math.max(c.original.hypervolume,c.research.hypervolume):Number(c[method].hypervolume)
   assert(ref>0)
   return c.frontier.hypervolume/ref
  })
  console.log('Frontier vs',method,'wins',ratios.filter(r=>r>1).length,'ties',ratios.filter(r=>r===1).length,'median difference',pct(ratios))
 }
 for(const method of ['original','research','frontier']){
  console.log(method,...['points','ms','attempts'].map(k=>k+' '+median(rows.map(c=>Number(c[method][k])))))
 }
}

const id=r=>[r.province,r.home,r.cityLevel,r.terrain].join('/')
const area=r=>r.width*r.height||36*28
function budgetEffect(){
 const scaled=read('levels.csv').filter(r=>r.method==='frontier'&&r.terrain==='dry')
 const quick=new Map(scaled.map(r=>[[r.home,r.cityLevel].join('/'),r]))
 const extended=read('frontier.csv').filter(r=>r.method==='frontier')
 const size=extended.map(row=>{
  const prior=quick.get([row.home,row.cityLevel].join('/'))
  assert.equal(prior.width,row.width)
  assert.equal(prior.height,row.height)
  assert.equal(prior.status,'verified')
  assert(+row.maxResidents>=+prior.maxPopulation&&+row.maxIncome>=+prior.maxIncome)
  return [row.maxResidents/prior.maxPopulation,row.maxIncome/prior.maxIncome]
 })
 console.log('64 to 384 proposals, median change in each maximum',pct(size.map(r=>r[0])),pct(size.map(r=>r[1])))
}
const baseline=read('levels-36x28.csv').filter(r=>r.method==='frontier')
const reference=new Map(baseline.map(r=>[id(r),r]))
assert.equal(reference.size,734)
for(const filename of ['levels.csv','levels-range.csv']){
 const rows=read(filename).filter(r=>r.method==='frontier')
 const solved=rows.filter(r=>r.status==='verified')
 assert.equal(new Set(rows.map(id)).size,filename==='levels.csv'?734:72)
 console.log(filename,rows.length,'cases',solved.length,'verified',solved.reduce((n,r)=>n+Number(r.points),0),'layouts')
 for(const group of ['Roman','Celtic','Egyptian','all']){
  const pairs=solved.filter(r=>(group==='all'||r.province===group)&&reference.get(id(r)).status==='verified')
  for(const k of ['maxPopulation','maxIncome']){
   const ratio=pairs.map(r=>r[k]/reference.get(id(r))[k])
   const density=pairs.map((r,i)=>ratio[i]*area(reference.get(id(r)))/area(r))
   console.log(group,k,pairs.length,'pairs',ratio.filter(v=>v>1).length,'higher totals',pct(ratio),'per tile',pct(density))
  }
 }
}
for(const file of ['frontier.csv','frontier-timed.csv','frontier-36x28.csv','frontier-timed-36x28.csv'])comparison(file)
budgetEffect()
