# dsa-runner

A zero-boilerplate TypeScript test runner, benchmark comparator, and ASCII visualizer for DSA and algorithmic problems. Write your solution, drop in test cases, and run directly with `tsx` or `bun` — with automatic input cloning, structural comparators, and ASCII visualizers out of the box.

```typescript
import { runTests } from "dsa-runner";

function twoSum(nums: number[], target: number): number[] {
  // ...
}

runTests(twoSum, [
  { input: [[2, 7, 11, 15], 9], output: [0, 1] },
  { input: [[3, 2, 4], 6], output: [1, 2] },
]);
```

```bash
npx tsx two-sum.ts
# or with Bun:
bun two-sum.ts
```

---

## Installation

```bash
# pnpm
pnpm add -D dsa-runner

# npm
npm install -D dsa-runner

# bun
bun add -d dsa-runner
```

---

## Quick Start

### 1. Create or populate a problem file
Copy the problem's example test cases to your clipboard from LeetCode/NeetCode, then run:

```bash
npx dsa new
# or with pnpm / bun:
pnpm exec dsa new
bunx dsa new
```

The CLI detects your most recently modified folders, auto-increments the problem number, lets you pick a template (`Standard`, `Linked List`, `Cyclic Linked List`, `Binary Tree`, `Graph`, `Class Design`, `Multi-Param Tree`, `Compare`), and pre-fills multiple clipboard test cases (`Example N:`, `Case N:`, or repeated `Input:`/`Output:` blocks).

### 2. CLI Helpers

| Command | Purpose |
|---|---|
| `dsa new [file]` | Scaffold a new problem file (prompts to use clipboard test cases if present; pass `--no-clipboard` or `--default` to skip) |
| `dsa template [file]` | Write or replace a boilerplate template in an existing file (supports `--no-clipboard` / `--default`) |
| `dsa populate [file]` | Append parsed clipboard test cases into an existing file, converting inputs/outputs to match the file's template and function signature (including `treeN.find(...)` for `Multi-Param Tree` / LCA problems) |

---

## Testing Modes

### Standard Functions (`runTests`)
`runTests` isolates each test via deep input cloning, captures `console.log()`, and renders results as side-by-side cards.

```typescript
import { runTests, type TestCase } from "dsa-runner";

const cases: TestCase<typeof topKFrequent>[] = [
  { input: [[1, 2, 2, 3, 3, 3], 2], output: [2, 3] },
  { input: [[7, 7], 1], output: [7], unordered: true }, // per-test unordered
];

runTests(topKFrequent, cases, { unordered: true }); // or suite-wide
```

For problems with multiple valid answers, use `anyOf` (note: non-grid unordered 2D primitive arrays, topological sorts, and longest palindromic substrings are already auto-detected by `smartCompare`; 2D matrices/grids are compared strictly in order unless `unordered: true`):

```typescript
const cases: TestCase<typeof longestPalindrome>[] = [
  { input: ["babad"], output: "bab", anyOf: ["aba"] },
];

runTests(longestPalindrome, cases);
```

### Comparing Implementations (`runCompare` & `runTests([fn1, fn2])`)
- **`runTests([fn1, fn2], tests)`** — Runs each implementation through the full individual test report sequentially.
- **`runCompare([fn1, fn2], tests)`** — Runs JIT warmup + symmetrical forward/reverse passes and prints a compact runtime summary table with `◀` fastest indicators.

```typescript
import { runCompare } from "dsa-runner";

runCompare([solve_BF, solve_DP, solve_Optimal], tests, {
  // summaryOnly: false,      // include per-test timing rows (default: true)
  // compareMode: "slower",   // "faster" (default) | "slower" | "baseline"
  // compareFormat: "percent" // "multiplier" (default) | "percent" | "none"
});
```

### Class Design / OOP (`runClassTests`)
Step-by-step execution trace for classes like `MinStack`, `LRUCache`, or `DetectSquares`, with color-coded operations (constructor magenta, void/mutator blue, value-returning amber) and per-step grouped `Console` logs:

```typescript
import { runClassTests } from "dsa-runner";

runClassTests(MinStack, [
  {
    operations: ["MinStack", "push", "push", "getMin", "pop", "top"],
    args: [[], [-2], [0], [], [], []],
    expected: [null, null, null, -2, null, 0],
  },
], {
  // onStep({ step, op, args, result, expected, passed, instance }) {
  //   console.log(instance);
  // },
});
```

### Stress Testing (`dsa-runner/utils/gen.js`)
Generate deterministic large inputs and validate against a brute-force reference (`refFn`):

```typescript
import { runTests, runCompare } from "dsa-runner";
import { stressCase, stressCases } from "dsa-runner/utils/gen.js";

const tests = [
  stressCase(solve_BF, (rng) => [rng.array(3000, () => rng.int(1, 10_000))], {
    name: "Stress 3000",
    seed: 42,
    showStringInput: false,
  }),
  ...stressCases(3, solve_BF, (rng, i) => [rng.array(500 * (i + 1), () => rng.int(1, 10_000))]),
];

runTests(solve_OPT, tests, { hideBigOutput: true });
runCompare([solve_BF, solve_OPT], tests);
```

`createRng(seed)` helpers: `int`, `bool`, `pick`, `shuffle`, `sample`, `array`, `sortedArray`, `permutation`, `string`, `matrix`, `intervals`, `graphEdges`, `treeArray`, `tree`, and `linkedList`.

---

## Data Structures & Visualizers

### Built-in Data Structures (`dsa-runner/ds/*`)
- **Trees (`dsa-runner/ds/tree.js`)**: `TreeNode`, `createBinaryTree`, plus `tree.find(val)` for LCA/node-reference problems.
- **Linked Lists (`dsa-runner/ds/linked-list.js`)**: `ListNode`, `Node`, `createLinkedList`, `createCyclicLinkedList`.
- **Graphs (`dsa-runner/ds/graph.js`)**: `GraphNode`, `createGraph`, `cloneGraph`.
- **Disjoint Set Union (`dsa-runner/ds/dsu.js`)**: `DSU` (numeric `0..n-1`) and `DisjointSet<T>` (generic/lazy node registration with `.union()`, `.find()`, `.connected()`, `.getSize()`, `.groups()`, `.reset()`).
- **Heaps (`dsa-runner/ds/heap.js`)**: `@datastructures-js/priority-queue`-compatible `MinPriorityQueue`, `MaxPriorityQueue`, `PriorityQueue` (`.enqueue()`, `.dequeue()`, `.front()`, `.size()`, `.isEmpty()`, plus `.push()`/`.pop()`/`.peek()`), and `MinHeap`/`MaxHeap`.

### Automatic Visualizers
With `visualizeInput: true` and `visualizeOutput: true` (both on by default):
- **Binary Trees**: Top-down ASCII trees (highlights `p`, `q` subnodes automatically for LCA problems).
- **Linked Lists**: Arrow chains (`1 → 2 → 3 → null`).
- **Graphs**: Auto-renders `GraphNode`s, raw adjacency maps, and edge lists (with 2D spatial layouts for small graphs and directed/undirected detection via `isDirected` or parameter names like `prerequisites`).
- **2D Grids & Planes**: Auto-detects `board`, `maze`, `binary`, `sudoku`, `numeric`, `chess`, or use `gridMode: "plane"` for `[x, y]` scatter plots. Use `gridMapping` for custom cell labels & colors, `forceGrid: true` to render 1D/small arrays as grids, and `rowLabels` / `colLabels` in `serializeForDisplay` / `matrixToString` to label rows and columns:

```typescript
const cases: TestCase<typeof islandsAndTreasure>[] = [
  // ...
];

runTests(islandsAndTreasure, cases, {
  gridMapping: {
    2147483647: { label: "INF", color: "#74b9ff" },
    [-1]: { label: "W", color: "#ff7675" },
    0: { label: "T", color: "#f1c40f" },
  },
});
```

---

## Options Reference

### `TestOptions` (`runTests`)
Individual test cases also accept `unordered`, `anyOf`, `isDirected`, `reverseEdges`, `visualizeAs`, `gridMode`, `gridMapping`, `forceGrid`, `forceGraph`, `rawOutput`, `hideBigOutput`, `hideOutput`, `showOutput`, `hideLogs`, `visualizeOutput`, and `showStringInput`.

| Option | Default | Description |
|---|---|---|
| `showHeader` | `true` | Displays the `RUNS fn()` banner |
| `visualizeInput` | `true` | Renders ASCII diagrams for trees, grids, and graphs |
| `visualizeOutput` | `true` | Renders visual tables/structures for outputs and diffs (auto-wraps long single-line outputs/diffs to fit terminal width without affecting visualizers) |
| `showStringInput` | `true` | Prints `param = value` lines (drops values > 30 chars below the label and greedily wraps long arrays/strings to fit terminal width without affecting visualizers) |
| `unordered` | `false` | Order-insensitive 1D/2D array comparison and diff highlighting (green = matched, magenta = missing, red = unexpected) |
| `compare` | `undefined` | Custom comparator `(actual, expected, actualInput) => boolean` |
| `showHint` | `true` | Shows wrapped index/missing mismatch hint on failure |
| `rawOutput` | `false` | Node `util.inspect` formatting (`true` or `breakLength` number) |
| `hideBigOutput` | `false` | Collapses large outputs to `<hidden (N items)>` (or `"omit"`) |
| `hideOutput` | `false` | Hides all outputs (`true` or `"omit"`) |
| `showOutput` | `true` | When `false`, suppresses output display |
| `hideLogs` | `false` | When `true`, hides captured `console.log` output (otherwise wraps long lines to fit terminal width) |
| `isDirected` | `auto` | Graph direction (`true` / `false`) |
| `reverseEdges` | `false` | Swaps `u ↔ v` in graph visualizations |
| `visualizeAs` | `'auto'` | `'auto' \| 'grid' \| 'graph' \| 'plane'` — explicitly chooses how ambiguous 2D arrays are visualized |
| `gridMode` | `'auto'` | `'auto' \| 'board' \| 'maze' \| 'binary' \| 'sudoku' \| 'numeric' \| 'chess' \| 'plane' \| 'none'` |
| `gridMapping` | `undefined` | Custom cell labels and hex/chalk colors |
| `forceGrid` | `false` | Forces 1D primitive arrays and small/non-square 2D arrays to render as an ASCII grid (also overrides graph detection on inputs) |
| `forceGraph` | `false` | Forces 2D numeric/string edge-list arrays to render as a graph |

### `CompareOptions` (`runCompare`)

| Option | Default | Description |
|---|---|---|
| `fnLabel` | `'name'` | `'name'` (collapses to 2 columns on narrow terminals), `'number'` (`[1]`), or `'both'` |
| `compareMode` | `'faster'` | `'faster'` (vs slowest), `'slower'` (vs fastest), or `'baseline'` (vs `[1]`) |
| `compareFormat` | `'multiplier'` | `'multiplier'` (`1.00×`), `'percent'` (`+120%`), `'none'`, or `false` |
| `summaryOnly` | `true` | Set `false` (or `showTests: true`) to print per-test timing rows |
| `showFastest` | `true` | Shows `◀` next to the fastest implementation |
| `showStringInput` | `true` | Includes inline `param = value` in per-test headers (auto-wraps long inputs to fit terminal width) |
| `showHeader` | `auto` | Shown automatically when `fnLabel` uses numbers |
| `unordered` | `false` | Order-insensitive array comparison across all functions |
| `compare` | `undefined` | Custom comparator across all functions |

### `ClassTestOptions` (`runClassTests`)
Individual test cases also accept `unordered`, `hideLogs`, and `onStep`.

| Option | Default | Description |
|---|---|---|
| `showHeader` | `true` | Displays the `RUNS new Class()` banner |
| `unordered` | `false` | Order-insensitive array comparison across method results and step table statuses |
| `showHint` | `true` | Shows step failure mismatch hint (when `showDiff: true`) |
| `hideLogs` | `false` | Hides captured method `console.log` output |
| `onlyFailedLogs` | `false` | Shows grouped `Console` logs only for failing or erroring steps |
| `onStep` | `undefined` | Callback `(ctx: ClassStepContext) => void` run after each operation in its own log-capture block (excluded from step timing) |
| `showStepTime` | `false` | Adds a per-step `Time` column to the step table |
| `failuresOnly` | `false` | Collapses consecutive passing steps into summary rows |
| `showDiff` | `false` | Prints detailed `- Expected:` / `+ Received:` diffs below the table for failed steps |

---

## Standalone Helpers

- **`createRng(seed)`** (`dsa-runner/utils/gen.js`): Deterministic PRNG for generating reproducible inputs outside `stressCase` (`rng.int(min, max)`, `rng.string(len)`, `rng.array(len, fn)`, etc.).
- **`serializeForDisplay(value, options?)`** (`dsa-runner/render/display.js`): Formats trees, linked lists, graphs, planes (`{ gridMode: "plane", pointColor, dupColor }`), or 1D/2D grids (`{ gridMode, forceGrid, rowLabels, colLabels, gridMapping }`) for `console.log` debugging.
- **`matrixToString(matrix, options?)`** (`dsa-runner/render/display.js`): Renders 1D/2D arrays directly as aligned ASCII tables with optional `mode`, `gridMapping`, `rowLabels`, and `colLabels`.

```typescript
import { createRng } from "dsa-runner/utils/gen.js";
import { serializeForDisplay, matrixToString } from "dsa-runner/render/display.js";

const rng = createRng(10);
const s1 = rng.string(5);
const s2 = rng.string(5);

const dp = [0, 1, 2, 3];
console.log(serializeForDisplay(dp, {
  gridMode: "numeric",
  forceGrid: true,
  rowLabels: ["dp"],
  colLabels: [...s2, "∅"],
}));

console.log(matrixToString([[1, 2], [3, 4]], { mode: "numeric" }));
```

---

## Development

```bash
pnpm install
pnpm test
pnpm run build
```

```text
src/
├── ds/               # Data structures (tree, linked-list, graph, dsu, heap)
├── runner/           # Test runners & benchmarking (runTests, runClassTests, runCompare)
├── utils/            # Runtime utilities (compare, clone, console-capture, gen)
├── render/           # Terminal formatting, diffs & ASCII visualizers
├── cli/              # Scaffolding CLI commands, templates & LeetCode parsers
└── tests/            # Framework feature tests (feature-test.ts)
```
