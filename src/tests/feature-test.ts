/**
 * feature-test.ts
 *
 * Comprehensive test suite that exercises every feature of the local
 * test-runner framework. Run with:
 *
 *   pnpm test
 */

import chalk from "chalk";
import {
  runTests,
  runClassTests,
  runCompare,
  smartCompare,
  compareUnorderedArrays,
  compareUnordered2DArrays,
  compareGroupAnagrams,
  compare3Sum,
} from "#runner";
import { createLinkedList, createCyclicLinkedList, ListNode } from "#ds/linked-list.js";
import { createBinaryTree, TreeNode } from "#ds/tree.js";
import { createGraph, cloneGraph } from "#ds/graph.js";
import { DSU, DisjointSet } from "#ds/dsu.js";
import {
  parseLeetCodeText,
  inferFunctionSignature,
  formatParsedCasesForTs,
  formatMultiParamTreeCases,
  buildTemplateInputs,
  detectTemplateType,
  StandardTestCase,
} from "#cli/parser/index.js";
import { getMultiParamTreeTemplate } from "#cli/templates/boilerplates.js";
import {
  matrixToString,
  isMatrixGrid,
  serializeForDisplay,
  stripAnsi,
} from "#render/display.js";

// ─────────────────────────────────────────────────────────────────────────────
// SECTION HEADER UTILITY
// ─────────────────────────────────────────────────────────────────────────────
function section(n: number, title: string) {
  console.log(`\n${chalk.bold.magenta(`┌─ §-${n}  ${title}`)}`);
  console.log(chalk.magenta("│"));
}

// =============================================================================
// § 1 — STANDARD PRIMITIVES (number · string · boolean)
// =============================================================================
section(1, "Standard Primitives — number, string, boolean");

function twoSum(nums: number[], target: number): number[] {
  const map = new Map<number, number>();
  for (let i = 0; i < nums.length; i++) {
    const diff = target - nums[i];
    if (map.has(diff)) return [map.get(diff)!, i];
    map.set(nums[i], i);
  }
  return [];
}

runTests(twoSum, [
  { input: [[2, 7, 11, 15], 9],  output: [0, 1] },
  { input: [[3, 2, 4], 6],       output: [1, 2] },
]);

function isPalindrome(s: string): boolean {
  const clean = s.toLowerCase().replace(/[^a-z0-9]/g, "");
  return clean === clean.split("").reverse().join("");
}

runTests(isPalindrome, [
  { input: ["A man, a plan, a canal: Panama"], output: true  },
  { input: ["race a car"],                     output: false },
  { name: "FAIL demo", input: ["hello"],        output: true  },
]);

// =============================================================================
// § 2 — UNORDERED COMPARATORS
// =============================================================================
section(2, "Unordered Comparators");

function groupAnagrams(strs: string[]): string[][] {
  const map = new Map<string, string[]>();
  for (const s of strs) {
    const key = s.split("").sort().join("");
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(s);
  }
  return [...map.values()];
}

runTests(groupAnagrams, [
  {
    input: [["eat", "tea", "tan", "ate", "nat", "bat"]],
    output: [["bat"], ["nat", "tan"], ["ate", "eat", "tea"]],
    compare: compareGroupAnagrams,
  },
]);

function threeSum(nums: number[]): number[][] {
  nums.sort((a, b) => a - b);
  const res: number[][] = [];
  for (let i = 0; i < nums.length - 2; i++) {
    if (i > 0 && nums[i] === nums[i - 1]) continue;
    let l = i + 1, r = nums.length - 1;
    while (l < r) {
      const s = nums[i] + nums[l] + nums[r];
      if (s === 0) { res.push([nums[i], nums[l++], nums[r--]]); while (l < r && nums[l] === nums[l-1]) l++; while (l < r && nums[r] === nums[r+1]) r--; }
      else if (s < 0) l++; else r--;
    }
  }
  return res;
}

runTests(threeSum, [
  {
    input: [[-1, 0, 1, 2, -1, -4]],
    output: [[-1, -1, 2], [-1, 0, 1]],
    compare: compare3Sum,
  },
]);

runTests(<T>(a: T[], b: T[]) => compareUnorderedArrays(a, b), [
  { input: [[1, 3, 2], [2, 1, 3]], output: true  },
  { input: [[5], [5]],             output: true  },
]);

runTests(<T>(a: T[][], b: T[][]) => compareUnordered2DArrays(a, b), [
  {
    input: [[[3,1],[2]], [[1,3],[2]]],
    output: true,
  },
]);

// =============================================================================
// § 3 — INPUT CLONING (in-place mutation)
// =============================================================================
section(3, "Input Cloning — in-place mutation safety");

function sortArray(nums: number[]): number[] {
  return nums.sort((a, b) => a - b);
}

runTests(sortArray, [
  { input: [[3, 1, 4, 1, 5, 9, 2, 6]], output: [1, 1, 2, 3, 4, 5, 6, 9] },
  { input: [[3, 1, 4, 1, 5, 9, 2, 6]], output: [1, 1, 2, 3, 4, 5, 6, 9] },
]);

// =============================================================================
// § 4 — CUSTOM COMPARATOR
// =============================================================================
section(4, "Custom Comparator via `compare` override");

function topKFrequent(nums: number[], k: number): number[] {
  const map = new Map<number, number>();
  for (const n of nums) map.set(n, (map.get(n) ?? 0) + 1);
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, k).map(e => e[0]);
}

runTests(topKFrequent, [
  {
    input: [[1, 1, 1, 2, 2, 3], 2],
    output: [1, 2],
    compare: (actual, expected) => compareUnorderedArrays(actual, expected),
  },
]);

// =============================================================================
// § 5 — LINKED LIST
// =============================================================================
section(5, "Linked List — standard & cyclic, pass and visual fail");

function reverseList(head: ListNode | null): ListNode | null {
  let prev: ListNode | null = null;
  let curr = head;
  while (curr) {
    const next = curr.next;
    curr.next = prev;
    prev = curr;
    curr = next;
  }
  return prev;
}

runTests(reverseList, [
  { input: [createLinkedList([1, 2, 3, 4, 5])], output: createLinkedList([5, 4, 3, 2, 1]) },
  { name: "FAIL demo", input: [createLinkedList([1, 2, 3])], output: createLinkedList([3, 9, 1]) },
]);

function hasCycle(head: ListNode | null): boolean {
  let slow = head, fast = head;
  while (fast && fast.next) {
    slow = slow!.next;
    fast = fast.next.next;
    if (slow === fast) return true;
  }
  return false;
}

runTests(hasCycle, [
  { input: [createCyclicLinkedList([3, 2, 0, -4], 1)], output: true  },
  { input: [createCyclicLinkedList([1], -1)],           output: false },
]);

// =============================================================================
// § 6 — BINARY TREE
// =============================================================================
section(6, "Binary Tree — pass and visual fail");

function invertTree(root: TreeNode | null): TreeNode | null {
  if (!root) return null;
  [root.left, root.right] = [invertTree(root.right), invertTree(root.left)];
  return root;
}

runTests(invertTree, [
  {
    input: [createBinaryTree([4, 2, 7, 1, 3, 6, 9])],
    output: createBinaryTree([4, 7, 2, 9, 6, 3, 1]),
  },
  {
    name: "FAIL demo",
    input: [createBinaryTree([1, 2, 3])],
    output: createBinaryTree([1, 4, 5]),
  },
]);

// =============================================================================
// § 7 — GRAPH (undirected cyclic)
// =============================================================================
section(7, "Graph — undirected cyclic, pass and visual fail");

runTests(cloneGraph, [
  {
    input: [createGraph([[2, 4], [1, 3], [2, 4], [1, 3]])],
    output: createGraph([[2, 4], [1, 3], [2, 4], [1, 3]]),
  },
]);

function canFinish(numCourses: number, prerequisites: number[][]): boolean {
  return true;
}

runTests(canFinish, [
  {
    input: [8, [[1, 0], [2, 0], [3, 1], [3, 2], [4, 3], [5, 4], [6, 5], [7, 6]]],
    output: true,
  },
]);

function shortestPath(edges: string[][], nodeA: string, nodeB: string): number {
  return 2;
}

runTests(shortestPath, [
  {
    name: "Undirected edge list",
    input: [[["w", "x"], ["x", "y"], ["z", "y"], ["z", "v"], ["w", "v"]], "w", "z"],
    output: 2,
  },
  {
    name: "Per-test directed override",
    input: [[["w", "x"], ["x", "y"], ["z", "y"], ["z", "v"], ["w", "v"]], "w", "z"],
    output: 2,
    isDirected: true,
  },
]);

function countComponents(n: number, edges: number[][]): number {
  return 3;
}

runTests(countComponents, [
  {
    input: [8, [[0, 1], [1, 2], [3, 4], [5, 6], [6, 7]]],
    output: 3,
  },
]);

function networkDelayTime(times: number[][], n: number, k: number): number {
  return 2;
}

runTests(networkDelayTime, [
  {
    input: [[[2, 1, 1], [2, 3, 2], [3, 4, 1]], 4, 2],
    output: 2,
  },
]);

// =============================================================================
// § 8 — CLASS DESIGN / SYSTEM DESIGN (runClassTests)
// =============================================================================
section(8, "Class Design — runClassTests (MinStack)");

class MinStack {
  private stack: number[] = [];
  private minStack: number[] = [];

  push(val: number): void {
    this.stack.push(val);
    this.minStack.push(Math.min(val, this.minStack.at(-1) ?? val));
  }
  pop(): void {
    this.stack.pop();
    this.minStack.pop();
  }
  top(): number { return this.stack.at(-1)!; }
  getMin(): number { return this.minStack.at(-1)!; }
}

runClassTests(MinStack, [
  {
    operations: ["MinStack", "push", "push", "push", "getMin", "pop", "top", "getMin"],
    args:       [[], [-2], [0], [-3], [], [], [], []],
    expected:   [null, null, null, null, -3, null, 0, -2],
  },
  {
    name: "FAIL demo",
    operations: ["MinStack", "push", "getMin"],
    args:       [[], [5], []],
    expected:   [null, null, 99],
  },
]);

// =============================================================================
// § 9 — 2D MATRIX GRID VISUALIZATION
// =============================================================================
section(9, "2D Matrix Grid Visualization (showStringInput: false)");

function numIslands(grid: string[][]): number {
  if (!grid.length) return 0;
  let count = 0;
  const rows = grid.length, cols = grid[0].length;

  function dfs(r: number, c: number) {
    if (r < 0 || r >= rows || c < 0 || c >= cols || grid[r][c] === "0") return;
    grid[r][c] = "0";
    dfs(r + 1, c); dfs(r - 1, c); dfs(r, c + 1); dfs(r, c - 1);
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === "1") {
        count++;
        dfs(r, c);
      }
    }
  }
  return count;
}

runTests(numIslands, [
  {
    input: [[
      ["1", "1", "0", "0", "0"],
      ["1", "1", "0", "0", "0"],
      ["0", "0", "1", "0", "0"],
      ["0", "0", "0", "1", "1"]
    ]],
    output: 3,
  }
], { showStringInput: false });

// =============================================================================
// § 10 — TREE NODE HIGHLIGHT VISUALIZATION (LCA)
// =============================================================================
section(10, "Tree Node Highlight Visualization (LCA with visualizeInput: true)");

function lowestCommonAncestor(
  root: TreeNode | null,
  p: TreeNode | null,
  q: TreeNode | null
): TreeNode | null {
  let curr = root;
  while (curr && p && q) {
    if (p.val < curr.val && q.val < curr.val) curr = curr.left;
    else if (p.val > curr.val && q.val > curr.val) curr = curr.right;
    else return curr;
  }
  return null;
}

const lcaTree = createBinaryTree([6, 2, 8, 0, 4, 7, 9, null, null, 3, 5])!;

runTests(lowestCommonAncestor, [
  {
    input: [lcaTree, lcaTree.find(2), lcaTree.find(8)],
    output: 6,
  }
], { visualizeInput: true });

// =============================================================================
// § 11 — NEETCODE INTERLEAVED CLASS DESIGN PARSER
// =============================================================================
section(11, "NeetCode Interleaved Class Design Parser Test");

const neetcodeClipboard = `
Input:
["Trie", "insert", "dog", "search", "dog", "search", "do", "startsWith", "do", "insert", "do", "search", "do"]

Output:
[null, null, true, false, true, null, true]
`;

const parsedNeetcode = parseLeetCodeText(neetcodeClipboard);
if (
  parsedNeetcode.length === 1 &&
  parsedNeetcode[0].type === "class" &&
  parsedNeetcode[0].operations.length === 7 &&
  parsedNeetcode[0].operations[0] === "Trie" &&
  parsedNeetcode[0].args[1][0] === "dog"
) {
  console.log(chalk.green("✔ NeetCode interleaved class input successfully parsed into ClassTestCase!"));
} else {
  console.log(chalk.red("❌ Failed to parse NeetCode interleaved class input:"), parsedNeetcode);
}

// =============================================================================
// § 12 — CHESSBOARD MATRIX VISUALIZATION (string[] & "chess" mode)
// =============================================================================
section(12, "Chessboard Matrix Visualization (string[] & chess mode)");

const nQueensBoard = [
  ".Q..",
  "...Q",
  "Q...",
  "..Q.",
];

console.log(chalk.gray("Rendered N-Queens Board (4x4 string[]):"));
console.log(matrixToString(nQueensBoard));
console.log();

// =============================================================================
// § 13 — MULTI-EXAMPLE LEETCODE CLASS DESIGN PARSER (WITH EXPLANATION)
// =============================================================================
section(13, "Multi-Example LeetCode Class Design Parser (with Explanation)");

const lcClassClipboard = `
Example 1:

Input:
["KthLargest", "add", "add", "add", "add", "add"]
[[3, [4, 5, 8, 2]], [3], [5], [10], [9], [4]]

Output: [null, 4, 5, 5, 8, 8]

Explanation:

KthLargest kthLargest = new KthLargest(3, [4, 5, 8, 2]);
kthLargest.add(3); // return 4
kthLargest.add(5); // return 5
kthLargest.add(10); // return 5
kthLargest.add(9); // return 8
kthLargest.add(4); // return 8

Example 2:

Input:
["KthLargest", "add", "add", "add", "add"]
[[4, [7, 7, 7, 7, 8, 3]], [2], [10], [9], [9]]

Output: [null, 7, 7, 7, 8]

Explanation:

KthLargest kthLargest = new KthLargest(4, [7, 7, 7, 8, 3]);
kthLargest.add(2); // return 7
kthLargest.add(10); // return 7
kthLargest.add(9); // return 7
kthLargest.add(9); // return 8
`;

const parsedLcClass = parseLeetCodeText(lcClassClipboard);
if (
  parsedLcClass.length === 2 &&
  parsedLcClass[0].type === "class" &&
  parsedLcClass[0].operations[0] === "KthLargest" &&
  parsedLcClass[0].operations.length === 6 &&
  parsedLcClass[1].type === "class" &&
  parsedLcClass[1].operations.length === 5 &&
  Array.isArray(parsedLcClass[0].args[0]) &&
  parsedLcClass[0].args[0][0] === 3
) {
  console.log(chalk.green("✔ Multi-example LeetCode class design input successfully parsed into ClassTestCases!"));
} else {
  console.log(chalk.red("❌ Failed to parse multi-example LeetCode class design input:"), parsedLcClass);
}

// =============================================================================
// § 14 — MULTILINE 2D ARRAY & NEETCODE PARSER
// =============================================================================
section(14, "Multiline 2D Array & NeetCode Parser");

const neetcodeGridClipboard = `
Example 1:

Input: [
  [2147483647,-1,0,2147483647],
  [2147483647,2147483647,2147483647,-1],
  [2147483647,-1,2147483647,-1],
  [0,-1,2147483647,2147483647]
]

Output: [
  [3,-1,0,1],
  [2,2,1,-1],
  [1,-1,2,-1],
  [0,-1,3,4]
]
Example 2:

Input: [
  [0,-1],
  [2147483647,2147483647]
]

Output: [
  [0,-1],
  [1,2]
]
`;

const parsedGridCases = parseLeetCodeText(neetcodeGridClipboard);
const gridSig = inferFunctionSignature(parsedGridCases, "standard");
const formattedGridCases = formatParsedCasesForTs(parsedGridCases, "standard");

if (
  parsedGridCases.length === 2 &&
  parsedGridCases[0].type === "standard" &&
  parsedGridCases[0].input.length === 1 &&
  Array.isArray(parsedGridCases[0].input[0]) &&
  parsedGridCases[0].input[0].length === 4 &&
  gridSig.paramsCode === "grid: number[][]" &&
  gridSig.returnType === "number[][]" &&
  formattedGridCases.includes("input: [[")
) {
  console.log(chalk.green("✔ NeetCode multiline 2D array successfully parsed and formatted!"));
} else {
  console.log(chalk.red("❌ Failed to parse NeetCode multiline 2D array:"), { parsedGridCases, gridSig });
}

// Explanation blocks with non-JSON pseudo-arrays e.g. [max(2,1), max(5,7)]
const textWithPseudoArrays = `Example 1:
Input: triplets = [[2,5,3],[1,8,4],[1,7,5]], target = [2,7,5]
Output: true
Explanation: Update triplet to be [max(2,1), max(5,7), max(3,5)] = [2,7,5].
`;
const parsedPseudo = parseLeetCodeText(textWithPseudoArrays);
if (
  parsedPseudo.length === 1 &&
  parsedPseudo[0].type === "standard" &&
  parsedPseudo[0].output === true
) {
  console.log(chalk.green("✔ Handled text containing non-JSON bracket expressions without hanging!"));
} else {
  console.log(chalk.red("❌ Failed to parse example with explanation brackets:"), parsedPseudo);
}

// =============================================================================
// § 15 — MATRIX OUTPUT & DIFF VISUALIZATION (with on/off toggles)
// =============================================================================
section(15, "Matrix Output & Diff Visualization (with on/off toggles)");

const is4x4 = isMatrixGrid([[3, -1, 0, 1], [2, 2, 1, -1], [1, -1, 2, -1], [0, -1, 3, 4]]);
const isTriplets = isMatrixGrid([[-1, -1, 2], [-1, 0, 1]]);
const isRagged = isMatrixGrid([["bat"], ["nat", "tan"]]);
const isIntervals = isMatrixGrid([[1, 3], [2, 6], [8, 10]]);

if (is4x4 && !isTriplets && !isRagged && !isIntervals) {
  console.log(chalk.green("✔ isMatrixGrid accurately distinguishes grids from triplets, intervals, and ragged arrays!"));
} else {
  console.log(chalk.red("❌ isMatrixGrid classification failure:"), { is4x4, isTriplets, isRagged, isIntervals });
}

const forced1DNumeric = serializeForDisplay([0, 1, 2, 3], { gridMode: "numeric", forceGrid: true });
const forced1DStrings = serializeForDisplay(["foo", "bar"], { forceGrid: true });
const forcedSmall2D = serializeForDisplay([[1, 2, 3]], { gridMode: "numeric", forceGrid: true });
const unforced1D = serializeForDisplay([0, 1, 2, 3], { gridMode: "numeric" });
const noneForced1D = serializeForDisplay([0, 1, 2, 3], { gridMode: "none", forceGrid: true });
const direct1DMatrix = matrixToString([0, 1, 2, 3], { mode: "numeric" });
const labeledGrid = serializeForDisplay([0, 1, 2], {
  gridMode: "numeric",
  forceGrid: true,
  rowLabels: ["dp"],
  colLabels: ["a", "col1", "c"],
});
const labeledLines = labeledGrid.split("\n").map((l) => stripAnsi(l));

if (
  forced1DNumeric.includes("┌") &&
  forced1DNumeric.includes("│") &&
  forced1DStrings.includes("foo") &&
  forced1DStrings.includes("bar") &&
  forced1DStrings.includes("┌") &&
  forcedSmall2D.includes("┌") &&
  unforced1D === "[0,1,2,3]" &&
  noneForced1D === "[0,1,2,3]" &&
  direct1DMatrix.includes("┌") &&
  labeledLines[0].includes("col1") &&
  labeledLines[2].startsWith("dp │") &&
  labeledLines.every((l) => l.length === labeledLines[0].length)
) {
  console.log(chalk.green("✔ forceGrid renders 1D & small 2D arrays as grids while respecting default/none modes!"));
} else {
  console.log(chalk.red("❌ forceGrid test failed!"), {
    forced1DNumeric,
    forced1DStrings,
    forcedSmall2D,
    unforced1D,
    noneForced1D,
    direct1DMatrix,
  });
}

function dummyMatrix(grid: number[][]): number[][] {
  return grid;
}

runTests(dummyMatrix, [
  {
    input: [[[1, 2], [3, 4]]],
    output: [[1, 2], [3, 4]],
  },
  {
    name: "visualizeOutput: false",
    input: [[[1, 2], [3, 4]]],
    output: [[1, 2], [3, 4]],
    visualizeOutput: false,
  },
]);

const transposed3x3 = [
  [1, 4, 7],
  [2, 5, 8],
  [3, 6, 9],
];
const rotated3x3 = [
  [7, 4, 1],
  [8, 5, 2],
  [9, 6, 3],
];
if (
  !smartCompare(transposed3x3, rotated3x3, [
    [
      [1, 2, 3],
      [4, 5, 6],
      [7, 8, 9],
    ],
  ]) &&
  smartCompare(
    [["eat", "tea", "ate"], ["tan", "nat"], ["bat"]],
    [["bat"], ["nat", "tan"], ["ate", "eat", "tea"]],
  )
) {
  console.log(chalk.green("✔ smartCompare compares 2D matrices strictly ordered while keeping unordered 2D auto-detect for non-grids!"));
} else {
  console.log(chalk.red("❌ smartCompare 2D matrix order check failed!"));
  process.exitCode = 1;
}

// =============================================================================
// § 16 — CUSTOM GRID CELL MAPPING & COLOR-CODING (chalk, hex codes, labels)
// =============================================================================
section(16, "Custom Grid Cell Mapping & Colors (gridMapping with chalk & hex)");

const rawTestGrid = [
  [2147483647, -1],
  [0, 2147483647],
];

const customMapping = {
  2147483647: { label: "INF", color: "#74b9ff" },
  [-1]: { label: "W", color: "#ff7675" },
  0: { label: "T", color: chalk.bold.hex("#f1c40f") },
};

const renderedWithMapping = matrixToString(rawTestGrid, { gridMapping: customMapping });
const renderedLines = renderedWithMapping.split("\n");
const visibleLengths = renderedLines.map(l => stripAnsi(l).length);
const allLinesSameLength = visibleLengths.every(len => len === visibleLengths[0]);

if (
  renderedWithMapping.includes("INF") &&
  renderedWithMapping.includes("W") &&
  renderedWithMapping.includes("T") &&
  allLinesSameLength
) {
  console.log(chalk.green("✔ gridMapping correctly replaces labels, applies custom colors, and preserves column alignment!"));
} else {
  console.log(chalk.red("❌ gridMapping alignment or formatting failed!"), { visibleLengths });
}

runTests(
  dummyMatrix,
  [
    {
      input: [rawTestGrid],
      output: rawTestGrid,
    },
  ],
  {
    gridMapping: customMapping,
    showStringInput: false,
  },
);

// =============================================================================
// § 17 — TOPOLOGICAL SORT / COURSE SCHEDULE AUTO-DETECTION
// =============================================================================
section(17, "Topological Sort & Course Schedule II Auto-Detection");

function findOrder(numCourses: number, prerequisites: number[][]): number[] {
  // Returns valid topological order [0, 1, 2, 3]
  return [0, 1, 2, 3];
}

runTests(
  findOrder,
  [
    {
      input: [4, [[1, 0], [2, 0], [3, 1], [3, 2]]],
      // Expected [0, 2, 1, 3], actual returns [0, 1, 2, 3] — both valid topological orders
      output: [0, 2, 1, 3],
    },
  ],
  { showStringInput: false },
);

// =============================================================================
// § 18 — 5+ NODE GRAPH VISUALIZATIONS (LINEAR CHAIN, 2x3 GRID, STAR)
// =============================================================================
section(18, "5+ Node Graph Visualizations (Linear Chain & 2x3 Grid)");

function dummyGraphAlgo(n: number, edges: number[][]): boolean {
  return true;
}

runTests(
  dummyGraphAlgo,
  [
    {
      input: [5, [[0, 1], [1, 2], [2, 3], [3, 4]]],
      output: true,
      isDirected: true,
    },
    {
      input: [6, [[0, 1], [1, 2], [2, 5], [5, 4], [4, 3], [3, 0]]],
      output: true,
      isDirected: true,
    },
    {
      input: [5, [[0, 1], [0, 2], [0, 3], [0, 4]]],
      output: true,
      isDirected: true,
    },
  ],
  { showStringInput: false },
);

// =============================================================================
// § 19 — MULTI-FUNCTION runTests (sequential) & runCompare (timing table)
// =============================================================================
section(19, "Multi-Function runTests (sequential) & runCompare (timing table)");

function fibRecursive(n: number): number {
  if (n <= 1) return n;
  return fibRecursive(n - 1) + fibRecursive(n - 2);
}

function fibIterative(n: number): number {
  if (n <= 1) return n;
  let a = 0, b = 1;
  for (let i = 2; i <= n; i++) {
    const c = a + b;
    a = b;
    b = c;
  }
  return b;
}

// Runs each function individually through the full test runner sequentially
runTests([fibRecursive, fibIterative], [
  { input: [5]  as [number], output: 5 },
  { input: [10] as [number], output: 55 },
  { input: [15] as [number], output: 610 },
]);

// Runs all functions side-by-side with compact timing comparison + summary table
// fnLabel defaults to "name" when the full table fits in the terminal, "number" when narrow
runCompare([fibRecursive, fibIterative], [
  { input: [5]  as [number], output: 5 },
  { input: [10] as [number], output: 55 },
  { input: [15] as [number], output: 610 },
]);

// Explicit fnLabel: "number" — compact number badges only (overrides auto-detection)
runCompare([fibRecursive, fibIterative], [
  { input: [5]  as [number], output: 5 },
  { input: [10] as [number], output: 55 },
], { fnLabel: "number" });

// Explicit fnLabel: "name" — function names always shown (overrides auto-detection)
runCompare([fibRecursive, fibIterative], [
  { input: [5]  as [number], output: 5 },
  { input: [10] as [number], output: 55 },
], { fnLabel: "name" });

// =============================================================================
// § 20 — OUTPUT VISIBILITY & HIDING BIG OUTPUT
// =============================================================================
section(20, "Output Visibility & Hiding Big Output (hideBigOutput, hideOutput, showOutput)");

function makeBigArray(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i);
}

// 1. Suite-level hideBigOutput: true
runTests(makeBigArray, [
  { name: "Small array (shown)", input: [3], output: [0, 1, 2] },
  { name: "Big array (hidden badge)", input: [50], output: makeBigArray(50) },
], { hideBigOutput: true });

// 2. Per-test case hideBigOutput override & numeric threshold
runTests(makeBigArray, [
  { name: "Over threshold 10 (hidden badge)", input: [15], output: makeBigArray(15), hideBigOutput: 10 },
  { name: "Omit big output completely", input: [40], output: makeBigArray(40), hideBigOutput: "omit" },
]);

// =============================================================================
// § 21 — GENERIC DISJOINT SET UNION (DSU / DisjointSet)
// =============================================================================
section(21, "Generic Disjoint Set Union (DSU)");

function numComponents(n: number, edges: [number, number][]): number {
  const dsu = new DSU(n);
  for (const [u, v] of edges) {
    dsu.union(u, v);
  }
  return dsu.count;
}

runTests(numComponents, [
  { name: "2 components", input: [5, [[0, 1], [1, 2], [3, 4]]], output: 2 },
  { name: "1 component", input: [4, [[0, 1], [1, 2], [2, 3], [0, 3]]], output: 1 },
]);

const strDsu = new DisjointSet<string>(["a", "b", "c"]);
strDsu.union("a", "b");
strDsu.union("c", "d"); // auto-registers "d"
const strDsuOk =
  strDsu.connected("a", "b") &&
  !strDsu.connected("a", "c") &&
  !strDsu.connected("x", "y") &&
  strDsu.getSize("a") === 2 &&
  strDsu.getSize("x") === 0 &&
  strDsu.count === 2 &&
  strDsu.size === 4 &&
  strDsu.groups().length === 2;

if (strDsuOk) {
  strDsu.reset(3);
  if (Number(strDsu.count) === 3 && Number(strDsu.size) === 3) {
    console.log(chalk.green("✔ Generic DSU (numeric, string, lazy add, groups, reset) passed!"));
  } else {
    console.log(chalk.red("❌ Generic DSU reset() failed!"), { count: strDsu.count, size: strDsu.size });
  }
} else {
  console.log(chalk.red("❌ Generic DSU assertions failed!"));
}

// =============================================================================
// § 22 — MULTI-CASE PARSING & MULTI-PARAM TREE TEMPLATE / POPULATE
// =============================================================================
section(22, "Multi-Case Parsing & Multi-Param Tree Template / Populate");

const lcaNoHeadersClipboard = `
Input: root = [3,5,1,6,2,0,8,null,null,7,4], p = 5, q = 1
Output: 3
Explanation: The LCA of nodes 5 and 1 is 3.

Input: root = [3,5,1,6,2,0,8,null,null,7,4], p = 5, q = 4
Output: 5

Input: root = [1,2], p = 1, q = 2
Output: 1
Constraints:
The number of nodes in the tree is in the range [2, 10^5].
`;

const parsedLca = parseLeetCodeText(lcaNoHeadersClipboard);
const lcaTemplateType = detectTemplateType(parsedLca);
const lcaBuilt = buildTemplateInputs(parsedLca, lcaTemplateType);
const lcaFile = getMultiParamTreeTemplate("lowestCommonAncestor", lcaBuilt.casesStr, lcaBuilt.sig, "236");

const populateLca = formatMultiParamTreeCases(parsedLca as StandardTestCase[], {
  startTreeIndex: 2,
  paramTypes: ["TreeNode | null", "TreeNode | null", "TreeNode | null"],
  returnType: "TreeNode | null",
});

const mergeListsFormatted = formatParsedCasesForTs(
  parseLeetCodeText(`
Case 1
Input: list1 = [1,2,4], list2 = [1,3,4]
Output: [1,1,2,3,4,4]
Case 2
Input: list1 = [], list2 = []
Output: []
`),
  "linked-list",
  { paramTypes: ["ListNode | null", "ListNode | null"], returnType: "ListNode | null" },
);

if (
  parsedLca.length === 3 &&
  lcaTemplateType === "multi-param-tree" &&
  lcaBuilt.sig.paramsCode === "root: TreeNode | null, p: TreeNode | null, q: TreeNode | null" &&
  lcaBuilt.sig.returnType === "TreeNode | null" &&
  lcaFile.includes("const tree1 = createBinaryTree([3, 5, 1, 6, 2, 0, 8, null, null, 7, 4])!;") &&
  lcaFile.includes("const tree2 = createBinaryTree([3, 5, 1, 6, 2, 0, 8, null, null, 7, 4])!;") &&
  lcaFile.includes("const tree3 = createBinaryTree([1, 2])!;") &&
  lcaFile.includes("input: [tree1, tree1.find(5), tree1.find(1)]") &&
  lcaFile.includes("output: tree3.find(1)") &&
  populateLca.declarations.includes("const tree2 =") &&
  populateLca.declarations.includes("const tree4 =") &&
  populateLca.cases.includes("tree4.find(1)") &&
  mergeListsFormatted.includes("createLinkedList([1, 2, 4]), createLinkedList([1, 3, 4])")
) {
  console.log(chalk.green("✔ Multi-case parsing & multi-param-tree template/populate passed!"));
} else {
  console.log(chalk.red("❌ Multi-case / multi-param-tree assertions failed!"), {
    parsedLen: parsedLca.length,
    lcaTemplateType,
    sig: lcaBuilt.sig,
    populateLca,
    mergeListsFormatted,
  });
  process.exitCode = 1;
}


