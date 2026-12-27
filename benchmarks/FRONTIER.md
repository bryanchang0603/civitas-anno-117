# Testing population and income

These measurements describe the earlier Pareto release at `4b19dd7`. The [large-district experiments](DENSITY.md) compare the revised optimizer with that release. Use the earlier commit to reproduce the historical search decisions below.

The default test lot is a square with side `ceil(1.5 × R)`. The [size helper](lot.mjs) takes the largest circular effect radius that can reach the selected residence, after technology and effect overrides. A road distance is a path budget in different units. A second stress test deliberately includes those larger numbers when sizing the lot, while still using the configured propagation rules to evaluate buildings. The editor keeps its 36 × 28 initial selection and accepts dimensions up to 138.

| Province | Homes tested by class | City levels | Radius and default side | Longest street budget and stress side |
| --- | ---: | ---: | ---: | ---: |
| Latium | 4 | 0–40 | 30, 45 × 45 | 70, 105 × 105 |
| Albion | 5 | 0–25 | 30, 45 × 45 | 68, 102 × 102 |
| Aegyptus | 5 | 0–35 | 35, 53 × 53 | 92, 138 × 138 |

## City and terrain sweep

The [full run](levels.csv) contains 1,682 method and scenario combinations. All 14 residence classes were checked at every level, including 0. Each run used normal incident impact, Roman culture in Latium and Mixed elsewhere, 10% tolerance, positive health, fire safety and happiness at every home, automatic selection, configured effect scopes and paved roads. Ordinary goods were fully supplied. The only enabled technology was Marsh Drainage on wet lots. Each search had 64 proposals unless a safety bound eliminated the case. The separate [tests](../mcp/frontier.test.mjs) check 4,376 combinations of home, level, impact setting and applicable Romanisation for the per-home adjustments.

| Frontier scenario | Verified cases | Cases excluded by safety bounds | Verified layouts |
| --- | ---: | ---: | ---: |
| Latium | 144 / 164 | 20 | 573 |
| Albion, dry | 130 / 130 | 0 | 652 |
| Albion, marsh | 130 / 130 | 0 | 602 |
| Albion, border | 130 / 130 | 0 | 634 |
| Aegyptus | 167 / 180 | 13 | 827 |
| **Total** | **701 / 734** | **33** | **3,288** |

Every returned point was checked again for footprint collisions, lot boundaries, a single connected road network, complete access, safety, coverage and the same score after MCP normalization. Wet tests also required active channels within capacity, no wet cells, and failure with flooded homes after deleting all gates. Each border plan had whole homes on both sides. The shoreline and straight channels are synthetic. The tests do not validate actual island maps or game placement permissions.

In Latium the Libertus class at levels 24–27 fails the joint health and happiness bound. Happiness alone fails for Libertus at levels 28–40, Plebeian at 38–40 and the Aegyptian Thresher at 23–35. These limits depend on the catalog, effects, culture, safety choices and difficulty. More land cannot remove those deficits. The two controls only generate dry terrain. On the 474 dry cases, Frontier found 441 valid plans, Original 406 and Research 339. The other 33 cases failed the safety bound. Missing solutions in the remaining control runs indicate a search miss within budget.

## Does more land help?

Comparing the same 701 feasible cases against [36 × 28](levels-36x28.csv), the larger default produced higher maximum population in 655 cases and higher maximum gross income in 648. The median changes were +85.11% and +82.39%. The maxima can come from different layouts. Per tile of total lot area, the corresponding median changes were −18.06% and −18.55%. The original lot restricted totals, but the same 64 attempts did not scale density with area. The experiment cannot distinguish coverage losses from limited search effort.

The [street-range stress sample](levels-range.csv) repeats levels 0, 6 and the provincial maximum for every class and terrain. Frontier returned 367 validated layouts across 69 of 72 cases. The remaining three hit the happiness bound. All 45 Albion cases passed, including all 15 marsh and all 15 border cases. The stress sample is separate from the all-level sweep.

## Comparing the algorithms

The [comparison runner](frontier.mjs) gives each method the same total proposals or the same time target. Original and Research each split that allowance between two runs, with Money first and Labor first. Within one residence class Labor scales with population. The runner uses a temporary Node module hook to observe every feasible control proposal, including ones the single-objective ranking discards. It never sends layouts or rankings back to either search. All three methods receive the same scoring and constraint checks. Only the Frontier interface actually returns the entire observed trade-off set.

The comparison uses the area of the union of rectangles from (0, 0) to every non-dominated (population, income) pair. For increasing populations, sum the population increase since the previous point times that point’s nonnegative gross income. This hypervolume measures the trade-offs as a set. More points alone do not imply better quality, and a larger hypervolume does not guarantee the highest population or the highest income. Compare the scores only within identical cases. The stronger control is the higher individual hypervolume of the two controls for that case, not their union.

The default test covers every residence class at city levels 0 and 6 on dry land with seed 117. With [384 proposals](frontier.csv), Frontier exceeded the stronger control in 17 of 28 cases, with a median difference of +3.57%. At [two seconds per method](frontier-timed.csv), it also won 17 of 28, but the median difference shrank to +0.30%. At that time budget it won 12 of 14 cases at level 0 and 5 of 14 at level 6. The evidence supports offering Frontier as a separate choice, keeping Original as the default and Research as an independent experiment.

| Comparison on the default lots | Original | Research | Frontier |
| --- | ---: | ---: | ---: |
| Median observed pairs, 384 attempts | 9 | 6 | 15.5 |
| Median elapsed time, 384 attempts | 1.48 s | 2.47 s | 3.18 s |
| Median observed pairs, two seconds | 8 | 5 | 12 |

Removing the marginal insertion and removal ranking reduced the trade-off score in 23 of 28 cases. Replacing adaptive operator selection with uniform draws reduced it in 19 of 28. Both comparisons keep the same proposal count, and the simpler variants are cheaper per attempt. Increasing Frontier’s budget from 64 to 384 attempts on the same 28 cases raised the median maximum population by 8.33% and the median maximum gross income by 6.01% when calculated as paired changes. These results include development cases and warrant independent replication.

The earlier [36 × 28 comparison](frontier-36x28.csv) tested 28 settings with seeds 117–119. Frontier exceeded the stronger control in 60 of 84 paired runs, with a median gain of 4.41% at 384 proposals. At [two seconds](frontier-timed-36x28.csv) it won 12 of 28 with a median difference of −1.02%. Timed runs depend on hardware, load and the last in-flight attempt. Runs shared a development host with other tests. These are engineering checks, not estimates of a universal win rate or a proof of global optimality.

## Reproduction

Use Node 22.15 or newer for the observation hook and install dependencies with `npm ci`. Run `npm test` for the fast checks. The default `npm run benchmark` runs the radius-scaled comparison. Use `npm run benchmark:baseline` for the original regression cases. The following longer commands print CSV except the final command, which summarizes the checked-in files. The level runner also accepts a residence GUID in the first position for a single class. Use the `legacy` scale in place of `radius` to replay the original dimensions.

```bash
node benchmarks/levels.mjs
node benchmarks/levels.mjs '' range sample
node benchmarks/frontier.mjs 384 117
node benchmarks/frontier.mjs 384 117 2
node benchmarks/frontier.mjs 384 117 0 legacy
node benchmarks/report.mjs
```

## 中文摘要

默认测试采用正方形地块，边长为该住所可获得的最大圆形作用半径乘以 1.5 后向上取整。拉丁姆和阿尔比恩为 45 × 45，埃古普托斯为 53 × 53。道路传播距离另作压力测试，三省分别测试 105 × 105、102 × 102 和 138 × 138。全部 14 种住所和各省所有城市等级共组成 734 个帕累托场景，701 个找到可行布局，33 个在当前假设下无法满足安全属性要求。阿尔比恩的陆地、沼泽、交界各 130 个场景均通过，交界方案须在两侧各有完整住所。

与原先的 36 × 28 相比，放大地块后人口和收入上限通常提高，但在同样的尝试次数下，每格人口和收入的中位数下降。不同方案可能分别达到人口最高值与收入最高值。固定尝试次数与固定时间的测试回答不同问题，选择算法时应结合预算和目标。建议保留原版和研究版作为独立对照，并在需要同时权衡人口与收入时使用帕累托前沿。
