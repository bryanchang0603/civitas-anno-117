import {stageLabels} from './stage-labels.mjs'
import {iconLabels} from './icon-labels.mjs'
import {guideLabels} from './guide-labels.mjs'
const languages={en:'English',de:'Deutsch',fr:'Français',es:'Español',it:'Italiano','pt-BR':'Português (BR)',pl:'Polski',ru:'Русский',ja:'日本語',ko:'한국어','zh-CN':'简体中文','zh-TW':'繁體中文'}
const picker=document.querySelector('#language')
for(const [id,name] of Object.entries(languages))picker.add(new Option(name,id))
export let locale='en'
let data,ui={}
const key='civitas.locale'
async function load(id){
 const r=await fetch('locale/'+id+'.json')
 if(!r.ok)throw Error('Language unavailable')
 const next=await r.json()
 data=next;ui={...next.ui,...stageLabels(id),...iconLabels(id),...guideLabels(id)}
 document.documentElement.lang=picker.value=locale=id
}
let saved
try{saved=localStorage.getItem(key)}catch{}
try{await load(Object.hasOwn(languages,saved)?saved:'en')}catch{await load('en')}
export const tr=s=>Object.hasOwn(ui,s)?ui[s]:Object.hasOwn(data.terms,s)?data.terms[s]:s
export const display=d=>data.names[d.id]||d.name
export const level=d=>data.levels[d.id]||display(d)
const attributes=['title','aria-label','placeholder']
const original=new WeakMap()
function rewrite(node,field,value,write){
 const tracked=original.get(node)||{}
 if(!tracked[field]||tracked[field].out!==value)tracked[field]={src:value}
 const {src}=tracked[field],key=src.trim()
 let translated=tr(key)
 if(translated===key){
  const m=key.match(/^(.*) (\([A-Z](?:trl [ZY])?\))$/)
  if(m)translated=tr(m[1])+' '+m[2]
 }
 const out=key&&translated!==key?src.replace(key,()=>translated):src
 tracked[field].out=out;original.set(node,tracked)
 if(value!==out)write(out)
}
// Only translate complete UI strings. User text, values and layout keys are never rewritten.
function localize(node){
 if(node.nodeType===3){
  if(node.data.trim()&&!node.parentElement?.closest('#project,#language,script,style,[translate=no]'))rewrite(node,'text',node.data,x=>node.data=x)
  return
 }
 if(node.nodeType!==1)return
 for(const key of attributes)if(node.hasAttribute(key))rewrite(node,key,node.getAttribute(key),x=>node.setAttribute(key,x))
 if(node.matches('#project,#language,script,style,[translate=no]'))return
 for(const child of node.childNodes)localize(child)
}
export function translateUI(change){
 localize(document.body)
 new MutationObserver(records=>{
  for(const r of records)for(const child of r.addedNodes)if(child.isConnected)localize(child)
 }).observe(document.body,{subtree:true,childList:true})
 picker.onchange=async()=>{
  picker.disabled=true
  try{
   await load(picker.value)
   try{localStorage.setItem(key,locale)}catch{}
   change();localize(document.body)
  }catch(e){picker.value=locale;console.error(e)}
  finally{picker.disabled=false;picker.blur()}
 }
}
