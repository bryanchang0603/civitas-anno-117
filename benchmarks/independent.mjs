// Paired comparison. The child process for each arm loads just one optimizer.
// Warm-up uses the same case in each process. Neither receives another layout.
import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import {cases} from './cases.mjs'
import catalog from '../client/data.json' with {type:'json'}

if(process.send){
 const method=process.argv[2]
 const solve=method==='research'?(await import('../client/research/solver.mjs')).optimizeResearch:
  (await import('../client/optimizer.mjs')).optimize
 const run=({index,budgetSeconds,seed})=>{
  const {objective,coverage}=cases[index]
  const t=performance.now()
  const result=solve(catalog.buildings,structuredClone(objective),method==='research'?
   {coverage,budgetSeconds,seed}:{coverage,budgetSeconds})
  return {...result,wallMs:Math.round(performance.now()-t)}
 }
 run({index:0,budgetSeconds:0,seed:117})
 process.on('message',job=>process.send(run(job)))
 process.send('ready')
}else{
 const {validate,evaluate}=await import('../mcp/model.mjs')
 const seconds=Number(process.argv[2]??1),rounds=Number(process.argv[3]??1)
 assert(Number.isInteger(seconds)&&seconds>=1&&seconds<=300)
 assert(Number.isInteger(rounds)&&rounds>=1&&rounds<=100)
 const subset=process.argv[4]??'all'
 assert(['all','required'].includes(subset))
 const columns=['covered','people','homes','sources','roads','attempts','ms']
 console.log(['case','seconds','seed',...['original','research'].flatMap(arm=>columns.map(c=>arm+'_'+c))].join(','))
 const arms={}
 try{
  for(const method of ['original','research']){
   const proc=arms[method]=fork(fileURLToPath(import.meta.url),[method])
   assert.equal((await once(proc,'message'))[0],'ready')
  }
  async function measure(method,job){
   const proc=arms[method]
   const reply=once(proc,'message',{signal:AbortSignal.timeout(job.budgetSeconds*1000+30000)})
   proc.send(job)
   const [r]=await reply
   if(!r.layout)return [null,null,null,null,null,r.search.attempts,r.wallMs]
   const v=validate(r.layout)
   assert(r.stats.passes&&v.checks.passed&&v.roadNetworks===1)
   assert.deepEqual(evaluate(r.layout).objectiveScore,r.stats)
   const {covered,people,homes}=r.stats
   return [covered,people,homes,r.layout.items.length-homes,v.roads,r.search.attempts,r.wallMs]
  }
  for(let round=0;round<rounds;round++)for(const index of cases.keys()){
   if(subset==='required'&&!cases[index].objective.required?.length)continue
   const order=(index+round)%2?['research','original']:['original','research']
   const seed=117+round
   const pair={}
   for(const method of order)pair[method]=await measure(method,{index,budgetSeconds:seconds,seed})
   console.log([index+1,seconds,seed,...pair.original,...pair.research].join(','))
  }
 }finally{
  for(const child of Object.values(arms))child.kill()
 }
}
