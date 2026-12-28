# Civitas MCP · 布局分析接口

The local server uses the official TypeScript MCP SDK over stdio and shares the browser’s coverage and drainage engines. Run `npm ci` once, then run `npm run example` to see a complete client session. The [example](../mcp/example.mjs) moves one bakery while keeping two homes fixed. It reports 0, 1 and 2 homes in range. A fixed road runs along the north side of all three buildings.

本地服务通过标准输入输出（stdio）使用官方 TypeScript MCP SDK，与网页版共用覆盖和排水引擎。先执行 `npm ci`，再执行 `npm run example`。[示例客户端](../mcp/example.mjs)固定两座住所，依次测试三个面包房位置，覆盖数量分别为 0、1、2。三座建筑的北侧共用一条固定道路。

## Client configuration · 客户端配置

Use this configuration in clients supporting `mcpServers`. Replace the path with an absolute path to your checkout. On Windows you can use forward slashes, such as `D:/projects/civitas-anno-117/mcp/server.mjs`. Start Node directly so stdout contains only MCP messages. No API key is required.

在支持 `mcpServers` 的客户端中使用下列配置，路径请替换为本地仓库的绝对路径。Windows 可以使用正斜杠。请直接启动 Node，避免将其他日志写入协议通道。服务无需 API 密钥。

```json
{
  "mcpServers": {
    "civitas": {
      "command": "node",
      "args": ["/absolute/path/to/civitas-anno-117/mcp/server.mjs"]
    }
  }
}
```

The seven tools are read-only. They accept JSON values, never file paths, and do not connect to a game process, private account or external API. An MCP host may send prompts, inputs and results to its model provider. Review your client’s privacy settings before sending personal layouts.

下列七个工具均为只读。它们接收 JSON 数据，不读取传入的文件路径，也不会连接游戏进程、私人账户或外部 API。MCP 客户端可能会将输入和结果发给模型提供商，提交个人布局前请检查客户端的隐私设置。

| Tool | Arguments | Result / 返回内容 |
| --- | --- | --- |
| `list_buildings` | Optional `region`, `query`, `ids`, `offset`, `limit` (1–50), `full` | GUIDs and dimensions. Use `full:true` for targets and effects. 建筑、尺寸、效果及作用对象 |
| `list_research` | Optional `region` | Research keys and building IDs. 研究名称与关联建筑 |
| `example_layout` | `region` = `Roman` or `Celtic` | Editable example in `layout`. 可编辑的样例布局 |
| `validate_layout` | `layout` | Rejects invalid geometry, reports flooding and channel capacity. 检查重叠、积水和水闸容量 |
| `analyze_layout` | `layout`, optional `required`, `detail` | Coverage, road isolation and per-home gaps. 覆盖、路网及逐户缺项 |
| `optimize_layout` | `objective` or saved `current` for ALNS or a pipeline, optional `stages`, `rounds`, `compactRoads`, `tech`, `coverage`, `road`, `roadCost`, `budgetSeconds`, `extraTrials`, `strategy`, `seed`, `minPopulation`, `terrain` | Generate a district and estimated population score. 生成新城区及人口覆盖估算。 |
| `compare_layouts` | `layouts` (2–8), optional `required` | Scores in input order, with deltas from candidate 0. 按输入顺序返回各方案与首个方案的差异 |

## Example tool arguments · 调用参数示例

Send these arguments to `analyze_layout` through an MCP client. The one home is within bakery range. Using the same layout with `coverage:"road"` gives a weighted path of 5/3 tiles. The [tests](../mcp/server.test.mjs) use a real MCP handshake, tool discovery and calls.

将以下参数传给 `analyze_layout`。这座住所位于面包房作用范围内。改用 `coverage:"road"` 后，道路加权距离为 5/3 格。[协议测试](../mcp/server.test.mjs)覆盖握手、工具发现和调用。

```json
{
  "layout": {
    "name": "Bakery study",
    "region": "Roman",
    "scopeVersion": 2,
    "coverage": "radius",
    "tech": [],
    "items": [
      {"id": 3087, "x": 0, "y": 0, "w": 3, "h": 3},
      {"id": 3174, "x": 5, "y": 0, "w": 4, "h": 5}
    ],
    "roads": {"3,0": "Dirt Road", "4,0": "Paved Road"}
  },
  "required": [3174],
  "detail": true
}
```

## Interpreting results · 如何使用结果

Use a planner JSON export as `layout`. Regions are `Roman` (Latium), `Celtic` (Albion) and `Egyptian` (Aegyptus). Coordinates are integer top-left tiles. Supply catalog-sized `w,h` or omit both and optionally use `rotated:true`. Research and road names use English keys regardless of display language. Albion supports `marsh` and `channels` maps of `"x,y":true` and 3 × 3 `gates` with `x,y`. Crossings are allowed. `Raising Sluices` requires `Marsh Drainage`.

Use `radius` for configured effect scopes, `road` for a weighted road estimate or `connected` for radius plus a shared road network. A dirt road or marsh walkway costs 1 per tile, paved or marble costs ⅔. The alternative modes change production radius estimates. Existing street-based services follow roads. Each residence counts once. With `required`, all listed GUIDs must reach it. Without that argument any production effect qualifies. Penalties count as reach. A detailed response identifies sources by zero-based input index and lists effect IDs. Use the full catalog to distinguish positive and negative attributes.

`fraction` equals `matched / homes`, or zero for an empty district. Every home stays in the denominator. Before ranking equal-sized layouts, filter on `checks.passed` and compare `operationalMatched`. The tools evaluate submitted alternatives and make no claim of global optimality.

Limits include 4,000 buildings, 35,000 road tiles, 60,000 marsh tiles, 500 gates and 40 unique objective GUIDs. For analysis the number of non-residential buildings times the sum of homes and road tiles must be at most 2,000,000. Responses are limited to 768 KiB. Reduce detail or split large plans when needed. Check `isError` before consuming `structuredContent`.

将网页导出的 JSON 作为 `layout`。行省代码分别为 `Roman`（拉丁姆）、`Celtic`（阿尔比恩）和 `Egyptian`（埃古普托斯）。坐标为占地左上角的整数格。可以提供原始或旋转后的宽高，也可以省略宽高并通过 `rotated:true` 旋转。研究和道路始终使用英文键名。阿尔比恩用 `marsh` 和 `channels` 表示沼泽与排水渠，格式为 `"x,y":true`。水闸使用 `gates` 数组，记录左上角坐标。道路可跨越排水渠。

`radius` 使用配置中的效果范围，`road` 沿道路加权估算，`connected` 要求在半径内且接入同一路网。土路和沼泽通道每格消耗 1，铺装路和大理石路每格消耗 ⅔。若传入 `required`，住所必须同时满足所有指定建筑的覆盖要求。省略该参数时，只要有一项生产效果即可。负面效果也计入覆盖。详细结果按从零开始的建筑序号标记来源，可通过效果 ID 和完整建筑目录判断属性正负。

`fraction` 为覆盖住所数除以住所总数，空布局返回零。所有住所都保留在分母中。比较住所总数相同的方案时，建议先按 `checks.passed` 筛选，再比较 `operationalMatched`。工具只评估输入的候选方案，不保证全局最优。

单个布局最多包含 4,000 座建筑、35,000 格道路、60,000 格沼泽及 500 座水闸。覆盖目标最多为 40 个不重复的 GUID。分析时，非住宅建筑数量乘以住所和道路格数量之和不得超过 2,000,000。单次结果上限为 768 KiB，超限时请关闭详情或拆分布局。读取 `structuredContent` 前应检查 `isError`。

## Road and drainage checks · 道路与排水检查

**Default change.** Missing `layout.operational` now means `true`, including on old layouts. A flooded ordinary building or a building without an edge-adjacent road cannot provide or receive coverage. Set `operational:false` to preview potential reach during construction. In either mode `operationalMatched` checks both endpoints, while `dryMatched` only removes wet homes from `matched`. Radius effects still use centers. Two separate networks can qualify for a radius effect unless you choose `connected`.

**Road model.** Set `layout.roadCost` to `weighted` (default) or `uniform` (one per tile). Both search cardinally from every source edge, charging the first tile through the last inclusive. A shared tile is charged once. Wet roads use walkway costs, and channel crossings retain their road material. Add `"paths": true` beside `layout` in `analyze_layout` for per-home detail with `effects[].route` on road effects. It contains the ordered tile keys, material counts and estimated distance. The example above with `coverage:"road"` costs 5/3 weighted and 2 uniform. These costs, mixed-tile rules and rounding are planner assumptions.

**Constraints.** Geometry errors reject the request. Otherwise `validate_layout`, `analyze_layout` and each comparison candidate report `checks.roads`, `checks.drainage` and their conjunction `checks.passed`. Road access means adjacency, with no simulated workforce, supply, warehouse or harbour check. Drainage fails for flooded ordinary buildings, gate-free channels, excess channel length or installed drainage without research. A failure does not zero unrelated neighborhoods. Inspect `drainage.networks` for gates, active tiles, total tiles and capacity by connected system. The planner assumes 75 tiles per gate, 155 with Raising Sluices, nearest channels first and an eight-tile Euclidean drying radius. Shoreline slots, special marsh production requirements and exact overflow priority require in-game checks.

**默认变化。** 旧布局和新布局均默认使用 `layout.operational:true`。被淹的普通建筑及没有沿边接入道路的建筑均无法提供或接收覆盖。规划施工时可设为 `false` 查看潜在覆盖。两种模式下 `operationalMatched` 都会检查来源和住所，`dryMatched` 仅从当前覆盖数中去掉积水住所。半径效果按中心点计算，仅在 `connected` 模式下要求生产建筑与住所共用路网。

**道路模型。** `layout.roadCost` 默认为 `weighted`，改用 `uniform` 时每格消耗均为 1。路径沿上下左右四个方向搜索，首尾道路格均计费，共用一格只计一次。湿地道路按沼泽通道计费，跨渠路段保留路面类型。调用 `analyze_layout` 时在 `layout` 同级加入 `"paths": true`，可通过 `effects[].route` 查看路径坐标、各类路面格数及估算距离。上例改为 `coverage:"road"` 后，加权消耗为 5/3，等权消耗为 2。混合路面计费与取整方式仍需在游戏中验证。

**约束条件。** 几何错误会导致请求失败。其他情况下，验证、分析和逐项比较均返回 `checks.roads`、`checks.drainage` 及两项均通过的 `checks.passed`。通路只检查道路是否与建筑相邻，不模拟劳动力、物资、仓库或港口。普通建筑被淹、渠道未连水闸、超出容量或未研究排水即设置设施，都会导致排水检查失败。其他区域仍独立计分。可通过 `drainage.networks` 查看各水系的水闸、有效渠长、总渠长和容量。规划器按每座水闸 75 格、升级后 155 格估算，优先供应近端渠道，排水半径为 8 格。海岸槽位、特殊沼泽产业和超载顺序需在游戏内核实。

[Ubisoft’s road access guide](https://www.anno-union.com/getting-started-in-anno-117-pax-romana/) and [Albion devblog](https://www.anno-union.com/devblog-albion-celtic-deities-marshland-and-ponies/) explain the general mechanics. The test suite compares the planner with an independent shortest-path implementation. Numerical agreement verifies the implementation, not exact in-game behavior.

## optimize_layout

Try the following arguments with the local MCP server. The example requests a Bakery and a Market in Latium, with automatic safety support. The response includes a planner-compatible `layout`, `stats`, the number of trials analyzed and the coordinates of covered homes. On failure `layout` and `stats` are null and `reason` explains the search outcome. Failure does not prove infeasibility.

将以下参数传给本地 MCP 服务器，可在拉丁姆生成包含面包房和市场的布局。系统会按需加入辅助设施。返回结果包括可导入网页的 `layout`、统计数据 `stats`、已分析的方案数和已覆盖住所坐标。若未找到方案，前两项为空，并通过 `reason` 说明原因。搜索失败不代表不存在可行解。

```json
{
  "objective": {
    "region": "Roman", "home": 3142, "width": 36, "height": 28,
    "required": [3174, 3527], "tolerance": 10,
    "allowNegative": [], "populationFirst": true,
    "priorities": ["Belief", "Knowledge", "Money", "Labor"]
  },
  "coverage": "radius", "road": "Paved Road", "roadCost": "weighted", "tech": []
}
```

**Facility selection and research.** The following request requires a Market, forbids a Bakery even for safety support, and allows other useful facilities. Technology names are the original catalog keys. Active research affects both candidate selection and the final house-by-house evaluation. The same controls work with all three strategies.

```json
{
  "objective": {
    "region": "Roman", "home": 3141, "width": 36, "height": 28,
    "required": [3527], "excluded": [3174], "allowOptional": true,
    "excludeNegative": true, "requireBoosts": false, "priorities": ["Money", "Labor"]
  },
  "tech": ["Nomadic Traders", "Market Forces"],
  "compactRoads": true
}
```

**Residence ceiling.** `objective.home` sets the highest permitted class. For example, `6514` admits Noble, Mercator, Smith and Wader residences. Aldermen are a different class at the same tier. No minimum number of Nobles is required. Set `objective.exactTier` to `true` for a single class, or omit it for mixed placement. Each entry in `stats.classes` is keyed by the actual residence GUID and gives `homes`, `people`, `covered` and gross `labor`. The total uncovered allowance applies across classes. When checking an edited plan, inspect `objectiveScore.fits` for the class constraint and `objectiveScore.passes` for all objectives.

**住宅阶层上限。** `objective.home` 指定允许的最高住宅阶层。例如选择领主（`6514`）时，也允许商人、铁匠和沼人，不要求一定有领主住宅。同级的另一分支长老不在范围内。设置 `objective.exactTier: true` 可限定单一阶层。`stats.classes` 按实际住宅编号汇总住宅数量、人口、覆盖人口和总劳动力。未覆盖人口比例按整个地块计算。

Set `required` to `[]` and `requireBoosts` to `false` to score bonuses without making them coverage conditions. Each operational home then counts toward population and tolerance has no effect. The final district still has to pass its safety checks. With requirements present, only the required types define coverage. Manual exclusions and requirements must be disjoint. `excludeNegative` drops a type only when at least one effect is negative and none is positive for this class and technology set. A required type overrides that filter. A positive Prestige component keeps a mixed building eligible even though Prestige is outside the ranking.

For compatibility the defaults in MCP and older plans are `excluded: []`, `requireBoosts: true`, `excludeNegative: false` and `allowOptional: false`. Fresh web objectives use the three boolean values in the example. The web planner enables `compactRoads` by default. MCP defaults it to false for reproducible raw solver comparisons. Enable it at the top level to run [road cleanup](FRONTIER.md#reclaiming-street-space). ALNS also clears space before its first neighborhood repair so it can use newly exposed plots. Stopping skips the final cleanup and keeps improvements already made. Locked roads (`moveOnly`) stay fixed.

For ALNS, `space.before`, `space.after` and `space.added` report the initial roads, final roads and net homes added across reconstruction and cleanup. Other strategies report those changes for cleanup alone. Research's `potentialRoads` starts before its own first pruning step. The time in `search.cleanupMs` is part of elapsed time and can extend the search budget.

**建筑选择与研究。** 上例要求建造市场，排除面包房，允许添加其他有益建筑。研究名称使用原始目录中的英文键。优化器按所选阶层和科技判断正负效果，主动排除的建筑也不能用于安全保障。仅有负面效果的建筑默认可以通过设为必建来保留，手动排除与必建不能重复。设定 `required: []` 和 `requireBoosts: false` 时，加成只参与评分，每座能正常运作且满足安全条件的住宅均计入覆盖。旧布局和 MCP 默认保留原有覆盖规则。

将顶层参数 `compactRoads` 设为 `true` 可精简道路并补建住宅。网页版默认启用，MCP 默认关闭。ALNS 在第一次街区重建前先清理一次，搜索结束后再精简路网。提前停止只跳过最后的清理，已取得的改进会保留。锁定路网时不会删路。

对 ALNS 而言，`space.before`、`space.after` 和 `space.added` 分别表示初始道路格数、最终道路格数和整个优化过程净增的住宅数。其他算法只统计清理阶段的变化。`search.cleanupMs` 记录清理耗时，已包含在 `search.elapsedMs` 中。

**City status.** Set `objective.cityLevel` to 0 for no modifier (default), 1–40 in Latium, 1–25 in Albion or 1–35 in Aegyptus. `objective.cityImpact` accepts 70, 100 (default), 125 or 150 for Easy, Normal, Advanced and Hard. `objective.romanisation` accepts `Roman`, `Mixed` or `Regional`. Latium always uses Roman and the other provinces default to Mixed. These settings apply to every optimizer and are saved in the returned objective. At positive levels, `stats.city` gives the active profile, population threshold and effects per home.

### Ordered search

Use `strategy: "pipeline"` with one to eight entries in `stages`. Each entry can be `refine`, `research`, `frontier` or `alns`. Repeated entries are supported. Supply either a new `objective` or a compatible saved `current` layout. Each pass receives the best validated district available. An invalid starting district needs ALNS first so it can attempt repairs.

```js
const args = {strategy: "pipeline", stages: ["research", "alns"], rounds: 2,
  current: savedPlan, compactRoads: true, seed: 117, budgetSeconds: 0}
const reply = await client.callTool({name: "optimize_layout", arguments: args})
```

The default is one round. The maximum is four. A positive `budgetSeconds` covers all passes together, with a check between proposals. At zero each stage gets its quick pass and a share of any `extraTrials`. Thus the example normally uses 256 attempts. For independent comparisons use individual strategies. A pipeline containing `frontier` preserves your priorities and compares all eligible frontier points. The standalone `minPopulation` setting is unavailable in pipelines.

Read `search.stages` in execution order. Each record includes the round, method, seed, attempts, elapsed time and the retained `before` and `after` summaries. These include housing, population, gross income, gross labor, jobs, labor balance and roads. A first fresh stage starts with a null summary. An unchanged stage has `accepted: false`. A stopped sequence includes only stages that began. The server sends a single full layout and compact chart points when available.

使用 `strategy: "pipeline"` 时，`stages` 指定一至八个阶段，可重复选择原版、研究版、帕累托前沿和 ALNS。`rounds` 指定一至四轮。各阶段继承上一步保留的最佳可行布局和原有优先顺序，共用总时限。快速基准为各阶段分配各自的默认尝试次数，额外次数由所有阶段平分。`search.stages` 的 `before` 和 `after` 可用于核对各阶段的人口、总收入、劳动力、岗位需求及道路变化。

**Adaptive reconstruction.** Pass an exported plan as `current` for a saved lot. Its objective supplies the defaults. An explicit `objective` replaces the saved one. Keep the same province and one connected street network. The residence class is a ceiling unless `exactTier` is enabled. For a new lot omit `current` and provide an objective. Use `search.before`, `search.after`, `search.repairedInput` and `search.operators` to distinguish initial infrastructure changes, accepted improvements and optional cleanup.

```js
const args = {strategy: "alns", current: savedPlan, seed: 117, extraTrials: 192, compactRoads: true}
const result = await client.callTool({name: "optimize_layout", arguments: args})
```

**Building requirements.** The web interface and MCP use `buildRules: true` by default. Use `objective.edgeWater: false` to disable off-lot aqueduct supply, `objective.shrineLimit` for a shared count and `objective.assumeSites: true` to allow special sites. Without a bounded objective, provide actual water sources. Use `rules.issues`, `rules.verifyOnIsland`, `rules.networks` and `rules.routes` from validation. With `detail: true`, analysis includes per-home `upgrades` and `standard`. Historical experiments can explicitly use `buildRules: false` for the old scoring rules. Reopening a plan in the planner restores the checks.

**街区重建与建筑条件。** 调用 `optimize_layout` 时，将 `strategy` 设为 `alns`，并在 `current` 中放入已导出的布局。新地块只需提供 `objective`。默认检查仓库、供水和逐级升级条件。将 `objective.edgeWater` 设为 false 可禁用边缘供水，`shrineLimit` 指定可用神龛许可数，`assumeSites` 允许假设具备特殊地形。查看 `rules.issues`、`rules.routes` 和 `rules.verifyOnIsland` 核实违规项目、规划水道及需在岛上确认的条件。

**Population and income.** Use `strategy: "frontier"` to compare total population against gross income. This overrides `priorities` and `populationFirst` and keeps tolerance, the safety checks and the mandatory building list. In automatic mode with `requireBoosts: true` a covered home must receive positive building contributions to both population and income. Ordinary goods remain constant per home. Public services and production count once per distinct effect at each home.

```json
{
  "strategy": "frontier",
  "seed": 117,
  "extraTrials": 128,
  "terrain": "border",
  "tech": ["Marsh Drainage"],
  "minPopulation": 100,
  "objective": {
    "region": "Celtic", "home": 6414, "width": 45, "height": 45,
    "cityLevel": 6, "romanisation": "Mixed", "cityImpact": 100
  }
}
```

The result lists non-dominated `points` and the zero-based `selectedIndex`. It includes one full `layout`, its `stats`, and a `parts` breakdown. `minPopulation` selects the highest income found at or above that floor. If the floor is too high, `layout` is null, `selectedIndex` is −1 and the points remain available. Replay the same seed and attempt budget with a different floor to select another layout. When a safety bound rules out all homes, `bound` reports the attributes, available points and required gain.

Frontier and new ALNS lots accept `terrain`. Only Frontier accepts `minPopulation`. Terrain defaults to `dry`. Albion also accepts `marsh` and `border` with `Marsh Drainage` in `tech`. The preset assumes shoreline gate slots at the lot edge. The editor shows every solution from one run and applies the selected layout, including its actual terrain. See [the experiment](FRONTIER.md) for limitations.

**城市等级与帕累托前沿。** `objective.cityLevel` 默认为 0，拉丁姆、阿尔比恩和埃古普托斯的上限分别为 40、25 和 35。`cityImpact` 的 70、100、125、150 分别表示简单、普通、高级和困难，默认 100。`romanisation` 可选 `Roman`、`Mixed` 或 `Regional`，拉丁姆固定为罗马，另外两省默认混合。以上设置适用于所有算法，城市等级在搜索中保持不变。

选择 `frontier` 后，同时比较总人口和总收入，忽略原有优先顺序。返回的 `points` 按人口升序排列，`minPopulation` 指定最低人口，`selectedIndex` 指向满足下限且收入最高的已知方案。若无人达标，则返回空布局及已有分数，使用相同种子和尝试次数即可重新选择。阿尔比恩可设置 `terrain` 为陆地 `dry`、沼泽 `marsh` 或交界 `border`，后两种须在 `tech` 中提供 `Marsh Drainage`。

**Budget.** Without a budget the original search makes 18–64 attempts and Research, Frontier and ALNS each try up to 64. For a repeatable experiment add `"extraTrials": 128` at the top level alongside `objective` (0–10,000). For an interactive search set `"budgetSeconds": 5` (1–300) and allow enough client timeout for the request. Use only one positive budget at a time. The timer starts before construction and is checked between attempts. The last attempt, road pruning and final checks can extend the total runtime.

**Strategy.** The default `refine` mixes local edits and fresh grids. In automatic mode local edits can add or substitute source buildings. Use `moveOnly` to lock the completed baseline’s roads and non-residential types and counts. It stops when the baseline finds no feasible layout. Use `templates` to continue the original generator as a control.

**Flexible roads.** To reproduce a research run, add `"strategy": "research", "seed": 117, "extraTrials": 128` alongside `objective` in the example above. This allows up to 192 proposals and uses the same coverage settings. Research, Frontier and ALNS accept integer seeds from 1 through 2,147,483,646 and default to 117. Other strategies reject a seed. Use a fixed attempt count for replay because elapsed time varies by device.

**Research results.** The [independent experiment](RESEARCH.md) skips the original baseline. Its `search` includes `seed`, `acceptedLosses`, `potentialRoads` and `retainedRoads`. The road counts refer to one layout before and after pruning and are null if no layout was found. The baseline fields are null or false, with zero baseline attempts. An unsuccessful search never invokes another solver.

**Progress.** The returned `search` gives `elapsedMs`, `attempts`, evaluated `trials`, `improvements`, and the attempt number of the `lastImprovement`. Check `baselineComplete` before comparing `baselineCovered` with `bestCovered` or `baselineSources` with `bestSources`. Missing results are null. With attribute-first ranking the winning layout can cover fewer people.

**搜索预算与策略。** 原版默认执行 18 至 64 次基准尝试，研究版、帕累托前沿和 ALNS 默认最多尝试 64 次。在 `objective` 同级设置 `extraTrials`（最多 10,000 次额外尝试）可复现实验，或设置包含基准在内的 `budgetSeconds`（1 至 300 秒）。两者不能同时为正数。每次尝试之间检查时间，最终评分可能稍微超时。默认 `refine` 结合局部调整与新路网，`moveOnly` 固定基准道路和非住宅建筑种类与数量，`templates` 延续原模板生成器。查看 `search.baselineComplete` 判断基准是否完成，再比较覆盖人口和建筑数量。

**自由路网。** 在上例中与 `objective` 同级加入 `"strategy": "research", "seed": 117, "extraTrials": 128`，即可独立尝试最多 192 次。研究版、帕累托前沿和 ALNS 支持 `seed`，取值为 1 至 2,147,483,646 的整数，默认 117。固定尝试次数可复现实验结果，限时模式会受设备性能影响。研究版不运行原版基准，搜索失败时也不会调用原版。`search.acceptedLosses` 为接受主目标暂时下降的次数，`potentialRoads` 和 `retainedRoads` 分别记录同一方案精简前后的道路格数，未找到方案时两者均为空。

**Lot and candidates.** Use a province and a matching residence GUID. Width and height are integers from 8 to 138, with the top left at (0, 0). The search builds on a new rectangular lot with solid ground by default. Original tests different street grids, building rotations, repeated blocks and sources. Research derives candidate roads after placing buildings. Fixed attempt counts are deterministic. Time limits depend on device speed. Only ALNS can start from a saved layout and preserve its terrain. See the [limits](RECONSTRUCTION.md) on supply and special site checks. No search guarantees a global optimum.

**Coverage.** Every required type must appear. A residence counts as covered when every required type reaches it, including any penalties. Without a list the search considers all production and service types with effects targeting that residence under the chosen research. With `requireBoosts: true` each selected priority must receive a positive building contribution at the home. Extra support may be added for safety. The tolerance is the maximum percentage of residents in homes missing one or more requirements. Missing multiple types counts a resident once. Only positive population solutions with some covered residents are returned.

**Ranking.** By default maximize covered population, then compare district totals for the selected priorities in order. Switch `populationFirst` to false to put the ordered priorities first. Use `Belief` for faith, `Knowledge`, `Money` for revenue, and `Labor` for gross workforce. You can also prioritize `Health`, `FireSafety` and `Happiness`. Each of these last three must have a strictly positive district total unless its key appears in `allowNegative`. For example, `["FireSafety"]` permits zero and negative fire safety while enforcing both other safeguards. All residences contribute once to each balance, including homes outside the coverage target. Positive health cannot compensate for negative fire safety.

**District totals.** `objective.safetyScope` defaults to `"district"` for new and previously unmarked layouts. A fire safety balance of −1, +1, +1 passes with +1. Removing the last home leaves zero and fails. This sum includes city status and the distinct effects reaching each home. Population weights apply to coverage tolerance only. The planner has no offset for buildings outside the lot. Inspect `stats.totals` and `stats.failedGuards` for the result. `minimum` and `violations` describe individual residences and can show negative values and nonzero counts in a valid layout. Explicit `"home"` reproduces the former constraint for historical benchmarks.

**Rechecking.** The layout stores its objective. Use `analyze_layout` or `compare_layouts` with the generated layout to read `objectiveScore` after edits. Standard `matched` counts residences and uses the separate top-level `required` argument. In `objectiveScore`, `covered`, `missed` and `people` count estimated residents. Check `passes`, `minimum`, `violations`, `missing`, `fits` and infrastructure checks before using a result. Only compare scores that share the same objective.

**Assumptions.** The [residence profiles](../client/profiles.mjs) estimate the contribution of regular goods under full supply. Item-only goods and building needs are excluded from that baseline. Reached building effects are then applied once per distinct effect GUID per residence. Labor is population multiplied by the residence class workforce factor, before jobs and rounded to two decimal places. Revenue is gross. Advisor effects and incomplete delivery are not modeled. See [data provenance](../NOTICE.md) and [Ubisoft’s discussion of attributes and building buffs](https://www.anno-union.com/devblog-attributes-buff-buildings/).

**地块和建筑。** 选择行省和该行省的住所 GUID。宽度和高度均为 8 至 138 的整数，左上角为 (0, 0)。优化器默认在新建的陆地上规划。原版尝试多种路网、朝向、建筑组合及重复街区，研究版先摆放建筑，再利用剩余空地生成路网。搜索次数有限，仅 ALNS 能从已有布局出发并保留原地形，仍须核实农田和实际物资供应，无法保证全局最优。

**覆盖口径。** 所有必选建筑均须出现，住所须同时受每种必选建筑影响才算覆盖，负面影响也计入。留空时，候选范围包括当前研究下能影响该阶层的全部生产和服务建筑。自动模式下，只有启用 `requireBoosts` 才要求每个已选目标在该住所获得建筑提供的正向加成。系统可自动增设辅助设施。容差按未完全覆盖的人口比例计算，同一居民即使缺少多项也只计算一次。仅返回人口及覆盖人口均大于零的方案。

**排序与底线。** 默认先最大化覆盖人口，再按优先级逐项比较全区总值。将 `populationFirst` 设为 false 可优先比较属性。信仰、知识、收入和劳动力分别对应 `Belief`、`Knowledge`、`Money` 和 `Labor`。健康度、消防安全和幸福度也可参与排序。默认分别对地块内所有住宅的这三项求和，每项合计都必须大于零，例外项写入 `allowNegative`。例如 `["FireSafety"]` 只允许消防安全为零或负数。未完全覆盖的住所也参与合计，单户可以为负数。默认 `safetyScope` 是 `"district"`，旧测试可显式使用 `"home"`。请查看 `stats.totals` 和 `stats.failedGuards`，最低单户值仅用于诊断。地块外的建筑不计入总和。

**复核与估算。** 将带有目标的布局传给 `analyze_layout` 或 `compare_layouts` 可读取 `objectiveScore`。常规的 `matched` 统计住所，目标中的 `covered`、`missed` 和 `people` 统计预计人口。修改布局后请检查 `passes`、各项最低值、违规户数、缺失建筑、地块边界和基础设施。普通商品按全部供应估算，不含物品专属需求与建筑需求。建筑效果按每座住所、每个效果 GUID 只计算一次。劳动力按各阶层人口乘以对应系数计算，保留两位小数，未扣除用工。收入未扣除成本，不计顾问或供应不足的影响。
