// Fixed before tuning. Each row compares identical objectives and catalog data.
const homes=[3087,3141,3142,3145,6414,6471,6472,6475,6514,149684,150584,150585,150586,150587]
export const cases=[
 ...homes.map((home,i)=>[home,...[[24,20,'radius'],[36,28,'road'],[52,40,'connected']][i%3]]),
 [3142,36,28,'radius',{required:[3174,3527],priorities:['Knowledge','Belief','Money','Labor']}],
 [3087,36,28,'radius',{required:[3174,3187,3199,4831]}],
 [6414,40,32,'road',{required:[5570],tolerance:0}],
 [150584,48,36,'radius',{priorities:['Money','Labor']}],
 [3087,32,24,'connected',{required:[3174,3187],allowNegative:['FireSafety'],tolerance:0}],
 [3087,96,96,'radius']
].map(([home,width,height,coverage,options={}])=>({
 objective:{safetyScope:'home',region:home<6000?'Roman':home<10000?'Celtic':'Egyptian',home,width,height,...options},coverage
}))
