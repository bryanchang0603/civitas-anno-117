// All medians are of within-case ratios, with equal weight per matched case.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

function csv(file){
 const [header,...lines]=readFileSync(new URL(file+'.csv',import.meta.url),'utf8').trim().split(/\r?\n/)
 const names=header.split(',')
 return lines.map(line=>{
  const fields=line.split(',')
  assert.equal(fields.length,names.length)
  return Object.fromEntries(names.map((k,i)=>[k,fields[i]!==''&&Number.isFinite(+fields[i])?+fields[i]:fields[i]]))
 })
}
const key=r=>[r.region,r.home,r.level,r.terrain].join('/')
const median=a=>{
 const sorted=a.slice().sort((x,y)=>x-y),n=a.length
 assert(n&&sorted.every(Number.isFinite))
 return (sorted[n>>1]+sorted[(n-1)>>1])/2
}
const pct=a=>(100*(median(a)-1)).toFixed(2)+'%'
const area=r=>r.width*r.height
function index(rows,n){
 const m=new Map(rows.map(r=>[key(r),r]))
 assert.equal(m.size,n)
 assert.equal(m.size,rows.length)
 return m
}
function table(name,n){
 return index(csv(name).filter(r=>r.method==='frontier'&&r.status==='verified')
  .map(r=>({...r,region:r.province,level:r.cityLevel,width:r.width||36,height:r.height||28,
   population:r.maxPopulation,income:r.maxIncome})),n)
}
function compare(title,from,to,filter=()=>true){
 const rows=[...to].filter(([,r])=>filter(r)).map(([k,r])=>[from.get(k),r])
 const line=[title,rows.length]
 for(const metric of ['population','income']){
  const ratio=rows.map(([a,b])=>b[metric]*area(a)/(a[metric]*area(b)))
  line.push(metric,pct(ratio),'W/T/L',...[1,0,-1].map(sign=>ratio.filter(v=>Math.sign(v-1)===sign).length))
 }
 console.log(...line)
}
const small=table('levels-36x28',701),big=table('levels',701),stress=table('levels-range',69)
const current=index(csv('density-levels'),701)
const count=152
const control=csv('density-control'),extended=csv('density-extended'),range=csv('density-range')
assert.equal(control.length,count*6)
assert.equal(range.length,count*4)
assert.equal(extended.length,count*2)
const subset=(data,t,large=true)=>index(data.filter(r=>r.attempts===t&&(r.width>36)===large),count)
const sample=subset(control,64)
const selected=index([...current.values()].filter(r=>sample.has(key(r))),count)
for(const [k,r] of big){
 assert.equal(current.get(k).width,r.width)
 assert.equal(current.get(k).height,r.height)
}
const axes=['population','income']
for(const r of [...control,...extended,...range,...current.values()]){
 assert.equal(r.seed,117)
 assert(r.population>0&&r.income>0)
 const baseline=r.width===36?small:big
 if(r.attempts===64&&control.includes(r))for(const m of axes)assert.equal(r[m],baseline.get(key(r))[m])
}
for(const data of [control,extended,range]){
 const seen=new Map()
 for(const r of data.slice().sort((a,b)=>a.attempts-b.attempts)){
  const k=key(r)+'/'+r.width,prior=seen.get(k)??(data===extended?selected.get(key(r)):null)
  if(prior)for(const m of axes)assert(r[m]>=prior[m])
  seen.set(k,r)
 }
}
console.log('Density changes, wins/ties/losses')
compare('Original release, larger vs small',small,big)
for(const [tag,f] of [['0–4',r=>r.level<=4],['20–24',r=>r.level>=20&&r.level<=24]]){
 compare('Original release, levels '+tag,small,big,f)
}
for(const t of [64,384,1536]){
 const s=subset(control,t,false),b=subset(control,t),v=t===64?selected:subset(extended,t)
 compare('Control, both sizes at '+t,s,b)
 compare('Control, larger '+t+' vs small 64',small,b)
 compare('Control, larger '+t+' vs larger 64',sample,b)
 compare('Control, small '+t+' vs small 64',small,s)
 compare('Revised vs control, larger '+t,b,v)
 compare('Revised larger '+t+' vs revised larger 64',selected,v)
 compare('Revised, larger '+t+' vs small '+t,s,v)
 for(const [prefix,metric] of [['p_','population'],['i_','income']]){
  const pairs=[...b].map(([k,r])=>[s.get(k),r]),homes=prefix+'homes'
  console.log('Control',t,metric,'homes/tile',pct(pairs.map(([a,z])=>z[homes]*area(a)/(a[homes]*area(z)))),
   'output/home',pct(pairs.map(([a,z])=>z[metric]*a[homes]/(a[metric]*z[homes]))))
 }
 if(t!==1536){
  const wide=subset(range,t),narrow=subset(range,t,false)
  compare('Doubled effect ranges, larger vs small '+t,narrow,wide)
  compare('Doubled vs normal reach on larger '+t,b,wide)
  compare('Doubled vs normal reach on small '+t,s,narrow)
 }
}
for(const [tag,f] of [['all',()=>true],['levels 12+',r=>r.level>=12],...['Roman','Celtic','Egyptian'].map(p=>[p,r=>r.region===p]),
 ...['dry','border','marsh'].map(t=>['Celtic '+t,r=>r.region==='Celtic'&&r.terrain===t])]){
 compare('Revised vs control, larger 64 '+tag,big,current,f)
 compare('Revised larger vs small 64 '+tag,small,current,f)
}
compare('Stress, revised vs previous',stress,index(csv('density-stress'),69))
const audit=index(csv('density-vacancy'),count)
for(const k of sample.keys())assert(audit.has(k))
for(const p of ['p_','i_']){
 const rows=[...audit.values()]
 const sum=k=>rows.reduce((s,r)=>s+r[p+k],0)
 console.log(p,'anchors',sum('anchors'),'unsafe',sum('unsafe'),'safe but uncovered',sum('safeUncovered'),
  'addable',sum('addable'),'layouts with room',rows.filter(r=>r[p+'addable']).length,'median unused %',
  (100*median(rows.map(r=>r[p+'unused']/area(r)))).toFixed(2))
}
const egypt=csv('density-clusters')
const single=index(egypt.map(r=>({...r,population:r.singlePopulation,income:r.singleIncome})),167)
compare('Egypt, two clusters allowed vs one, seed 118',single,index(egypt,167))
const speed=csv('density-speed')
for(const mode of ['fixed','timed']){
 const series=v=>index(speed.filter(r=>r.version===v&&r.mode===mode),12)
 const ref=series('previous')
 for(const v of mode==='fixed'?['previous','fast','current']:['previous','current']){
  const results=series(v),rows=[...results.values()]
  const ratios=rows.map(r=>r.attempts*ref.get(key(r)).ms/(r.ms*ref.get(key(r)).attempts))
  console.log(mode,v,'median ms',median(rows.map(r=>r.ms)).toFixed(1),'median attempts',median(rows.map(r=>r.attempts)),
   'paired throughput ratio',median(ratios).toFixed(2))
  if(v!=='previous')compare(mode+' '+v,ref,results)
 }
}
