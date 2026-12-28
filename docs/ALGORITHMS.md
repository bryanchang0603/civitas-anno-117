# How a district optimizer thinks

The [ALNS reconstruction guide](RECONSTRUCTION.md) describes the four repair methods and how to compose them with other optimizers available for new and saved plans. The independent searches below are still available. The optional [Pareto experiment](FRONTIER.md) now uses adaptive neighborhood repair and a small dynamic program for difficult support rosters. Its [measurements](../benchmarks/FRONTIER.md) distinguish search quality per attempt from performance under a time limit.

Imagine 100 homes with ten people each, a market and a bakery. Each building has two legal positions, west or east, along a fixed road network. A person counts only if their home receives **both** effects. Assume all safety checks pass and all other scores tie. The numbers below are a teaching example, separate from the [measured results](../benchmarks/README.md).

| Covered residents | Bakery west | Bakery east |
| --- | ---: | ---: |
| Market west | 950 | 930 |
| Market east | 920 | 990 |

Here we allow 10% of the 1,000 people to miss one or both buildings, so at least 900 must be covered. All four layouts qualify. The best choice puts both buildings east. The interesting part is how to find it when there are too many choices to print this table.

## Why a greedy search can get stuck

A **neighbor** is a layout reachable in one allowed edit. Start with both buildings west and allow moving one building per edit. Moving the market loses 30 people and moving the bakery loses 20. A search that accepts only improvements stays at 950. This is a **local optimum** because every allowed neighbor is worse, even though another layout covers 990.

Change the definition of one edit to allow moving both buildings together. Now the very same greedy rule can find 990. This distinction matters because the choice of edits and the decision to accept them are separate design decisions. A flat score over many attempts can also mean the generator never proposed a useful edit, or that it actually reached the optimum.

The original Civitas search constructs 18–64 grid layouts and keeps the highest-ranked feasible one. In timed refinement, three out of four extra attempts start with a local proposal if possible, while the fourth tries a fresh grid. Failed local proposals can also lead to fresh grids. The default ranking compares covered people first, then the selected attributes in order, followed by population, home count and fewer sources. In the fixed-roster mode every extra attempt uses the baseline road network and keeps non-residential building types and counts.

The optional [research solver](RESEARCH.md) uses simulated annealing and derives its roads from vacant tiles. The fixed roads in the example above make it easy to compare four placements by hand. In the experiment a move can also change the road network and which buildings are reachable. CP-SAT, ALNS and dynamic programming remain ideas for future experiments.

## Simulated annealing decides whether to accept a temporary loss

Keep two layouts in memory. The **current** one is where the next edit starts, and the **best** one is what the user receives if time expires. Propose a legal neighbor of the current layout. Accept improvements and ties, and sometimes accept a decrease. The name comes from heating and gradually cooling a material.

For a single score to maximize, let the loss be current score minus proposed score. When the loss is positive, accept with probability `exp(−loss / T)`, where T is a positive value called temperature. Draw a random number between zero and one and accept when it is below that probability. At high temperature the search explores more freely. As it cools the search becomes increasingly reluctant to give up points.

| Move from 950 to 920 | Chance of acceptance | Outcome with a random draw of 0.40 |
| --- | ---: | --- |
| T = 60 | 60.65% | Accept |
| T = 30 | 36.79% | Reject |
| T = 10 | 4.98% | Reject |

At T = 60 the draw lets the market move east. The current layout covers 920 and the best still covers 950. If the next edit moves the bakery east, coverage rises from 920 to 990 and both records become 990. If time runs out before the second move, returning the best protects the original 950.

A possible tuning rule is to choose how often to accept a typical loss near the start. For a loss of 30 and a desired probability of one half, the starting temperature would be `−30 / ln(0.5) ≈ 43.3`. Reduce it gradually over the allotted time and compare several random seeds. If it cools too fast the search can get stuck, while cooling too slowly can waste most of the time.

The example has one score. Civitas has ordered priorities, and 30 residents and 30 points of faith mean different things. One experiment would use covered residents for the acceptance probability in population-first mode and keep the full priority order for the best result. Keep feasibility checks separate so a gain in income cannot excuse an unsafe home. An attribute-first search would need its own score scale.

## CP-SAT describes the allowed combinations

CP stands for constraint programming. SAT is short for satisfiability, the question of whether a set of logical conditions can all hold at once. A solver such as Google OR-Tools CP-SAT uses logical choices and integer constraints to search a model. A **variable** represents something the solver can choose, a **constraint** is a rule each valid answer must obey, and an **objective** tells it which valid answer wins.

For the example, define four yes-or-no variables for market west, market east, bakery west and bakery east. Represent yes by 1 and no by 0. Require the two market variables to sum to one and do the same for the bakery. For any tile shared by conflicting placements, the sum of the placements using that tile can be at most one. Choosing a placement then rules out its overlapping alternatives, which is called constraint propagation.

With fixed roads and home locations, the evaluator can precompute which candidate positions reach each home. For home h let M and B indicate that the chosen market and bakery reach it. Define a binary variable C for joint coverage with three inequalities, `C ≤ M`, `C ≤ B` and `C ≥ M + B − 1`. Check the four combinations by hand. Only the pair (1, 1) allows C to equal one, and the third inequality forces it in that case.

Maximize the sum of `10 × C` over all homes and require that sum to be at least 900. With variable population, use `10 × covered ≥ 9 × total` for the 10% allowance and model the population contributions explicitly. To enforce strict priority order, first solve the primary objective to optimality, fix that value, and solve the next one. A time limit can leave a higher priority unresolved.

The solver can discard conflicting choices, learn combinations to avoid and use upper bounds to rule out branches that cannot beat a known result. If it has found 950 and established an upper bound of 990, at most 40 more covered residents remain possible under this model. A feasible solution alone leaves open the possibility of a better one. With an exact optimality proof at 990, no better solution exists **for the modeled choices**.

This distinction is crucial for road planning. Fixing the streets allows a reach table to be calculated once. Moving a road can change many routes, and that table may cease to be valid. A solver optimizing only placements along a fixed network cannot prove that a different network would lose. Small fixed-road instances would be a useful starting point for measuring the quality of other algorithms.

## Adaptive Large Neighborhood Search decides what to rebuild

ALNS starts with a valid district. The **destroy** step unfixes part of that district in a working copy. The **repair** step fills the resulting gaps. The rest stays fixed while the search considers many possible arrangements of the released pieces. Evaluate the finished proposal across the entire district, because a street or support building can affect homes outside the edited area.

In our example one destroy rule could release a single building and another could release both buildings serving the same group of homes. A repair routine could test all four combinations for the pair, going directly from 950 to 990. In a larger city a rule might release one poorly served street, the buildings on its edges and the nearest crossroads. Repair might use a quick greedy fill, a small CP-SAT model or a specialized method for a straight row.

The word **adaptive** means that the search changes how often it chooses each method based on past results. Suppose two removal methods start with weights 1 and 1, giving each half the attempts. If rebuilding a street repeatedly helps and its weight rises to 3 while the other stays at 1, it receives 75% of the draws. The other method still gets a chance. In practice a fair test should also measure how many improvements each method finds per second.

The rebuild rule and the acceptance rule can be combined. ALNS can propose a new section, CP-SAT can repair it, and simulated annealing can decide whether to continue from a slightly weaker complete layout. To find out which change helped, test them separately under the same time limits before combining them. A large repair can be expensive enough that a smaller edit wins in a short session.

## Where dynamic programming fits

Dynamic programming (DP) applies when many different decisions lead to the same remaining problem. Describe everything needed for the future in a **state**, solve that state once, and reuse the answer. Storing answers as the search encounters them is called memoization. Filling a table from smaller cases to larger ones is called bottom-up DP.

There is a small example in the planner’s [home selection step](../client/search/constraints.mjs). Suppose roads, effect buildings and fully covered homes are fixed. There are 90 covered people, and three optional safe but uncovered homes hold 8, 5 and 5 people. The 10% rule gives `U / (90 + U) ≤ 0.10`, which simplifies to `U ≤ 10`. Assume whole homes must be kept or dropped and the secondary goal is maximum total population.

The current largest-first rule takes 8 and has room for only 2 more. Taking both 5s uses all 10 places. Both choices have the same 90 covered people, so the improvement here concerns **total population**, with other higher-ranked goals held equal. These illustrative household sizes are not a claim about a specific residence class.

Define F(i, b) as the largest number of additional residents possible using the first i optional homes with budget b. With no homes the answer is zero. Skipping a home leaves F(i−1, b). Taking a home of size p gives p + F(i−1, b−p) if it fits. Keep the larger result and record the choice if the layout itself must be reconstructed.

| Available homes | Capacity 0 | Capacity 5 | Capacity 8 | Capacity 10 |
| --- | ---: | ---: | ---: | ---: |
| None | 0 | 0 | 0 | 0 |
| 8 | 0 | 0 | 8 | 8 |
| 8, 5 | 0 | 5 | 8 | 8 |
| 8, 5, 5 | 0 | 5 | 8 | 10 |

The table shows four sample columns. In the full calculation each integer capacity from 0 through 10 gets its own column. At the last cell skipping the third home yields 8, while taking it yields 5 plus the previous row’s answer at capacity 5. The latter wins with 10. This is the 0/1 knapsack problem, with each home usable only once.

For n optional homes and integer allowance B the basic table has roughly n × B entries. If higher-ranked attributes vary by home, a DP for additive independent contributions could compare the ordered totals at each state. If adding a home changes other homes’ effects or routes, the assumptions would need to be reconsidered. When all optional homes are identical, simple counting may already be enough.

A whole-city DP has a harder job. Two half-built districts can have the same population and free area but roads ending on different tiles, service ranges reaching different homes and different drainage connections. Reusing one answer for both would lose information. Tracking every relevant boundary detail can make the number of states grow exponentially with the width of the district. Narrow strips and fixed groups of homes are better candidates for an initial experiment.

## How to choose the next experiment

Start with a few small fixed-road instances where every permitted placement can be checked independently. Compare CP-SAT against that enumeration before using its proven results as a benchmark. For those instances, report the actual shortfall in covered residents and check each lower priority separately when the primary score ties. When ground truth is unknown, report best known scores and bounds separately.

Then test moving pairs of buildings or rebuilding streets under a fixed source count. Compare uniform random selection with adaptive selection to isolate the value of learning the weights. Compare greedy acceptance with simulated annealing on the same proposals. Repeat across seeds and time budgets, record failed runs and include new cases outside the development set. This would tell us whether the main obstacle is the available edits, the acceptance rule or the cost of evaluating each proposal.

Further reading includes [Røpke and Pisinger on adaptive search and annealing](https://backend.orbit.dtu.dk/ws/portalfiles/portal/3154899/An%20adaptive%20large%20neighborhood%20search%20heuristic%20for%20the%20pickup%20and%20delivery%20problem%20with%20time%20windows_TechRep_ropke_pisinger.pdf), [Google’s CP-SAT guide](https://developers.google.com/optimization/cp/cp_solver) and [MIT’s introduction to dynamic programming](https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-fall-2011/b6d4083131dd16e7d97f56d04b6e858f_MIT6_006F11_lec19.pdf). The district examples are simplified illustrations of those methods. The [paired experiment](../benchmarks/README.md#independent-solvers) measures the combined search. It cannot isolate the benefit of a particular acceptance rule.
