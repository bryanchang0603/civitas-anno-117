# How well does the baseline work?

The archived tables predate the change to positive **district totals**. They used strict per-home safety checks. To replay them use `safetyScope: "home"`, `requireBoosts: true`, `allowOptional: false`, `excludeNegative: false` and disable extra road cleanup. The fixed cases and density reference checker explicitly select that historical scope. New district-level runs measure a different feasible set.


For the new city-level sweep, all three Albion terrains and the radius-scaled population and income experiments, see [Frontier tests](FRONTIER.md). The historical cases below keep their original dimensions for regression comparisons.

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

## Independent solvers

This experiment compares the **complete original refinement** against [Research · Flexible roads](../docs/RESEARCH.md). The earlier table compares variations within the original optimizer. Neither solver receives the other's layouts, search state or results. The same [20 objectives](cases.mjs) run three times with a nominal one-second search budget per method. In a follow-up, the four objectives with mandatory building types also run three times at five seconds per method.

| Paired runs | Research higher | Equal | Original higher | Median change in covered residents |
| --- | ---: | ---: | ---: | ---: |
| All cases, 1 s | 36 | 2 | 22 | +2.75% |
| Game effect scopes, 1 s | 13 | 2 | 12 | 0.00% |
| Road distance, 1 s | 17 | 0 | 1 | +6.86% |
| Connected radius, 1 s | 6 | 0 | 9 | −1.69% |
| Required types only, 1 s | 4 | 1 | 7 | −1.22% |
| Required types only, 5 s | 3 | 0 | 9 | −1.69% |

The first three coverage modes divide the 60 one-second pairs. Required types are an overlapping subset of cases 15, 16, 17 and 19. A win counts only covered population, with each percentage relative to Original for that pair. Comparing each solver's median covered population per case at one second gives Research 13 wins, two ties and five losses across 20 cases. Research used more non-residential buildings in five of its 36 winning pairs.

At five seconds, case 16 on a 36 × 28 lot reached 300 covered residents in each Original run. Research reached 280, 288 and 272 with the same count of six non-residential buildings. In case 17 on a 40 × 32 lot, Research reached 224 and Original 214 in each run, both with two non-residential buildings. All three five-second Research wins came from this one case. The 96 × 96 case also showed high variation at one second, with Research ranging from 1,297 to 3,463 covered residents.

**Reproduce.** Run `npm ci`, then `npm run benchmark:independent -- 1 3` for [all cases](independent.csv) or `npm run benchmark:independent -- 5 3 required` for the [follow-up](required.csv). The [runner](independent.mjs) warms up one Node process per method on case 1 and alternates which goes first. It runs one method at a time, keeping the original fixed random stream intact and using Research seeds 117, 118 and 119. The parent validates each layout, requires one connected network and rechecks the score through the MCP model. All 144 returned layouts passed. Unsuccessful searches would leave result fields empty.

**Timing and interpretation.** The timer is checked between proposals. Wall times include the final attempt, pruning where applicable and final scoring, excluding process startup, message transfer and the parent's independent checks. Median wall times in the one-second series were 1,005 ms for Original and 1,022.5 ms for Research, with maxima of 1,045 and 1,442 ms respectively on Node 24.24.0. Fixed-attempt replay of the [previous benchmark](results.csv) matched all 20 rows except for time columns.

These cases informed development. The different coverage modes use different lot sizes and classes, so the observed road-distance advantage could also depend on those inputs. Three runs on one case are repeated measurements of the same problem. This comparison cannot isolate road pruning from placement or annealing, demonstrate an optimum or predict in-game performance.

## 独立算法对照

上表比较完整的原版优化器和研究版，两者使用相同的目标及评分规则，分别在独立进程中运行。20 个场景各测 3 次，每次搜索预算为 1 秒，研究版覆盖人口为 36 胜、2 平、22 负，逐次相对变化的中位数为 +2.75%。其中道路距离模式为 17 胜、1 负，游戏默认效果范围模式为 13 胜、2 平、12 负。各模式对应的地块和阶层不同，不能据此判定优势来自道路算法本身。

对指定建筑的 4 个场景追加每次 5 秒的测试，研究版为 3 胜、9 负，3 次胜出均来自同一个场景。两轮测试共返回 144 个布局，均通过连通性和重新评分检查。计时在每次尝试之间检查，最后一次尝试、道路精简和最终校验可能延长实际耗时。测试结果只反映规划器的估算，尚不能证明最优性或游戏内表现。
