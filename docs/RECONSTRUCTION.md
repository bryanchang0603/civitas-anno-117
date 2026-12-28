# Rebuilding districts and checking building requirements

## Using the planner

**Optimizer order** starts with Research followed by ALNS for new installations. Drag rows or use the up and down buttons. Add stages with **+** and remove them with **×**. New stages go before a final ALNS by default. Place ALNS anywhere or add it again after a different optimizer. The browser remembers your order and round count locally.

**Generate layout** starts from a new lot. **Improve current layout** starts from your saved optimizer plan. A saved plan keeps its lot, priority order, coverage model, research, city status and drainage. Reconstruction uses the selected budget and the settings in **Building requirements**. Review the proposed buildings, removals and totals before pressing Apply. A saved plan with isolated roads or irreparable infrastructure can fail the starting check.

Expand **Building requirements** in the map inspector. Select an issue to center the affected building. A red outline indicates a failed check and a blue line shows an automatically routed water connection. Select a home to see the points it needed to reach its present class. The current standard provides information about the next upgrade. A home can already be valid when it has yet to qualify for the next level.

## Feedback between stages

The [pipeline](../client/pipeline.mjs) rechecks the full district and compares results in the requested priority order. On a tie it prefers fewer sources and finally fewer road tiles. Each stage receives the retained layout. Original uses its neighborhood moves, Research seeds its simulated annealing walk, Pareto seeds its archive, and ALNS starts rebuilding immediately. A new round takes the winner of the previous one and gives each randomized search a new seed. If a stage fails to improve the score the previous layout survives. A better first priority may cost income or labor. Check all three columns and the class balances in the results.

A timed run divides the remaining time among the remaining stages, up to eight per round and four rounds. Finalizing a candidate and cleanup can run past a short deadline. Quick baseline uses each stage’s normal attempt count. A two-stage sequence repeated twice normally gets four quick passes. Stopping keeps completed work and skips future stages. In a combined search the frontier explores population and income under the same coverage requirements as every other stage. The chart is offered when the selected winner is on that frontier. Leave Pareto as the only stage for its independent income and population mode.

## Residence ceilings

The selected class caps the district. The solver also considers every strictly lower class in that province, including lower tiers on other branches. When rebuilding a saved district you can change the ceiling within its province. Clear **Allow lower-tier homes** to require the selected class on every residential plot.

The [assignment step](../client/search/assignment.mjs) computes reach once per proposed road network and reuses it for homes with the same incoming effect layers. It checks each class against its own upgrade chain, effects and workforce rate, then ranks eligible choices using the requested objectives. If a district balance is too low, it tries a different class before dropping a plot. Road cleanup prices vacant plots against the actual street and aqueduct network. Each accepted result is checked again using the placed homes.

The class assignment and the neighborhood search are heuristics. A more flexible search can follow a different sequence of moves and finish below an exact-class run. To keep a strong single-class result, apply it, enable lower tiers and use **Improve current layout**. With unchanged goals, a feasible incumbent remains available while the solver explores alternatives.

Run `node benchmarks/residence-ceilings.mjs` for paired 64-attempt ALNS searches or add `both --hearth` for the required Bardic Hearth cases. The benchmark checks JSON replay, residence eligibility, district totals, infrastructure and road connectivity. The lots are synthetic and city level is zero. Timing depends on hardware.

## How reconstruction works

New plans try combinations of street grids, building-first arrangements and larger blocks. The quick run normally spends 24 of 64 attempts looking for a starting layout, continuing if necessary. Timed runs normally devote 35% to this step. A feasible saved district can start reconstruction immediately. An old district may first need warehouses, channels or upgrade services. Those repairs can consume space, move or remove facilities and reduce the number of homes. A new start must meet the same checks as subsequent candidates.

| Method | What it can change | Limits |
| --- | --- | --- |
| [Binary integer program](../client/alns/integer.mjs) | A connected pocket of up to 120 free tiles and optionally one neighboring home. Each 3 × 3 position has a binary choice. Each tile can belong to at most one home. | Branch-and-bound uses overlapping placements and tile residues as upper bounds. Flood searches reject unreachable frontage. The search has a node budget and uses road length to break ties. |
| [Dynamic programming](../client/alns/strips.mjs) | Horizontal or vertical strips 3, 6, 9 or 12 tiles deep. It packs rows between side streets, then chooses successive street positions. | It estimates delivery distances from the retained street. Cross-links can change the actual score. The entire lot is scored again. |
| [Road and building repair](../client/alns/network.mjs) | Shift a facility to open a pocket, or lift local homes and roads, reconnect components and fill accessible plots. | Candidate sites and routes are bounded. A repair can fail even when another feasible arrangement exists. |
| [Facility changes](../client/alns/facilities.mjs) | Insert or move a factory or service, exchange a weak facility, or remove it and refill its plot. A single move can relocate a provider and add another type on its old plot. | Estimates use distinct effects, displaced households and the selected metric. Workforce estimates use class factors and added jobs. Final ranking uses gross workforce. Depot access, water, upgrades and safety are rechecked. |

The [controller](../client/alns/solver.mjs) tries each operator once when the budget permits. Subsequent draws are proportional to the learned weights. Each update keeps 85% of the previous weight and 15% of a reward of 6 for a new best, 1 for a better working layout or 0.2 otherwise. Simulated annealing sometimes keeps a feasible temporary loss using the first differing priority. Every twelve repair attempts the search returns to the best known plan. The final choice follows the requested ordering with street count as a last tie-breaker. The optional cleanup can add another improvement after the operator statistics are recorded.

## Checks and assumptions

**Transport.** A production site must reach a warehouse along continuous roads. A single multi-source shortest-path calculation uses the selected road cost setting. The common working limit is 30 dirt-road equivalents with building overrides in [the rules catalog](../client/rules/catalog.mjs). Some Egyptian ranges are estimated from comparable plants. Egyptian granaries and the channel sump have separate roles. The planner assumes local warehouses supply all input goods and omits cart queues, dock deliveries, direct factory-to-factory transport and inventory changes. This is a conservative district policy.

**Water.** On an optimizer lot, an edge tile can serve as an upstream water inlet. Each aqueduct must physically reach a cistern. Paths run through free ground and can cross a perpendicular road in a straight line. They cannot turn on a road, share an occupied cell with a house, or merge independent feeds. A Forum, Baths or Amphitheatre must be within road reach of a supplied cistern. The model budgets 100 units per feed, 10 per cistern and 15, 25 or 50 for those consumers respectively. It applies the same provisional budget to Egyptian aqueducts. Switch off edge supply to require an on-map source or Noria. An Egyptian channel sump requires a separate Water Basin and connected channel. Albion drainage keeps its own rules.

**Upgrades.** Ordinary goods are assumed supplied. For every earlier tier on the home’s own development branch, distinct service products must meet that tier’s public-service and wonder thresholds. To reach a Plebeian requires 1 public point at Libertus. To reach Eques also requires 3 at Plebeian. To reach Patrician additionally requires 7 public points and 4 wonder points at Eques. Smith and Mercator, and Potter and Scribe, each have their own service lists. Repeated providers of the same product count once per step. The uncovered percentage applies to objective coverage only. A home that cannot reach its tier is excluded from operational population and is never accepted in an optimized result.

**Island conditions.** Enter the remaining shrine permits for the lot to enforce a shared limit. A blank value leaves the quota unknown. The planner also checks for duplicate governor villas, amphitheatres and hippodromes. Automatic selection normally skips sites requiring mapped deposits, rivers, coast, fields, fertility or open ground where those requirements are known. The option to assume special sites lets them enter the search. Check the physical island for slopes, sources, permits, available fields, research unlocks and supply. The planner cannot certify these from a rectangle. It models neither workforce self-sufficiency nor global optimality.

## 规划与重建

“优化顺序”默认先运行研究版，再运行 ALNS。拖动或点击箭头可调整顺序，使用加号和叉号可增减阶段。每轮最多八个阶段，最多四轮，所有轮次共用搜索时限。快速基准则按每个阶段的默认尝试次数分别运行。每一阶段接收当前最佳可行布局，下一轮也从上轮最佳布局继续。各阶段按照同一优先级比较，若某项优先级更高，其改善可能伴随其他指标下降。

已有优化目标的布局可点击“优化当前布局”。ALNS 会估算新增覆盖与被替换住宅的损益，尝试迁移、增减或替换生产和公共服务设施，再检查仓库、供水、升级和安全条件。面板同时显示总劳动力、岗位需求和各阶层的缺口。系统保留原来的地块、优先级、科技与地形，允许在同一行省调整最高住宅阶层，并按本次预算检查仓库、供水和升级条件。算法会尝试拆掉一座住所打开封闭空间，用动态规划重新布置长条地带，或一起调整道路和周围建筑。每个候选方案都要重新计算整块地的覆盖和安全总值。预览会列出移除的设施，点击“应用布局”后才会替换原图。

展开地图中的“建筑条件”可查看未满足的项目。蓝线表示规划的供水路线，默认可从地块边缘向蓄水池供水，公共集会广场和浴场还须在有效蓄水池的道路范围内。埃及集水坑需要独立的引水渠和水池。普通商品按供应充足计算，住所按实际晋升路线逐级检查公共服务与奇观分数，同一需求只算一次。未覆盖比例不能豁免升级要求。神龛许可留空表示数量未知，水源高差、农田、特殊地形、岛屿供给与实际解锁条件仍需在游戏内核实。

## Evidence

The [developer explanation of needs](https://www.anno-union.com/devblog-fulfil-needs-your-way/) and [getting started guide](https://www.anno-union.com/getting-started-in-anno-117-pax-romana/) describe the category and logistics rules. [In-game adviser text](https://anno117.tools/guide/advisors-help) describes water and warehouse connections. [Noria](https://anno117.tools/buildings/noria), [Water Basin](https://anno117.tools/buildings/water-basin) and [Granary](https://anno117.tools/buildings/granary) distinguish Egyptian infrastructure.

The service weights and upgrade links use the [existing calculator snapshot](../NOTICE.md). The thresholds were cross-checked against the [Ascension Helper data](https://github.com/Johnende/anno117-aufstiegshelfer/blob/db9d34c4a64a65102fc8bdf36c8ccac0869c640f/data/tiers.js) and [extracted economy data](https://github.com/MaissaRemi/anno117-designer/blob/0c1df71bcc3abc90db08d939a5a0cb45cb13de71/src/data/economy.generated.json). Transport ranges, water costs and permit types also draw on [public game-data notes](https://github.com/MaissaRemi/anno117-designer/blob/0c1df71bcc3abc90db08d939a5a0cb45cb13de71/.claude/GAME_MECHANICS.md). These references describe particular game versions. The lot boundary assumption, routing heuristics and search budgets are Civitas choices.
