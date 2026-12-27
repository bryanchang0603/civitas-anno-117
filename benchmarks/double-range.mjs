// Diagnostic only, loaded explicitly with node --import. Use with the archived
// checkout. Scale final layer limits including overrides, research and penalties.
// Leave d.range alone so grid sizing and roster selection stay unchanged.
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
registerHooks({
 load(url,context,next){
  const result=next(url,context)
  if(!url.endsWith('/client/engine.mjs'))return result
  const src=result.source.toString(),target='return [...groups.values()]'
  assert.equal(src.split(target).length,2)
  return {...result,source:src.replace(target,target+'.map(layer=>({...layer,r:2*layer.r}))')}
 }
})
