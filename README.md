# Civitas · Anno 117 City Planner

[English](#english) · [简体中文](#简体中文) · [MCP reference / 接口文档](docs/MCP.md)

## English

Civitas is a community layout planner for *Anno 117: Pax Romana*. Draw roads, place residences and check which production buildings and services reach each home in Latium, Albion or Aegyptus. The planner includes 352 building records, 14 residence classes, 26 research entries and a 12-language interface. **This is an AI-assisted project.** OpenAI Codex helped develop the planner, its tests, translations, documentation and MCP integration.

**[Why does my bakery reach zero homes?](https://bryanchang0603.github.io/civitas-anno-117/guide.html)** Add or remove one warehouse in a 68-home district. Compare bakery coverage, gross income and fire safety without changing your saved layout. The example works without game files.

**[Open Civitas in your browser](https://bryanchang0603.github.io/civitas-anno-117/)** · GitHub Pages publishes the web planner after changes merge into `main` and the planner checks pass. Layouts and imported game icons stay in your browser. To move a layout between sites or devices, export and import its JSON file. The MCP server runs separately on your computer.

**District totals.** The bar above the map updates as you edit. Select any figure to see population, workforce, jobs and attributes by residence class. Each class supplies its own workers. Its balance deducts the staffing requirements of all placed buildings, including sites still awaiting roads or drainage. Population and attributes follow the selected coverage mode, research and city level, assuming regular goods are supplied. Income is before upkeep.

**Run locally.** Install Node.js 22.14 or later. Run these commands and open [the local planner](http://127.0.0.1:4173). The browser keeps one active layout. Export JSON before replacing it to preserve an editable copy.

```sh
git clone https://github.com/bryanchang0603/civitas-anno-117.git
cd civitas-anno-117
npm ci
npm start
```

**Game icons are optional.** On your first visit, choose `maindata/ui.rda` from your Anno 117 installation or select **No thanks, use text labels**. Civitas reads the archive locally and saves only the decoded icons in your browser. You can import later from **Game icons**, where you can also choose individual images or a header logo. The public site includes no bundled game artwork, private account or cloud backup.

**Plan a district.** Select a province, drag a row of residences, then choose a production building in Coverage. Click a residence for its individual sources or use Compare production to find homes reached by every selected type. In Albion, mark marsh and place sluice gates and channels.

**Understand the numbers.** Default coverage respects configured effect scopes. Markets use roads, while many production effects use a radius. Road distance and Connected radius are optional planning estimates. Both positive and negative effects count toward reach. Operational coverage excludes flooded or roadless buildings by default. Open Coverage model to preview potential reach or switch between weighted and uniform road cost estimates. Select a residence to trace street effects. The coverage inspector lists individual effects. The optimizer also estimates totals under the assumptions below. Verify patch-specific behavior in game.

**Optimize a lot.** Open **Optimize**, choose a province, the highest allowed residence class and a rectangular lot of 8–138 tiles per side. Each building can be **Auto**, **Required** or **Excluded**. The default allows 10% of residents to miss one or more required types. Health, fire safety and happiness must each have a positive district total unless you allow a specific exception. A negative home can be offset by other homes. Reorder any of the seven priorities and use **Population first** to control which objective wins. Generate a preview before applying it. Undo restores the previous layout.

**Mix residence classes.** With **Allow lower-tier homes** checked, a Noble ceiling permits Nobles, Mercators, Smiths and Waders. A plot can stay at an earlier tier if it lacks the services for an upgrade. The preview lists the number of homes and residents by class. Clear the checkbox to compare a single class.

**Choose what to build.** The list groups buildings by need and separates raw materials, final products and services. On a fresh plan the solver may skip bonuses when space is better used for housing. Check **Require a boost to every priority** to enforce coverage with no required buildings. With a required list, **Allow other beneficial buildings** lets the solver add optional facilities. Exclusions apply even to safety support.

**Test technology.** In **Optimize**, open **Technology** to preview research without editing your map. The building list updates its ranges and effects for the selected class. The penalty filter hides only buildings with a negative effect and no positive effect. Use the **Excluded** filter to inspect them. A required building overrides the automatic filter. Applying a layout saves its research.

**Reclaim space.** The web planner removes redundant road tiles and tests fully covered homes in available gaps after each completed search. Turn this off for raw comparisons. Locked roads and early stops skip the extra step. To improve an imported optimized district while keeping all existing buildings, use **Reclaim roads in current layout**. This action uses the saved objective and research. Review the before and after road counts, then apply or close the preview.

**Choose the order.** Open **Optimize** and drag stages or use the arrow buttons. The default sequence runs Research followed by ALNS. Add Original or Pareto frontier, repeat a stage, or leave just one to run it independently. Set **Rounds** to repeat the sequence up to four times. Timed stages share one budget. Each stage receives the best feasible layout so far. The report shows the population, gross income and workforce retained after each stage. See the [search methods](docs/RECONSTRUCTION.md) and [independent experiments](benchmarks/README.md#independent-solvers).

**Rebuild a district.** Use **Generate layout** for a new lot or **Improve current layout** for an existing optimizer plan. ALNS can trade homes for production or public services, relocate facilities and reuse their old plots. Check the proposed changes and workforce shortages by class before applying. Open **Building requirements** to review warehouse access, upgrades, shrine permits and aqueducts. The lot boundary can supply water by default.

**Compare population and income.** Choose **Pareto frontier** to compare layouts from one search. Select a dot or enter a minimum population to see the highest gross income found at or above that floor. The breakdown separates ordinary goods, public services and production. [Search design and tests](docs/FRONTIER.md) explain the trade-offs and limits. See [larger districts](benchmarks/DENSITY.md) for the effects of increasing the search budget, changing reach and repacking homes.

**Set island conditions.** City level defaults to 0 and stays fixed as the district changes. Choose your island’s status and difficulty, then select Romanisation in Albion or Egypt. The preview shows the change per home. In Albion the Pareto and ALNS searches offer dry land, reclaimed marsh, or both sides of a marsh boundary. Selecting a wet preset enables Marsh Drainage for the proposed plan and reserves land for sluices and channels.

**Choose a search budget.** A quick run tries 18–64 templates in Original or up to 64 proposals in Research, Pareto or ALNS. The timed search defaults to 5 seconds and offers presets from 1 to 300 seconds. All methods can stop early and keep the best result. Original also lets you lock the baseline roads and the types and counts of non-residential buildings. Its preview shows the baseline once complete, building counts and attempts. See the [benchmark results](benchmarks/README.md) and [beginner’s guide to algorithms](docs/ALGORITHMS.md).

**Interpret the estimate.** The search builds a new district on solid land by default, with roads and automatic support buildings. It assumes regular goods are supplied, starts with the current province’s technology and ignores advisors. Workforce is gross and income excludes running costs. Check placement restrictions, special buildings, water, unlocks, fields and supply in game. See the [optimizer reference](docs/MCP.md#optimize_layout) for the scoring rules and limitations.

**Build an optimizer.** After installing dependencies, run `npm run example` in another terminal. It launches a local Model Context Protocol (MCP) server and evaluates three bakery placements using the same engine as the web app. Your code can generate candidate layouts and compare coverage, missing sources, road access and flood risk. See the [MCP guide](docs/MCP.md) for configuration, request formats and limits. Run `npm test` for planner and protocol tests or `npm run build` for a static site in `dist/`.

**Contribute.** Anyone can clone, fetch, pull, fork, create branches locally or in a fork, and open pull requests against `main`. Fork the project, create a topic branch, run the tests, push to your fork and open a PR explaining the change and how you tested it. Direct pushes to branches in this repository require write permission. Please keep game archives, personal files and credentials out of commits.

**Review policy.** Every change to `main` must go through a pull request. [@bryanchang0603](https://github.com/bryanchang0603) is the sole [code owner](.github/CODEOWNERS). Contributor PRs require this owner's approval, and new reviewable commits invalidate earlier approvals. GitHub prevents authors from approving their own PRs. Only the owner's account can [bypass the review requirement](https://github.com/bryanchang0603/civitas-anno-117/rules/30671460) when merging a PR, including one they authored. Direct pushes, force pushes and deletion of `main` are blocked for everyone.

**Credits and licensing.** Original project code is available under [MIT](LICENSE). Civitas builds on [Taludas’s Anno 117 Layout Tool](https://github.com/Taludas/Anno-117-Layout-Tool/tree/fddaff6c7134fb6dc0e94ce2ab67e1c3c1cdde63). Third-party licenses and rights in game content remain with their respective owners. See [Notices](NOTICE.md). Civitas is an unofficial fan project unaffiliated with Ubisoft.

## 简体中文

Civitas 是一款面向《纪元 117：罗马和平》的社区城市布局规划器。你可以在拉丁姆、阿尔比恩和埃古普托斯铺设道路、放置住所，并逐户查看生产建筑和公共服务的覆盖情况。当前版本收录了 352 条建筑记录、14 个居民阶层和 26 项研究，界面支持 12 种语言。**本项目由人工智能辅助开发。** OpenAI Codex 参与了规划器、测试、翻译、文档及 MCP 接口的开发。

**[面包房就在住宅旁边，为什么覆盖数是零？](https://bryanchang0603.github.io/civitas-anno-117/guide-zh.html)** 在拥有 68 栋住宅的示例城区中，试着添加或移除一座仓库。比较面包房覆盖、总收入和消防安全的变化。无需导入游戏文件，也不会改动已保存的布局。

**[在浏览器中打开 Civitas](https://bryanchang0603.github.io/civitas-anno-117/)** · 修改合并到 `main` 并通过规划器检查后，GitHub Pages 会自动发布新版规划器。布局和导入的游戏图标保存在本地浏览器中。跨站点或设备迁移布局时，请导出并导入 JSON 文件。MCP 服务器需要在本机单独运行。

**地块合计。** 编辑布局时，地图上方的状态栏会自动更新。点击任一数值，可按居民阶层查看人口、劳动力、用工需求和各项属性。各阶层的劳动力不能互相替代，结余会扣除所有已放置建筑的用工需求，包括尚未通路或排水的建筑。人口和属性按当前覆盖模式、研究和城市等级计算，假设日常物资供应充足。收入未扣除维护费。

**本地运行。** 安装 Node.js 22.14 或更高版本，执行以下命令，然后打开[本地规划器](http://127.0.0.1:4173)。浏览器会保留一份当前布局。如果希望保留多个可编辑版本，请在替换布局前导出 JSON 文件。

```sh
git clone https://github.com/bryanchang0603/civitas-anno-117.git
cd civitas-anno-117
npm ci
npm start
```

**游戏图标可选。** 首次访问时，可以选择《纪元 117》安装目录中的 `maindata/ui.rda`，也可以点击「不需要，使用文字标记」。Civitas 在本机读取资源包，浏览器只缓存解码后的图标。之后仍可通过「游戏图标」导入资源包、单独的图片或页眉标志。公开版不附带游戏美术资源，也不提供私人账户或云端备份。

**规划城区。** 选择行省，拖动放置一排住所，再从覆盖分析面板选择生产建筑。点击住所即可查看具体效果来源，使用生产覆盖对比功能可找出同时受到所有选定类型影响的住所。在阿尔比恩，可以标记沼泽、放置水闸并铺设排水渠。

**理解覆盖结果。** 默认模式遵循各项效果的配置范围。市场沿道路计算，多数生产效果按半径计算。道路距离和半径内道路连通是可选的规划估算模型。正面和负面效果都会计入覆盖。可用覆盖默认排除被淹或未通路的建筑。打开覆盖计算方式，可预览潜在覆盖，或切换道路加权与等权估算。选中住所可查看沿路传播的路径。覆盖检查器列出各项效果，优化器则按下述假设估算总值。涉及特定游戏版本的行为，请在游戏内核实。

**优化地块。** 打开“优化”，选择行省、最高住宅阶层和长宽各为 8 至 138 格的矩形地块。每种建筑可选“自动”“必建”或“排除”。有必建类型时，默认允许最多 10% 的人口缺少一项或多项覆盖。健康度、消防安全和幸福度分别按整个地块求和，每项合计须大于零。单座住所的负值可由其他住所抵消，也可单独允许某项合计为零或负数。七项属性均可加入优化目标并排序，也可以关闭“覆盖人口优先”。生成后先预览，再决定是否应用。撤销可恢复原布局。

**混合住宅阶层。** 默认勾选“允许建造较低阶层的住宅”。以阿尔比恩的领主为上限时，商人、铁匠和沼人也可入住。达不到升级条件的地块可以保留较低阶层的住所，预览会分别列出各阶层的住所数量和人口。取消勾选即可对比单一阶层的方案。

**选择建筑。** 建筑按需求分类，区分原材料、最终产品与公共服务。新布局默认允许优化器放弃部分加成，为住宅腾出空间。没有必建建筑时，可勾选“要求每个优先属性都获得加成”。指定必建建筑后，可勾选“允许增建其他有益建筑”。手动排除的建筑也不能用于满足安全条件。

**选择研究。** 在“优化”中打开“研究”，切换科技即可查看所选阶层的建筑效果和范围变化。默认仅排除有负面效果、完全没有正面效果的建筑，可在“排除”筛选中查看。明确设为必建的建筑优先于自动筛选。只有应用布局才会保存所选研究。

**精简道路。** 网页版默认在搜索完成后移除多余道路，在空地尝试补建满足覆盖要求的住宅。可以关闭该选项以比较原始结果，锁定路网或提前停止时也会跳过。导入带优化目标的布局后，选择“精简当前布局的道路”即可保留所有原建筑，按已保存的目标和研究重新利用空地。确认预览中的道路格数和新增住宅数后再应用。

**设置优化顺序。** 打开“优化”，拖动各个阶段或使用上下箭头调整顺序。默认先运行研究版，再由 ALNS 重建街区。可加入原版或帕累托前沿，重复某个阶段，也可只保留一种算法单独运行。“轮数”最多为四轮，所有阶段共用搜索时限。每个阶段都接收至今最优的可行布局。报告会列出各阶段保留的人口、总收入和劳动力。详见[优化方法](docs/RECONSTRUCTION.md)和[独立测试](benchmarks/README.md#independent-solvers)。

**重建街区。** 新地块使用“生成布局”，已有优化目标的布局可点击“优化当前布局”。ALNS 可以用生产建筑或公共服务设施替换部分住宅，迁移设施并重新利用腾出的地块。应用前请核对建筑增减和各阶层劳动力缺口。展开“建筑条件”可核实仓库、住所升级、神龛许可和水道。默认允许从地块边缘引水。

**比较人口和收入。** 选择“帕累托前沿”后，一次搜索可以得到多个布局。点击图中的点，或输入最低人口，即可查看达到该人数的已找到方案中总收入最高的布局。预览按普通货物、公共服务与生产建筑分别列出贡献，详见[搜索原理与测试](docs/FRONTIER.md)及[大地块密度与搜索预算对比](benchmarks/DENSITY.md)。

**设置岛屿条件。** 城市等级默认为 0，表示不计城市等级加成或惩罚。选择等级与难度后，还可以为阿尔比恩和埃古普托斯设置罗马化程度。优化过程中城市等级固定，预览会显示每座住所的属性变化。阿尔比恩的帕累托搜索和 ALNS 均可选择陆地、沼泽地或陆地与沼泽交界。后两项会在候选布局中启用沼泽排水研究，并为水闸和排水渠预留空间。

**设置搜索时间。** 快速模式下，原版尝试 18 至 64 个模板，研究版、帕累托前沿和 ALNS 最多尝试 64 个方案。限时搜索默认 5 秒，可选择 1 至 300 秒的预设时长，也可以提前停止并保留当前最佳方案。原版中勾选固定选项可保留基准路网和非住宅建筑的种类、数量，只调整建筑位置和住宅排列。结果会显示已完成的基准覆盖人口、建筑数量变化和尝试次数。详见[基准测试](benchmarks/README.md)和[算法入门（英文）](docs/ALGORITHMS.md)。

**估算假设。** 搜索默认在新建的陆地上规划道路、住所和必要的辅助设施。假设普通商品全部供应，初始研究沿用同一行省的选择，不计顾问。劳动力未扣除岗位用工，收入未扣除运营成本。建筑解锁、特殊地形、水源、农田和供应情况仍需在游戏内确认。详见[优化器说明](docs/MCP.md#optimize_layout)。

**开发优化器。** 完成依赖安装后，在另一个终端执行 `npm run example`。示例会启动本地模型上下文协议（MCP）服务器，使用与网页相同的计算引擎比较三个面包房位置。你可以自行生成候选布局，比较覆盖率、未满足的覆盖目标、道路连接和积水风险。[MCP 接口文档](docs/MCP.md)提供客户端配置、请求格式和规模限制。执行 `npm test` 可运行规划器和协议测试，执行 `npm run build` 可在 `dist/` 生成静态网站。

**参与贡献。** 任何人都可以克隆仓库、拉取更新、创建分叉，在本地或自己的分叉中创建分支，并向 `main` 提交拉取请求（PR）。建议先 Fork 项目，在独立分支中完成修改并运行测试，再推送至自己的分叉。提交 PR 时请说明改动和验证方式。直接向原仓库推送分支需要写入权限。请勿提交游戏资源包、个人文件或访问凭据。

**审核规则。** 所有对 `main` 的修改都必须通过拉取请求（PR）合并。[@bryanchang0603](https://github.com/bryanchang0603) 是 [CODEOWNERS](.github/CODEOWNERS) 指定的唯一代码所有者。贡献者提交的 PR 需要由该账号批准，新增需要审核的提交后，原有批准会失效。GitHub 不允许作者批准自己的 PR。只有仓库所有者本人的账号可以在合并 PR 时[跳过审核要求](https://github.com/bryanchang0603/civitas-anno-117/rules/30671460)，包括合并自己提交的 PR。任何人都不能直接推送、强制推送或删除 `main`。

**致谢与许可。** 项目原创代码采用 [MIT 许可证](LICENSE)。本项目基于 [Taludas 的 Anno 117 Layout Tool](https://github.com/Taludas/Anno-117-Layout-Tool/tree/fddaff6c7134fb6dc0e94ce2ab67e1c3c1cdde63) 的部分成果开发。第三方组件及游戏内容的相关权利归各自权利人所有，详见[许可声明](NOTICE.md)。Civitas 是独立社区项目，与育碧没有隶属关系。
