// Virtual large file: an original 4x4 BC7 block and one directory entry, no game assets.
export function fixture(){
 const end=Math.round(9.06*1024**3),header=new Uint8Array(792),table=new Uint8Array(560),block=new Uint8Array(32),image=new Uint8Array(164)
 const view=b=>new DataView(b.buffer),put=(b,offset,n)=>view(b).setBigUint64(offset,BigInt(n),true)
 header.set(new TextEncoder().encode('Resource File V2.2'))
 put(header,784,end-32)
 view(block).setUint32(4,1,true)
 put(block,8,560);put(block,16,560);put(block,24,end)
 Array.from('data/ui/4k/base/icon_content/production_goods/icon_3d_bread_goods_0.dds').forEach((c,i)=>view(table).setUint16(i*2,c.charCodeAt(0),true))
 put(table,520,end-1024);put(table,528,image.length);put(table,536,image.length)
 image.set(new TextEncoder().encode('DDS '))
 for(let [i,n] of [[4,124],[12,4],[16,4],[128,99]])view(image).setUint32(i,n,true)
 image.set(new TextEncoder().encode('DX10'),84)
 image.fill(255,148);image[148]=192
 const pieces=new Map([[0,header],[end-32,block],[end-592,table],[end-1024,image]])
 let bytes=0
 return {name:'ui.rda',size:end,get bytes(){return bytes},slice(start,stop){
  for(let [base,b] of pieces)if(start>=base&&stop<=base+b.length){bytes+=stop-start;return new Blob([b.subarray(start-base,stop-base)])}
  throw Error('Read outside expected regions')
 }}
}
