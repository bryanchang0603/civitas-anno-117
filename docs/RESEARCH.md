# Flexible roads experiment

In **Optimize**, keep **Research · Flexible roads** as the only stage and set Rounds to 1 or set `strategy` to `research` in [MCP](MCP.md#optimize_layout). The starting geometry is a blank rectangular lot. The solver can change the position, orientation and number of buildings, subject to the selected requirements. No road tile is fixed in advance. The preview reports the size of the provisional network and the size of the network kept for that same layout.

## What is independent?

**Original** is available independently. Its [search](../client/optimizer.mjs) and [candidate generator](../client/search/candidates.mjs) retain the decisions from [7c3b28a](https://github.com/bryanchang0603/civitas-anno-117/commit/7c3b28a8aebc9409591c4dda2d3810fa674d68d4). The [research search](../client/research/solver.mjs) has its own proposal generator, random stream and best layout. In standalone mode neither method consumes layouts or search state from the other. An explicit [pipeline](RECONSTRUCTION.md) can pass a validated layout between stages. Random streams and search state stay separate.

Both methods use the same catalog, eligibility rules, household checks, safe-home retention, coverage engine and ranking. This keeps the interpretation of an objective constant. [Regression tests](../mcp/research.test.mjs) check the original files against stored digests after reversing only the import and expression for the new shared city-level input and replay a fixed search before and after a research run. The [comparison runner](../benchmarks/independent.mjs) runs each optimizer in a separate process, then validates and scores returned layouts in the parent.

## Which algorithms are reused?

**Selecting and placing buildings.** [Chvátal's weighted set cover heuristic](https://www.jstor.org/stable/3689577) motivates choosing facilities by unmet needs helped per unit of land. The [Civitas adaptation](../client/research/proposals.mjs) begins with the required types, considers safety support and estimates benefit using footprint and range. Automatic selection can also add or replace facilities with useful effects. A first estimate assumes overlap, so every proposed layout still needs a spatial check. Residences start in staggered or straight bands, and later proposals can move a line of homes, rotate or relocate a facility, repack residences or fill a gap.

**Finding a feasible network.** For each proposal the [network builder](../client/research/network.mjs) marks every vacant tile as a potential road and groups tiles sharing an edge. It chooses the largest group touching every facility and drops residences without frontage on that group. If no such group or no reachable home exists, the proposal fails. The planner then evaluates the actual effect scopes, technology, positive and negative effects, household limits and uncovered population. A home next to a street may still be too far from a required building.

**Exploring alternatives.** The code uses the iterator and geometric cooling from [@joaker/simulated-annealing 2.1.0](https://github.com/joaker/simulated-annealing), with [unmodified modules and license](../client/research/vendor/). The acceptance hook uses a private seeded random stream and the [simulated annealing](https://doi.org/10.1126/science.220.4598.671) rule. A proposal losing L units of the first objective can be accepted with probability exp(−L/T). Each attempt multiplies temperature T by 0.975. The best feasible result is always recorded using the complete ordered objectives.

Five initial attempts try fresh placements. Later steps periodically propose a fresh layout and restart the walk after each 192-attempt interval, sometimes from the research solver's own best result. Seed 117 is the default. For repeatable comparisons use a fixed number of attempts and the same catalog revision.

**Pruning the winning layout.** Preserving connectivity alone could remove a shortcut and put a market out of range. Civitas first retains a shortest route for every active street effect, including penalties. It then adapts the [Takahashi–Matsuyama shortest-path heuristic for Steiner trees](https://ogdf.github.io/doc/ogdf/classogdf_1_1_min_steiner_tree_takahashi.html) to connect those route components and one frontage per building. Each step attaches the nearest outstanding group to the network. This part is a Civitas implementation of the idea, with no dependency on OGDF.

The planner recomputes access, source effects, distances and scores. It keeps the provisional network if pruning would change the checked effects or invalidate access. The result must pass all constraints with the same covered population, total population and attribute totals. Deleting a road here frees a tile, but adds no new residents by itself. Coverage gains come from the building search, which can reuse potential roads for other placements on later attempts.

## How to interpret the results

The [measurements](../benchmarks/README.md#independent-solvers) compare complete methods. They cannot attribute a gain to annealing or to the road representation alone. The new method can miss good placements because it starts with bands, selects a single component by size, and evaluates penalties on the full provisional network. In particular, a deliberate detour might avoid a negative effect that pruning is required to preserve. Retaining paths can leave cycles, and there is no guarantee of a minimum road network or a globally optimal district.

Both methods assume solid ground, full supply of ordinary goods and no advisors. Game effect scopes use the catalog's per-effect rules. The optional road-distance mode applies road propagation more broadly. These are planner estimates, and the comparison gives no independent evidence of in-game accuracy.

## 中文摘要

只保留“原版”并运行一轮，即可独立使用原有搜索逻辑。组合运行时仅传递通过校验的布局。“研究版 · 自由路网”单独生成候选方案，先摆建筑，再把所有空地视为可选道路。两种算法共用游戏规则、约束和评分标准，但不交换布局、搜索历史或随机数状态。对照测试分别在独立进程中运行，结果由同一套工具重新校验。

研究版使用开源模拟退火程序，在搜索中允许主目标暂时下降，并始终记录按完整目标排序的最佳可行方案。精简道路时，先保留沿路生效的正负效果所需的最短路径，再连接这些路径和各建筑的临街点。系统会重新检查通路、效果、距离和人口。预览中的道路格数对应同一布局精简前后的结果，不能用来直接比较两种算法。该方法无法保证道路最少或覆盖人口全局最优，也可能错过通过绕路避开负面效果的方案。
