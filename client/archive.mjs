// RDA v2.2 random access. Never convert a whole archive to a buffer.
const utf16=new TextDecoder('utf-16le'),ascii=new TextDecoder()
function offset(v,i){
 const n=v.getBigUint64(i,true)
 if(n===0xffffffffffffffffn)return -1
 if(n>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Invalid 64-bit archive location.')
 return Number(n)
}
async function chunk(file,start,len){
 if(!Number.isSafeInteger(start)||start<0||len<0||start+len>file.size||len>32*1024*1024)throw Error('Archive entry outside file bounds.')
 let b=await file.slice(start,start+len).arrayBuffer()
 if(b.byteLength!==len)throw Error('Incomplete archive read.')
 return new DataView(b)
}
export async function scan(file,accept,update=()=>{}){
 let head=await chunk(file,0,792)
 if(ascii.decode(new Uint8Array(head.buffer,0,18))!=='Resource File V2.2')throw Error('Select a Resource File V2.2 RDA archive.')
 let pos=offset(head,784),seen=new Set(),entries=0,skipped=0
 while(pos>0&&pos!==file.size){
  if(seen.has(pos)||seen.size>50000||pos<792)throw Error('Invalid archive directory.')
  seen.add(pos)
  let block=await chunk(file,pos,32),flags=block.getUint32(0,true),count=block.getUint32(4,true),packed=offset(block,8),size=offset(block,16)
  if(flags||packed!==size||size!==count*560){skipped+=count}
  else{
   if(size>pos||entries+count>2000000)throw Error('Invalid archive index size.')
   for(let i=0;i<count;i+=1024){
    let group=Math.min(1024,count-i),v=await chunk(file,pos-size+i*560,group*560)
    for(let j=0;j<group;j++){
     let a=j*560,len=0
     while(len<520&&v.getUint16(a+len,true))len+=2
     const path=utf16.decode(new Uint8Array(v.buffer,a,len)).replaceAll('\\','/').toLowerCase()
     const start=offset(v,a+520),bytes=offset(v,a+528)
     if(start<0||bytes<=0||start+bytes>file.size||bytes!==offset(v,a+536)){skipped++;continue}
     accept({path,file,start,bytes})
    }
    entries+=group;update({entries,skipped})
   }
  }
  pos=offset(block,24)
 }
 return {entries,skipped}
}
export function targets(B){
 const byPath=new Map()
 for(const d of Object.values(B)){
  if(!d.iconPath)continue
  const key=d.iconPath.toLowerCase().replaceAll('\\','/').replace(/\.png$/,'')
  let candidates=[]
  for(let prefix of (key.includes("/fhd/")?["4k","fhd"]:["fhd"])){
   const base=key.replace('/fhd/','/'+prefix+'/')
   for(let suffix of ['_0.dds','.dds','_128_0.dds','_256_0.dds','_512_0.dds','.png'])candidates.push(base+suffix)
  }
  candidates.forEach((path,rank)=>{
   if(!byPath.has(path))byPath.set(path,{key,rank,ids:[]})
   byPath.get(path).ids.push(d.id)
  })
 }
 return byPath
}
export async function findIcons(files,B,notify=()=>{}){
 const paths=targets(B),found=new Map()
 let total=0,skipped=0
 for(const f of Array.from(files).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}))){
  const stats=await scan(f,entry=>{
   const match=paths.get(entry.path)
   if(!match)return
   const prev=found.get(match.key)
   if(!prev||prev.rank>=match.rank)found.set(match.key,{...match,...entry})
  },v=>notify(total+v.entries,found.size))
  total+=stats.entries;skipped+=stats.skipped
 }
 return {found,total,skipped}
}
export async function decoder(binary){
 const {instance:{exports:wasm}}=await WebAssembly.instantiate(binary)
 return async function decode(entry){
  const {file,start,bytes}=entry
  if(bytes<128)throw Error('Missing DDS header.')
  let v=await chunk(file,start,Math.min(148,bytes))
  if(v.getUint32(0,true)!==0x20534444||v.getUint32(4,true)!==124)throw Error('Invalid DDS file.')
  let width=v.getUint32(16,true),height=v.getUint32(12,true)
  if(!width||!height||width>4096||height>4096)throw Error('Invalid icon dimensions.')
  let code=ascii.decode(new Uint8Array(v.buffer,84,4)),dx=code==='DX10'?v.getUint32(128,true):0
  let type=({DXT1:1,DXT3:2,DXT5:3})[code]||({70:1,71:1,72:1,73:2,74:2,75:2,76:3,77:3,78:3,97:7,98:7,99:7})[dx]
  const header=code==='DX10'?148:128
  if(!type)throw Error('Unsupported DDS format '+(dx||code))
  let w=Math.ceil(width/4)*4,h=Math.ceil(height/4)*4,n=w*h*(type===1?.5:1)
  if(header+n>bytes)throw Error('Incomplete DDS image.')
  const source=Number(wasm.__heap_base.value),dest=source+n,end=dest+w*h*4
  if(end>wasm.memory.buffer.byteLength)wasm.memory.grow(Math.ceil((end-wasm.memory.buffer.byteLength)/65536))
  const data=await chunk(file,start+header,n)
  new Uint8Array(wasm.memory.buffer,source,n).set(new Uint8Array(data.buffer))
  wasm.decode(source,dest,w,h,type)
  const pixels=new Uint8ClampedArray(wasm.memory.buffer,dest,w*h*4)
  if(w===width)return {width,height,pixels:pixels.slice(0,width*height*4)}
  let cut=new Uint8ClampedArray(width*height*4)
  for(let i=0;i<height;i++)cut.set(pixels.subarray(i*w*4,(i*w+width)*4),i*width*4)
  return {width,height,pixels:cut}
 }
}
export async function toBlob(entry,decode){
 let canvas
 if(entry.path.endsWith('.png')){
  const slice=entry.file.slice(entry.start,entry.start+entry.bytes,'image/png')
  canvas=await createImageBitmap(slice)
 }else{
  const decoded=await decode(entry)
  canvas=document.createElement('canvas')
  canvas.width=decoded.width;canvas.height=decoded.height
  canvas.getContext('2d').putImageData(new ImageData(decoded.pixels,decoded.width,decoded.height),0,0)
 }
 const {width,height}=canvas
 const scale=Math.min(1,192/Math.max(width,height))
 const out=document.createElement('canvas')
 out.width=Math.max(1,Math.round(width*scale));out.height=Math.max(1,Math.round(height*scale))
 const ctx=out.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(canvas,0,0,out.width,out.height)
 canvas.close?.()
 return new Promise((ok,fail)=>out.toBlob(b=>b?ok(b):fail(Error('Could not encode icon.')),'image/png'))
}
