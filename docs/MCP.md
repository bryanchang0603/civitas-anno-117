# Civitas MCP · 布局分析接口

The local server uses the official TypeScript MCP SDK over stdio and shares the browser’s coverage and drainage engines. Run `npm ci` once, then run `npm run example` to see a complete client session. The [example](../mcp/example.mjs) moves one bakery while keeping two homes fixed. It reports 0, 1 and 2 homes in range. It deliberately uses an empty road grid to illustrate the difference between potential reach and road access.

本地服务通过标准输入输出（stdio）使用官方 TypeScript MCP SDK，与网页版共用覆盖和排水引擎。先执行 `npm ci`，再执行 `npm run example`。[示例客户端](../mcp/example.mjs)固定两座住所，依次测试三个面包房位置，覆盖数量分别为 0、1、2。示例特意不铺道路，以便观察潜在覆盖与道路连接的区别。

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

`fraction` equals `matched / homes`, or zero for an empty district. `dryMatched` excludes flooded residences from the matched count. It does not remove flooded sources. Treat flood and isolation flags as separate constraints. Keep housing count fixed or score it independently to avoid rewarding the removal of uncovered homes. The tools evaluate your alternatives. No global optimum is implied.

Limits include 4,000 buildings, 35,000 road tiles, 60,000 marsh tiles, 500 gates and 40 unique objective GUIDs. For analysis the number of non-residential buildings times the sum of homes and road tiles must be at most 2,000,000. Responses are limited to 768 KiB. Reduce detail or split large plans when needed. Check `isError` before consuming `structuredContent`.

将网页导出的 JSON 作为 `layout`。行省代码分别为 `Roman`（拉丁姆）、`Celtic`（阿尔比恩）和 `Egyptian`（埃古普托斯）。坐标为占地左上角的整数格。可以提供原始或旋转后的宽高，也可以省略宽高并通过 `rotated:true` 旋转。研究和道路始终使用英文键名。阿尔比恩用 `marsh` 和 `channels` 表示沼泽与排水渠，格式为 `"x,y":true`。水闸使用 `gates` 数组，记录左上角坐标。道路可跨越排水渠。

`radius` 使用配置中的效果范围，`road` 沿道路加权估算，`connected` 要求在半径内且接入同一路网。土路和沼泽通道每格消耗 1，铺装路和大理石路每格消耗 ⅔。若传入 `required`，住所必须同时满足所有指定建筑的覆盖要求。省略该参数时，只要有一项生产效果即可。负面效果也计入覆盖。详细结果按从零开始的建筑序号标记来源，可通过效果 ID 和完整建筑目录判断属性正负。

`fraction` 为覆盖住所数除以住所总数，空布局返回零。`dryMatched` 排除积水住所，但仍可能包含被淹建筑产生的效果。建议将积水、道路连接和住所数量作为独立约束，避免因删除未覆盖住所而得到虚高分数。工具负责评估输入的候选方案，不保证全局最优。

单个布局最多包含 4,000 座建筑、35,000 格道路、60,000 格沼泽及 500 座水闸。覆盖目标最多为 40 个不重复的 GUID。分析时，非住宅建筑数量乘以住所和道路格数量之和不得超过 2,000,000。单次结果上限为 768 KiB，超限时请关闭详情或拆分布局。读取 `structuredContent` 前应检查 `isError`。
