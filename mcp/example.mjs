// An optimizer can replace this small candidate generator and keep the same MCP calls.
import {fileURLToPath} from 'node:url'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'

const client=new Client({name:'bakery-comparison',version:'1.0.0'})
const server=fileURLToPath(new URL('./server.mjs',import.meta.url))
await client.connect(new StdioClientTransport({command:process.execPath,args:[server]}))
try{
 const layouts=[32,18,7].map(x=>({
   name:'Bakery x='+x,region:'Roman',coverage:'radius',scopeVersion:2,tech:[],roads:Object.fromEntries(Array.from({length:41},(_,i)=>[(i-8)+',-1','Dirt Road'])),
   items:[{id:3087,x:0,y:0},{id:3141,x:-8,y:0},{id:3174,x,y:0}]
 }))
 const result=await client.callTool({name:'compare_layouts',arguments:{layouts,required:[3174]}})
 if(result.isError)throw Error(result.content[0].text)
 const {candidates}=result.structuredContent
 console.table(candidates.map(c=>({placement:layouts[c.index].name,homes:c.homes,matched:c.matched,isolated:c.isolated})))
 const best=candidates.reduce((a,b)=>b.matched>a.matched?b:a)
 console.log('Best road-accessible coverage in this set:',layouts[best.index].name)
}finally{await client.close()}
