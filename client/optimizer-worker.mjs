import {runSearch} from './optimizer.mjs'
let controller
self.onmessage=async ({data})=>{
 if(data.stop){controller?.abort();return}
 const {catalog,settings,options}=data
 controller=new AbortController()
 try{
  const result=await runSearch(catalog,settings,options,status=>self.postMessage({status}),controller.signal)
  self.postMessage({result})
 }catch(e){self.postMessage({error:e.message})}
}
