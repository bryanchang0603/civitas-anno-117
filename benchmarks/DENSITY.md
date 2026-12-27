# Why did density fall on larger lots?

In the [previous release](https://github.com/bryanchang0603/civitas-anno-117/tree/4b19dd7e1026a3bc0cab488d1b5c7deb9260fc2d), moving from 36 × 28 to 45 × 45 in Latium and Albion or 53 × 53 in Egypt increased the median population maximum by 85.11% and gross income maximum by 82.39%. The land area grew by 101% or 179%. Per tile, the median paired changes were −18.06% and −18.55% across 701 matched cases. At city levels 0–4 both densities increased by about 4%. At levels 20–24 they fell by roughly 28% and 30%.

Each percentage compares the same residence class, city level, terrain and seed before taking a median. Population and gross income use their own best layouts. Income excludes operating costs. Normal city effects, fully supplied goods, public and production effects, strict positive health, fire safety and happiness, 10% population tolerance, paved streets, automatic building selection and seed 117 stay fixed. The planner treats the road network as a decision. The [test lot](lot.mjs) uses 1.5 times the largest applicable circular effect radius, rounded up, on each side.

## Search budget and effect reach

The [paired budget sweep](density-control.csv) covers all 14 classes at levels 0, 6, 12 and then every sixth level, plus each class’s highest feasible level. Albion runs on dry land, fully reclaimed marsh and a dry–marsh border. These 152 cases approximate the full sweep’s starting gap. Both sides of each comparison get the same attempt count. The last two columns show the revised policy under the same conditions.

| Attempts per lot | Previous population/tile | Previous income/tile | Revised population/tile | Revised income/tile |
| ---: | ---: | ---: | ---: | ---: |
| 64 | −17.43% | −17.66% | +12.46% | +7.11% |
| 384 | −12.78% | −14.75% | +10.56% | +4.41% |
| 1,536 | −4.53% | −8.87% | +8.65% | +2.90% |

Extra attempts helped both sizes. From 64 to 1,536, the older search improved large-lot population and income by 41.92% and 39.80%, while smaller lots gained 26.92% and 21.92%. Increasing only the larger lot to 1,536 attempts would put it 18.32% and 11.37% ahead of a small lot still at 64. Holding the small budget fixed would hide the remaining gap at equal budgets. The revised large-lot search itself improved by 19.07% and 18.10% from 64 to 1,536 attempts, and finished 9.04% and 8.01% above the previous large-lot search at 1,536.

Density equals homes per tile times output per home. At 64 attempts the previous population-maximizing layouts held 17.46% fewer homes per tile on larger lots, while population per home rose 4.61%. Income-maximizing layouts held 19.62% fewer homes per tile, while income per home rose 2.02%. The identity holds per case. Medians of the two factors need not multiply to the median density change.

The [vacancy audit](density-vacancy.csv) freezes the previous 64-attempt large layouts. At the population endpoint, 7,794 of 7,802 empty 3 × 3 positions with street access failed at least one safety check. At the income endpoint, 8,351 of 8,369 failed. Only 6 of 152 layouts on each axis allowed even one more home without moving anything. Possible positions overlap. The search already removes unsafe homes, so the remaining gaps are a selected sample of difficult positions. This audit measures the limits of filling gaps while keeping all facilities and roads fixed.

The [reach experiment](density-range.csv) reran the old search on both sizes with twice the normal circular and street limits, including overrides, penalties and bonuses. It kept the original lot dimensions. At 384 attempts per lot the larger lots gained 28.55% in population per tile and 25.96% in income per tile relative to the smaller lots under the same doubled ranges. This is a sensitivity test only. Changing reach also changes the layouts selected by the search. It cannot assign a percentage of the original decline to a particular service or to distance alone. No range settings changed in the planner.

## Results of changing the third optimizer

The [Pareto solver](../docs/FRONTIER.md#larger-districts) now tries compact service clusters and uses two stages of dynamic programming to pack residences in strips. It uses cached road fields for candidate evaluation and verifies archive entries with the full scoring rules. Original and Research retain their own search decisions. On the [701 standard larger lots](density-levels.csv) the new optimizer beat the old one in 448 population comparisons and 456 income comparisons at 64 attempts, tied 235 for each, and lost 18 and 10 respectively. The [small-lot replay](density-check.mjs) reproduced every 36 × 28 score pair at the endpoints and all 33 exclusions from the safety bound.

| Cases | Population vs previous large | Income vs previous large | Population/tile vs small | Income/tile vs small |
| --- | ---: | ---: | ---: | ---: |
| Latium, 144 | +30.17% | +22.14% | +30.58% | +27.88% |
| Albion, 390 | +31.11% | +31.73% | +15.15% | +8.28% |
| Egypt, 167 | +24.29% | +21.00% | −6.75% | −5.99% |
| All, 701 | +28.04% | +22.30% | +10.10% | +4.80% |

The new packing choices activate only above 1,200 tiles. These gains compare the implemented policies, so they cannot establish that bigger lots inherently support higher density. In the [separate seed 118 test](density-clusters.csv), allowing two elongated clusters as well as a single one improved 62 of 167 Egyptian population endpoints and 62 income endpoints. It lowered 6 and 7, respectively. On the [69 stress cases](density-stress.csv) with sides of 102, 105 or 138 tiles, population improved in 20 cases and income in 22. Most tied at 64 attempts, leaving both median changes at zero.

## Computational cost

The [timing run](density-speed.csv) paired 12 larger districts, including reclaimed marsh and border terrain, at seed 118. Node 24.24 ran the versions sequentially after warm-up, rotating their order while other fixed-budget jobs shared the host. At 192 attempts the speed changes alone reproduced each observed frontier exactly and increased the median paired proposal rate by 3.10×. With the new packing enabled the gain was 1.73×, including the extra work per proposal. Median elapsed times were 2.11 seconds for the previous release, 0.70 seconds for the speed changes alone and 1.33 seconds for the full revision.

With one second each, the median paired proposal rate was 1.72× the old rate. The revised search improved both endpoints in all 12 cases. This is one timing pass on selected development cases. Machine load and the final in-flight attempt affect elapsed time. Equal attempts control the proposal count, while equal time includes the cost of constructing and validating each proposal. No result proves a global optimum.

## Reproduction

Use Node 24 and install the repository dependencies with `npm ci`. The following commands show the full runs, which can take a long time. Replace the empty first argument with a residence GUID for one class. The CSVs in this directory are sorted by residence, level, terrain, lot size and budget.

```sh
npm run benchmark:density
git worktree add --detach ../control 4b19dd7e1026a3bc0cab488d1b5c7deb9260fc2d
node benchmarks/density.mjs "" ../control 64,384,1536
node --import ./benchmarks/double-range.mjs benchmarks/density.mjs "" ../control 64,384
node benchmarks/density.mjs "" . 64 117 levels
node benchmarks/density.mjs "" . 384,1536 117 large
node benchmarks/density.mjs "" . 64 117 range
node benchmarks/density-check.mjs
node benchmarks/vacancy.mjs
node benchmarks/density-clusters.mjs
node benchmarks/density-speed.mjs ../control
```

The [control](density-control.csv), [extended](density-extended.csv), [levels](density-levels.csv), [stress](density-stress.csv) and [doubled range](density-range.csv) tables use the same columns. The `p_` and `i_` prefixes refer to the population and income endpoints. Site area excludes homes and roads. The two service and production columns for each outcome count actual additions to households, including repeated effects only once per home. All selected endpoints passed the independent planner validation and rescoring checks for the designated rules.

## 中文摘要

原版帕累托算法在 701 组可行场景中，扩大地块后单位面积人口和总收入的变化中位数分别为 −18.06% 和 −18.55%。抽取 152 组场景，把大小地块的搜索预算同时从 64 次提高到 1,536 次后，原版的差距缩小到 −4.53% 和 −8.87%。原版大地块的人口优先方案中，7,802 个空闲沿街住宅位置里有 7,794 个无法满足健康、消防安全或幸福度要求。这些位置可能互相重叠，不能视作可同时新增的住宅数量。

新版尝试了更紧凑的服务中心布局，并通过动态规划沿街排列住宅。相同的 1,536 次预算下，新版大地块相对小地块的单位面积人口和总收入分别提高了 8.65% 和 2.90%。标准地块的 701 组快速测试中，新版相对旧版大地块的人口和总收入分别提高了 28.04% 和 22.30%，但埃及地块的密度仍低于小地块。扩大作用距离只用于诊断，在线版本保留原有的游戏数据和约束。以上结果是规划器的实测中位数，不代表全局最优解。
