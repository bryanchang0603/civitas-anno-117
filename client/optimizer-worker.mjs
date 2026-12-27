import {optimize} from './optimizer.mjs'
self.onmessage=({data:{catalog,settings,options}})=>{
 try{
  const result=optimize(catalog,settings,options,(i,total)=>{
   if(i%4===0)self.postMessage({progress:Math.round(i/total*100)})
  })
  self.postMessage({result})
 }catch(e){self.postMessage({error:e.message})}
}
