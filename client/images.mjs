// Only explicitly selected, browser-readable images are used. Loose image files stay local.
export function matchImages(files,buildings){
 const candidates=new Map(),result=new Map()
 for(const f of files){
  if(!/\.(webp|png|jpe?g)$/i.test(f.name)||f.size>6*1024*1024)continue
  let key=f.name.toLowerCase().replace(/\.[^.]+$/,'')
  if(!candidates.has(key))candidates.set(key,[])
  candidates.get(key).push(f)
 }
 for(let d of Object.values(buildings)){
  let path=d.iconPath.toLowerCase(),base=path.split('/').pop().replace(/\.png$/,'')
  for(let key of [String(d.id),base,d.name.toLowerCase(),...(d.aliases||[])]){
   let list=candidates.get(key)||[]
   let f=list.length===1?list[0]:list.find(f=>(f.webkitRelativePath||'').toLowerCase().endsWith(path))
   if(f){result.set(d.id,f);break}
  }
 }
 return result
}
// Keep the original database and keys. A second tab may already be using it.
function database(){
 return new Promise((ok,fail)=>{
  let expired=false
  const req=indexedDB.open('civitas-images')
  const timer=setTimeout(()=>{expired=true;fail(new DOMException('Opening cache','TimeoutError'))},5000)
  req.onupgradeneeded=()=>req.result.createObjectStore('art')
  req.onsuccess=()=>{clearTimeout(timer);if(expired)req.result.close();else ok(req.result)}
  req.onerror=()=>{clearTimeout(timer);fail(req.error)}
 })
}
function transaction(db,write,action){
 return new Promise((ok,fail)=>{
  const tx=db.transaction('art',write?'readwrite':'readonly')
  const timer=setTimeout(()=>{try{tx.abort()}catch{};fail(new DOMException('Cache timeout','TimeoutError'))},8000)
  tx.onabort=()=>{clearTimeout(timer);fail(tx.error||new DOMException('Cache aborted','AbortError'))}
  try{
   const result=action(tx.objectStore('art'))
   tx.oncomplete=()=>{clearTimeout(timer);ok(result)}
  }catch(e){clearTimeout(timer);try{tx.abort()}catch{};fail(e)}
 })
}
export async function cacheImages(changes,clear=false){
 const entries=[]
 for(const [key,blob] of changes){
  // Store independent PNG bytes. Do not retain handles to the source archive.
  const data=blob instanceof File?blob:{format:'archive-png',bytes:await blob.arrayBuffer()}
  entries.push([key,data])
 }
 const db=await database()
 try{
  await transaction(db,true,store=>{
   if(clear)store.clear()
   for(const [key,data] of entries)store.put(data,key)
  })
 }finally{db.close()}
}
export async function localImages(buildings,progress=()=>{}){
 const db=await database(),files=new Map(),skipped=[]
 try{
  const keys=(await transaction(db,false,store=>store.getAllKeys())).result
  // A failing blob read must not invalidate the entire collection.
  async function batch(ids){
   let requests
   try{requests=await transaction(db,false,store=>ids.map(id=>store.get(id)))}
   catch(e){
    if(e.name==='TimeoutError'||e.name==='SecurityError')throw e
    if(ids.length===1){skipped.push(ids[0]);return}
    const middle=ids.length>>1
    await batch(ids.slice(0,middle));await batch(ids.slice(middle))
    return
   }
   for(let i=0;i<ids.length;i++){
    const key=ids[i],id=key==='logo'?key:Number(key)
    try{
     const value=requests[i].result
     if(id!=='logo'&&!buildings[id])continue
     if(value instanceof File)files.set(id,value)
     else if(value instanceof Blob&&value.size&&value.size<=6*1024*1024){
      // Legacy Blobs may be disk-backed and become unreadable across sessions.
      files.set(id,new Blob([await value.arrayBuffer()],{type:value.type}))
     }else if(value?.format==='archive-png'&&value.bytes instanceof ArrayBuffer){
      files.set(id,new Blob([value.bytes],{type:'image/png'}))
     }else skipped.push(key)
    }catch{skipped.push(key)}
   }
  }
  for(let start=0;start<keys.length;start+=12){
   await batch(keys.slice(start,start+12))
   progress(Math.min(start+12,keys.length),keys.length)
  }
  return {files,skipped}
 }finally{db.close()}
}
