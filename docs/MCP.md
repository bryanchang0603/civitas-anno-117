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

The six tools are read-only. They accept JSON values, never file paths, and do not connect to a game process, private account or external API. An MCP host may send prompts, inputs and results to its model provider. Review your client’s privacy settings before sending personal layouts.

下列六个工具均为只读。它们接收 JSON 数据，不读取传入的文件路径，也不会连接游戏进程、私人账户或外部 API。MCP 客户端可能会将输入和结果发给模型提供商，提交个人布局前请检查客户端的隐私设置。

| Tool | Arguments | Result / 返回内容 |
| --- | --- | --- |
| `list_buildings` | Optional `region`, `query`, `ids`, `offset`, `limit` (1–50), `full` | GUIDs and dimensions. Use `full:true` for targets and effects. 建筑、尺寸、效果及作用对象 |
| `list_research` | Optional `region` | Research keys and building IDs. 研究名称与关联建筑 |
| `example_layout` | `region` = `Roman` or `Celtic` | Editable example in `layout`. 可编辑的样例布局 |
| `validate_layout` | `layout` | Rejects invalid geometry, reports flooding and channel capacity. 检查重叠、积水和水闸容量 |
| `analyze_layout` | `layout`, optional `required`, `detail` | Coverage, road isolation and per-home gaps. 覆盖、路网及逐户缺项 |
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
