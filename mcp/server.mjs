import {stageNames,maxStages,maxRounds} from '../client/stage-settings.mjs'
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {z} from 'zod'
import {buildings,technologies,province,layout,goals,sampleFor,validate,evaluate,settings,generate} from './model.mjs'

const server=new McpServer({name:'civitas-anno-117',version:'0.2.0'})
function register(name,description,inputSchema,run){
  server.registerTool(name,{description,inputSchema,
    annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}},
  async (args,extra)=>{
    try{
      const result=await run(args,extra.signal)
      const text=JSON.stringify(result)
      if(Buffer.byteLength(text)>768*1024)throw Error('Output too large. Reduce page size or turn off per-home details.')
      return {content:[{type:'text',text}],structuredContent:result}
    }catch(error){
      return {isError:true,content:[{type:'text',text:error.message.slice(0,800)}]}
    }
  })
}
register('list_buildings','Search or page through the catalog. IDs are the game GUIDs. Set full=true for effects and targets.',{
  region:province.optional(),query:z.string().max(100).optional(),ids:z.array(z.int().positive()).max(50).optional(),
  offset:z.int().nonnegative().default(0),limit:z.int().min(1).max(50).default(20),full:z.boolean().default(false)
},({region,ids,query='',offset,limit,full})=>{
  const rows=Object.values(buildings).filter(d=>(!region||d.regions.includes(region))&&(!ids||ids.includes(d.id))&&
    [d.id,d.name,d.category,d.group,d.catalog?.product].join(' ').toLowerCase().includes(query.toLowerCase()))
  return {total:rows.length,buildings:rows.slice(offset,offset+limit).map(d=>full?d:{
    id:d.id,name:d.name,regions:d.regions,group:d.group,w:d.w,h:d.h,scope:d.scope,range:d.range})}
})
register('list_research','List research keys and affected building IDs for layout.tech.',{region:province.optional()},({region})=>({
  research:Object.values(technologies).map(t=>({name:t.name,description:t.desc,
    ids:t.buildings.filter(id=>!region||buildings[id].regions.includes(region))})).filter(t=>t.ids.length)
}))
register('example_layout','Return a ready-to-edit example as a layout object.',{
  region:z.enum(['Roman','Celtic']).default('Roman')
},({region})=>({layout:sampleFor(region)}))
register('validate_layout','Check province, footprints, roads, storage routes, water, residence upgrades, permits, research and drainage. Check checks.passed separately from validGeometry.',{layout},
  args=>validate({buildRules:true,...args.layout}))
register('analyze_layout','Default coverage excludes flooded or roadless sources and homes. Set layout.operational=false for potential reach. Counts negative effects too. Set detail=true for source distances and unmet goals.',
  {layout,required:goals,detail:z.boolean().default(false),paths:z.boolean().default(false)},args=>evaluate({buildRules:true,...args.layout},args.required,args.detail||args.paths,args.paths))
register('optimize_layout','Generate a district or improve a feasible current layout with alns or pipeline. A pipeline feeds its best validated plan into each successive stage and round. home is the highest allowed residence GUID. Lower tiers are allowed by default. Set exactTier to require a single class. required contains mandatory building types, or [] for automatic selection. Set requireBoosts false to score optional bonuses without demanding all priorities. Use excluded for hard bans, excludeNegative for penalty-only sources and allowOptional to mix in beneficial types. Pass tech names at the top level. tolerance is the maximum percentage of people allowed to miss any required type. Priorities use Belief for faith, Money for revenue and Labor for workforce. Health, FireSafety and Happiness must each sum to more than zero across the district unless in allowNegative.',{
  compactRoads:z.boolean().default(false).describe('Remove redundant streets and fill safe gaps after the search. Skipped for moveOnly.'),
  budgetSeconds:z.int().min(0).max(300).default(0).describe('Total search time, checked between proposals. Zero runs the selected method’s quick pass plus extraTrials.'),
  extraTrials:z.int().min(0).max(10000).default(0).describe('Reproducible extra attempts after the quick pass. Do not combine with a positive time budget.'),
  strategy:z.enum(['refine','moveOnly','templates','research','frontier','alns','pipeline']).default('refine').describe('Original, locked, templates, Research, Pareto frontier, ALNS or a pipeline. Standalone frontier uses population and income. Pipelines retain the chosen objective.'),
  stages:z.array(z.enum(stageNames)).min(1).max(maxStages).optional().describe('Required with pipeline. Ordered stages, for example research, alns, frontier, alns. Repeats are allowed.'),
  rounds:z.int().min(1).max(maxRounds).optional().describe('Repeat a pipeline with the best result so far. Defaults to one. The time budget is shared.'),
  terrain:z.enum(['dry','marsh','border']).optional().describe('New frontier, ALNS or pipeline layouts. Defaults to dry. Albion marsh or border requires Marsh Drainage in tech and places shoreline gates.'),
  minPopulation:z.int().nonnegative().optional().describe('Frontier only. Select the highest-income point meeting this population floor. Does not change the search.'),
  seed:z.int().min(1).max(2147483646).optional().describe('Research, frontier, ALNS or pipeline. Private random stream, default 117.'),
  current:layout.optional().describe('ALNS or pipeline. Improve this connected layout using its terrain, coverage and technology.'),
  objective:settings.optional().describe('Required unless current has an objective. An explicit objective overrides the saved one.'),
  tech:layout.shape.tech,coverage:layout.shape.coverage,roadCost:layout.shape.roadCost,
  road:z.enum(['Dirt Road','Paved Road','Marble Road']).optional().describe('New streets use this material. Defaults to the first current road or paved roads.')
},generate)
register('compare_layouts','Evaluate 2–8 alternative layouts against one objective. Returns scores and deltas from the first in input order.',
  {layouts:z.array(layout).min(2).max(8),required:goals},({layouts,required})=>{
    const results=layouts.map(p=>evaluate({buildRules:true,...p},required))
    return {candidates:results.map((r,index)=>({index,homes:r.homes,matched:r.matched,dryMatched:r.dryMatched,
      fraction:r.fraction,deltaMatched:r.matched-results[0].matched,deltaFraction:r.fraction-results[0].fraction,
      ...(r.objectiveScore?{objectiveScore:r.objectiveScore}:{}),checks:r.checks,operationalMatched:r.operationalMatched,deltaOperational:r.operationalMatched-results[0].operationalMatched,
      operational:r.operational,roadCost:r.roadCost,isolated:r.isolatedItems.length,flooded:r.floodedItems.length}))}
  })
await server.connect(new StdioServerTransport())
