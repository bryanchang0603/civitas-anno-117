# How well does the baseline work?

The original search found a valid layout in all 20 test cases. With 128 more attempts its generator improved covered population in only two. Local edits and varied grids helped most when the planner could select buildings. These results measure the planner’s estimates under the same scoring rules. They do not establish in-game accuracy or distance to an optimum.

| Search after the same baseline | Cases with more covered people | Median relative gain vs baseline |
| --- | ---: | ---: |
| 128 more original templates | 2 / 20 | 0% |
| 128 attempts moving sources and repacking homes with roads and source counts fixed | 5 / 20 | 0% |
| 128 attempts combining local changes and varied grids | 17 / 20 | 14.22% |

The combined search improved all 16 automatic cases and one of four with required building types. In 14 cases it used more non-residential buildings. Case 5 increased from 260 to 415 covered residents while the source count doubled from five to ten. With the original five and identical roads it reached 290. Case 15, with a bakery and market, stayed at 1,539 in every fixed-attempt run.

**Equal time.** In one paired run with a one-second budget per method including construction, refinement beat the extended original templates 17 times, tied twice and lost once. Median relative gain over extended templates was 20.52%. On the 96 × 96 lot templates won 3,920 to 3,752. Both completed their baselines in every case. Timing is device-dependent and one run cannot establish typical performance.

**Reproduce.** After `npm ci`, run `node benchmarks/run.mjs 128` and `node benchmarks/timed.mjs 1` from the repository root. See [inputs](cases.mjs), [fixed attempts](results.csv) and [timed runs](timed.csv). The original snapshot records residence ID, covered people, total people, homes and evaluated trials from the previous implementation. The runner checks that tuple, validates layouts, scores them again through the MCP model and verifies the locked roads and source IDs. Attempts count proposals including failures, while trials count evaluated proposals that passed the initial infrastructure check.

All cases rank covered population first and cover 14 residence classes across three provinces, three coverage modes and lots from 24 × 20 through 96 × 96. Each percentage uses that case’s covered population as denominator in the reference run. Timing columns are milliseconds from Node 24.24.0, with fixed-attempt results independent of the clock. This small hand-picked set informed development, so future comparisons should also use unseen cases, repeated timed runs, operating budgets and small exact models.

## 基准测试摘要

原始算法在 20 个测试场景中均找到可行方案。每个场景增加 128 次尝试后，延续旧模板仅有 2 个场景提高覆盖人口，固定道路和非住宅建筑种类与数量后有 5 个提高，综合搜索有 17 个提高，相对基准的增幅中位数为 14.22%。综合搜索在 14 个场景中增加了非住宅建筑，尚未扣除运营成本。指定建筑类型的 4 个场景中只有 1 个提高。

每种算法各限时一秒时，综合搜索与延长模板搜索相比为 17 胜、2 平、1 负。在 96 × 96 地块中，综合搜索覆盖了 3,752 人，延长模板搜索覆盖了 3,920 人。这是单次计时结果，受设备速度影响。测试基于规划器估算，尚未验证游戏实际表现或全局最优差距。
