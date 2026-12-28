import {createServer} from 'node:http'
import {readFile,readdir} from 'node:fs/promises'
import {extname,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../client/',import.meta.url))
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.woff2':'font/woff2','.txt':'text/plain','.png':'image/png','.xml':'application/xml'}
const files=new Map()
for(const entry of await readdir(root,{recursive:true,withFileTypes:true})){
 if(!entry.isFile()||!types[extname(entry.name)]) continue
 const dir=entry.parentPath.slice(root.length).split(sep).filter(Boolean)
 const key=[...dir,entry.name].join('/')
 files.set('/'+key,root+key)
}
const port=Number(process.env.PORT || (process.argv.includes('--port') ? process.argv[process.argv.indexOf('--port')+1] : 4173))
createServer(async(req,res)=>{
 const path=req.url.split('?')[0]
 const file=files.get(path==='/'?'/index.html':path)
 if(!file||!['HEAD','GET'].includes(req.method))return res.writeHead(404).end()
 try{
  const data=await readFile(file)
  res.writeHead(200,{'Content-Type':types[extname(file)],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'})
  res.end(req.method==='HEAD'?undefined:data)
 }catch{res.writeHead(500).end()}
}).listen(port,'127.0.0.1',()=>console.log('Civitas http://127.0.0.1:'+port))
