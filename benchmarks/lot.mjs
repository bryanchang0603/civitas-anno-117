// Always size cases from the effects that can actually target this class.
// Street budgets and Euclidean radii have different units. The optional
// "range" stress test uses the larger numeric limit, including street effects.
import {eligible} from '../client/search/effects.mjs'
import {layers} from '../client/engine.mjs'

export function testLot(B,region,home,tech=[],mode='radius'){
 if(mode==='legacy')return {width:36,height:28}
 if(!['radius','range'].includes(mode))throw Error('Unknown test scale')
 let maximum=0
 for(const {d} of eligible(B,region,home,tech)){
  for(const layer of layers(d,tech)){
   if(layer.road&&mode==='radius')continue
   if(layer.fx.some(f=>f.targets.includes(home)))maximum=Math.max(maximum,layer.r)
  }
 }
 if(!maximum)throw Error('Missing effect radius')
 const side=Math.max(8,Math.ceil(maximum*1.5))
 return {width:side,height:side}
}
