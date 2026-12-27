# Population and income in Civitas

Open **Optimize**, choose **Pareto frontier**, and select the province, residence class, lot and city level. Each dot is a layout the search actually found. Click a dot or use the slider to inspect its map, service and production contributions, and lowest safety values. Entering a minimum population selects the highest gross income found at or above it without another search. If the floor is out of reach, Apply is disabled until you lower it.

## What the points mean

A layout dominates a second one if its total population and gross income are both at least as high and at least one is higher. The [archive](../client/frontier/archive.mjs) keeps only the non-dominated pairs seen so far. Equal pairs prefer more covered residents, then fewer facilities. No weighted sum sets an exchange rate between population and income. A point can disappear when a later attempt improves on it, and a single point is legitimate when one layout wins on both measures.

The [evaluator](../client/search/evaluation.mjs) adds fulfilled ordinary goods per home and the actual effects reaching that home. Each distinct effect ID counts once, including penalties. The preview separates goods, public services and production. Income excludes operating costs. With an explicit list, every selected type must be present and all must reach a covered home. Automatic selection requires a positive building contribution to both income and residents for coverage. At most 10% of residents may miss coverage by default. The independent per-home health, fire safety and happiness checks apply even to uncovered homes unless individually relaxed.

## City level and feasibility

The district may be a small part of an island. Its city status therefore stays at the selected level throughout a run. Level 0 is a planner setting with no effect. The [numeric table](../client/search/city-data.mjs) follows the supplied game configuration in the order of CityStatusFeature, with population thresholds and the Roman, Mixed and Regional profiles of each CityStatus. See also the [published province tables](https://anno117.tools/city-status). Latium has 40 levels, Albion 25 and Aegyptus 35. The displayed population is an island threshold and places no minimum on a district.

The model applies one status adjustment per residence. Romanisation defaults to Roman in Latium and Mixed elsewhere. The negative city modifiers scale by 70%, 100%, 125% or 150% for Easy, Normal, Advanced or Hard. Faith and knowledge enter the corresponding totals. Prestige is shown as a status modifier only. This model checks each home strictly above zero as requested. Island incidents, exact game rounding, advisor effects and the rest of the island are outside this calculation.

The [safety bound](../client/search/guard-bound.mjs) considers individual guards and their combinations. For example, at Latium level 24 a Libertus home starts with −13 health and −13.4 happiness after goods and normal city effects. Integer additions must supply at least 14 of each. Even granting every useful effect layer regardless of distance, the two together yield at most 27, short of the 28 needed. A layer grants its positive and negative effects together. Shared IDs receive their most generous contribution once. A failed bound rules out that combination within the catalog and assumptions for any lot size. If the bound passes, placement can still fail.

## How the search works

Original and Research run independently and retain their own decision rules. Both read the same city-adjusted starting values. [Frontier](../client/frontier/solver.mjs) has its own attempt budget, random stream and archive. It alternates grid starts with building-first starts that treat empty space as potential roads. It passes neutral range preferences to those constructors and uses real effect limits in scoring. Neither standalone optimizer supplies an incumbent or executes as a hidden fallback.

[Marginal scoring](../client/frontier/margins.mjs) counts what a facility uniquely adds at existing homes and which safety limits would fail without it. To assess an insertion, the solver samples sites on the connected roads, traces the configured radius or street effects, then subtracts displaced homes and homes made unsafe. It uses these changes to propose a move. A full evaluation of the repaired layout determines admission, including new homes, changed paths, safety, coverage and drainage.

[Adaptive large neighborhood search](../client/frontier/repair.mjs) targets poorly covered areas or low-contribution buildings. It can remove a cluster of two to four facilities and nearby homes, rebuild roads, repack a block, insert or exchange a facility, or reuse either local edit operator. A roulette wheel initially tries every operator. Its weight retains 85% of the old value and adds 15% of a reward of 6 for a new frontier point, 1 for a better representative of an existing point or 0.2 for a miss. The weights and rewards are experimental. The method adapts [Røpke and Pisinger’s ALNS](https://doi.org/10.1287/trsc.1050.0135) and the [roulette-wheel update](https://alns.readthedocs.io/en/latest/api/select.html) to a two-dimensional archive.

If the first 15 attempts find no valid district, a small [dynamic program](../client/frontier/support.mjs) tries to minimize the footprint needed for one home under full overlap. It tracks safety deficits and coverage flags while considering each eligible facility at most once. Equal states retain the cheaper roster. This is a starting suggestion only. The search tries real placements around a residential core and along streets, then subjects them to the same checks. The search is heuristic and makes no claim of global optimality.

## Larger districts

The Pareto search tries [additional layouts](../client/frontier/blocks.mjs) on lots above 1,200 tiles. After 11 proposals, it checks whether any feasible layout devotes at least half of the lot to homes. For sparse layouts it tries four new starts at attempts 12, 24, 36 and 48. Denser layouts get the same starts from attempt 72 onward. Every start counts against the selected budget.

A small dynamic program proposes a compact set of support buildings. Four variations allow different safety margins and extra sources of income or residents. Short-range sources get central positions within bands of double residential rows, with space for oversized services and Albion infrastructure. The search also tries more than one service cluster on wider lots. The target span of 48 tiles and the scheduling thresholds are tuning choices. The normal evaluator decides which layouts survive.

During [repacking](../client/frontier/packing.mjs), the solver scores legal 3 × 3 locations along the incumbent streets. Within a row it compares skipping a position against taking the home there plus the best result ending at least three cells earlier. A second pass chooses non-overlapping rows. The solver tries the same calculation vertically and fills residual gaps. These dynamic programs solve the restricted strip choices exactly. The full placement, safety, tolerance and street problem remains heuristic.

[Proposal evaluation](../client/frontier/screen.mjs) uses breadth-first distances on uniform connected roads, with costs in thirds of a tile. It reuses fields only for the same street object, entrances and depth within one search. Mixed or disconnected roads use the standard evaluator. Fully drained synthetic lots can reuse their fixed water state. Each potential archive entry still passes the full district scorer after any road removal. See the [paired budget, reach and timing tests](../benchmarks/DENSITY.md).

## Albion terrain

The [terrain presets](../client/frontier/terrain.mjs) create synthetic rectangular lots. Marsh covers the entire lot or its western half rounded down, with assumed shoreline gate slots along the boundary. Channels run through the marsh in bands no more than 15 tiles apart. Each 3 × 3 gate supplies 75 channel tiles, or 155 with Raising Sluices. Long full-width channels can use a second gate on the opposite edge. Buildings must clear the gates and channels, and streets may cross channels. The planner checks eight-tile drainage reach, gate connections, capacity, dry footprints and connected roads.

A border result must have one home entirely on reclaimed land and another entirely on dry land. Removing the gates is part of the regression test. These presets do not infer the actual shoreline, import a hand-painted map or verify special building restrictions, fertility, fields or water supply. The two original search modes still start on dry land. See [benchmark results](../benchmarks/FRONTIER.md) and the [MCP contract](MCP.md#optimize_layout) for repeatable tests.

## 中文说明

“帕累托前沿”按总人口和总收入同时筛选方案。每个点都是实际生成并通过校验的布局，可以点击查看，也可以输入最低人口，让系统选出达到该人数且收入最高的已知方案。普通货物按足量供应计算，公共服务和生产建筑按实际覆盖计入，相同效果不会在同一住所重复叠加。默认最多允许 10% 的人口未完全覆盖，但每座住所仍须满足未放宽的安全要求。结果只代表本次搜索找到的方案，不保证全局最优。

城市等级默认 0，优化时不随地块人口变化。阿尔比恩与埃古普托斯默认采用混合罗马化，难度默认为普通。若某组安全要求即使获得所有有效加成也无法满足，系统会显示可用上限与所需加成。阿尔比恩交界方案必须在排干的沼泽和天然陆地上各有至少一座完整住所。预设假定岸边有可用水闸位置，仍需在游戏内核对实际地形。

超过 1,200 格的地块会尝试额外的服务中心布局，并用动态规划重新安排沿街住宅。动态规划只能在给定行列和道路的条件下求解局部问题。每个候选方案仍须通过完整的道路、排水、覆盖率与安全校验，才能进入帕累托前沿。详见[地块密度与搜索预算测试](../benchmarks/DENSITY.md)。
