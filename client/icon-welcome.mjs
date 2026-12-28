// The preference belongs to this browser, never to a layout or a game file.
const choiceKey='civitas.iconWelcome.v1'
export function shouldOfferIcons(images,storage){
 for(const id of images.keys())if(id!=='logo')return false
 try{return (storage??localStorage).getItem(choiceKey)!=='done'}catch{return true}
}
export function rememberIconChoice(storage){
 try{(storage??localStorage).setItem(choiceKey,'done')}catch{}
}

// English keys are translated by the same observer as the rest of the planner.
export function offerGameIcons({images,icon,tr,read,tell,guide='guide.html'}){
 if(!shouldOfferIcons(images)||document.querySelector('dialog[open]'))return
 const dialog=document.createElement('dialog')
 dialog.id='iconWelcome'
 dialog.setAttribute('aria-labelledby','welcomeTitle')
 dialog.setAttribute('aria-describedby','welcomeInfo welcomePrivacy')
 dialog.innerHTML=`
  <div class="welcomeBar">
   ${icon('landmark')}<strong>Civitas</strong>
   <button type="button" aria-label="Close">${icon('x')}</button>
  </div>
  <div class="welcomeBody">
   <h2 id="welcomeTitle">Use Anno 117 icons?</h2>
   <p id="welcomeInfo">Choose ui.rda from your game folder to see building and population icons in the planner.</p>
   <div class="welcomePath" translate="no">
    ${icon('file-plus-2')}<div>Anno 117 - Pax Romana<wbr> / maindata / <strong>ui.rda</strong></div>
   </div>
   <p id="welcomePrivacy">Civitas reads the file on this device. Nothing is uploaded.</p>
   <input type="file" accept=".rda" hidden>
   <div id="welcomeStatus" role="status" aria-live="polite"></div>
   <button type="button" class="active full" autofocus>${icon('file-plus-2')}<span>Choose ui.rda</span></button>
   <button type="button" class="full welcomeSkip">No thanks, use text labels</button>
   <p class="welcomeLater">You can add icons later from Game icons.</p>
   <a href="guide.html" data-guide>Try the warehouse example</a>
  </div>`
 dialog.querySelector('[data-guide]').href=guide
 const [close,choose,skip]=dialog.querySelectorAll('button')
 const input=dialog.querySelector('input'),status=dialog.querySelector('#welcomeStatus')
 // Keep the language picker usable while the modal makes the header inert.
 const language=document.querySelector('#language'),slot=document.createComment('language')
 language.replaceWith(slot)
 close.before(language)
 dialog.onclose=()=>{
  rememberIconChoice()
  slot.replaceWith(language)
  dialog.remove()
 }
 close.onclick=skip.onclick=()=>dialog.close()
 choose.onclick=()=>input.click()
 input.onchange=async()=>{
  const file=input.files[0]
  input.value=''
  if(!file||choose.disabled)return
  choose.disabled=true
  skip.textContent=tr('Continue in the background')
  status.classList.remove('warning')
  let imported=false
  try{
   imported=/\.rda$/i.test(file.name)&&await read(file)
  }catch{
   // Leave the picker usable if the OS revokes access to the file.
  }finally{
   choose.disabled=false
   skip.textContent=tr('No thanks, use text labels')
  }
  if(!dialog.open){
   if(!imported)tell('Open Game icons to view the import result.')
  }else if(imported)dialog.close()
  else{
   status.textContent=tr('No icons imported. Choose ui.rda from the maindata folder or continue with labels.')
   status.classList.add('warning')
  }
 }
 document.body.append(dialog)
 dialog.showModal()
}
