import { SignatureInfo } from "#cli/parser/index.js";

function formatLcComment(lcNumber?: string | number): string {
  if (!lcNumber) return "";
  const numStr = String(lcNumber).trim().replace(/^(?:LC|LeetCode)\s*/i, "");
  return numStr ? `// LeetCode ${numStr}\n\n` : "";
}

// ============================================================================
// Exported boilerplate template functions.
// Each accepts `fnName` (camelCase), optional `initialCases` code string,
// optional `sig` (inferred SignatureInfo), and optional `lcNumber`.
// ============================================================================

// 1. STANDARD SOLUTION TEMPLATE (Arrays, Strings, Math, etc.)
export function getStandardTemplate(
  fnName: string,
  initialCases?: string,
  sig?: SignatureInfo,
  lcNumber?: string | number
): string {
  const cases = initialCases || "  { input: [[1, 2, 3]], output: 0 },";
  const params = sig?.paramsCode || "nums: number[]";
  const retType = sig?.returnType || "number";
  const retVal = sig?.defaultReturn || "0";
  const comment = formatLcComment(lcNumber);

  return `import { runTests, type TestCase } from "dsa-runner";

${comment}function ${fnName}(${params}): ${retType} {
  return ${retVal};
}

const cases: TestCase<typeof ${fnName}>[] = [
${cases}
];

runTests(${fnName}, cases);
`;
}

// 2. LINKED LIST TEMPLATE
export function getLinkedListTemplate(
  fnName: string,
  initialCases?: string,
  sig?: SignatureInfo,
  lcNumber?: string | number
): string {
  const cases =
    initialCases ||
    `  {
    input: [createLinkedList([1, 2, 3])],
    output: createLinkedList([1, 2, 3]),
  },`;
  const params = sig?.paramsCode || "head: ListNode | null";
  const retType = sig?.returnType || "ListNode | null";
  const retVal = sig?.defaultReturn || "head";
  const comment = formatLcComment(lcNumber);

  return `import { runTests, type TestCase } from "dsa-runner";
import { createLinkedList, ListNode } from "dsa-runner/ds/linked-list";

${comment}function ${fnName}(${params}): ${retType} {
  return ${retVal};
}

// Note: smartCompare automatically compares Linked Lists recursively!
const cases: TestCase<typeof ${fnName}>[] = [
${cases}
];

runTests(${fnName}, cases);
`;
}

// 3. CYCLIC LINKED LIST TEMPLATE (e.g. LC 141 - Linked List Cycle)
export function getCyclicLinkedListTemplate(
  fnName: string,
  initialCases?: string,
  _sig?: SignatureInfo,
  lcNumber?: string | number
): string {
  const comment = formatLcComment(lcNumber);
  const cases =
    initialCases ||
    `  { input: [createCyclicLinkedList([3, 2, 0, -4], 1)], output: true },
  { input: [createCyclicLinkedList([1, 2], 0)],        output: true },
  { input: [createCyclicLinkedList([1], -1)],           output: false },`;

  return `import { runTests, type TestCase } from "dsa-runner";
import { createCyclicLinkedList, ListNode } from "dsa-runner/ds/linked-list";

${comment}function ${fnName}(head: ListNode | null): boolean {
  return false;
}

// createCyclicLinkedList(values, pos):
//   pos = 0-based index where the tail connects back to  (-1 = no cycle)
// e.g. [3,2,0,-4] with pos=1 → tail (-4) points back to node at index 1 (value 2)
const cases: TestCase<typeof ${fnName}>[] = [
${cases}
];

runTests(${fnName}, cases);
`;
}

// 4. BINARY TREE TEMPLATE
export function getBinaryTreeTemplate(
  fnName: string,
  initialCases?: string,
  sig?: SignatureInfo,
  lcNumber?: string | number
): string {
  const cases =
    initialCases ||
    `  {
    input: [createBinaryTree([1, null, 2, 3])],
    output: createBinaryTree([1, null, 2, 3]),
  },`;
  const params = sig?.paramsCode || "root: TreeNode | null";
  const retType = sig?.returnType || "TreeNode | null";
  const retVal = sig?.defaultReturn || "root";
  const comment = formatLcComment(lcNumber);

  return `import { runTests, type TestCase } from "dsa-runner";
import { createBinaryTree, TreeNode } from "dsa-runner/ds/tree";

${comment}function ${fnName}(${params}): ${retType} {
  return ${retVal};
}

// Note: smartCompare automatically compares Binary Trees recursively!
const cases: TestCase<typeof ${fnName}>[] = [
${cases}
];

runTests(${fnName}, cases);
`;
}

// 5. GRAPH TEMPLATE
export function getGraphTemplate(
  fnName: string,
  initialCases?: string,
  sig?: SignatureInfo,
  lcNumber?: string | number
): string {
  const cases =
    initialCases ||
    `  {
    input: [createGraph([[2, 4], [1, 3], [2, 4], [1, 3]])],
    output: createGraph([[2, 4], [1, 3], [2, 4], [1, 3]]),
  },
  // Or use an adjacency map (explicit node values as keys):
  // input: [createGraph({ 0: [1, 5], 1: [0], 5: [0], 2: [3], 3: [2] })],`;
  const params = sig?.paramsCode || "node: GraphNode | null";
  const retType = sig?.returnType || "GraphNode | null";
  const retVal = sig?.defaultReturn || "node";
  const comment = formatLcComment(lcNumber);

  return `import { runTests, type TestCase } from "dsa-runner";
import { createGraph, GraphNode } from "dsa-runner/ds/graph";

${comment}function ${fnName}(${params}): ${retType} {
  return ${retVal};
}

// Note: smartCompare automatically handles cycles and compares Graph structures!
const cases: TestCase<typeof ${fnName}>[] = [
${cases}
];

runTests(${fnName}, cases);
`;
}

// 6. CLASS DESIGN / SYSTEM DESIGN TEMPLATE
export function getClassDesignTemplate(
  fnName: string,
  initialCases?: string,
  sig?: SignatureInfo,
  lcNumber?: string | number
): string {
  const className = sig?.className || fnName.charAt(0).toUpperCase() + fnName.slice(1);
  const classBody =
    sig?.classCode ||
    `  // Implement class here...
  push(val: number): void {}
  pop(): void {}
  top(): number { return 0; }
  getMin(): number { return 0; }`;
  const cases =
    initialCases ||
    `  {
    operations: ["${className}", "push", "push", "getMin", "pop", "top", "getMin"],
    args: [[], [-2], [0], [], [], [], []],
    expected: [null, null, null, -2, null, -2, -2],
  },`;
  const comment = formatLcComment(lcNumber);

  return `import { runClassTests } from "dsa-runner";

${comment}class ${className} {
${classBody}
}

runClassTests(${className}, [
${cases}
]);
`;
}

// 7. MULTI-PARAM TREE TEMPLATE (e.g. LCA, path problems)
export function getMultiParamTreeTemplate(
  fnName: string,
  initialCases?: string,
  sig?: SignatureInfo,
  lcNumber?: string | number
): string {
  const comment = formatLcComment(lcNumber);
  const params =
    sig?.paramsCode ||
    `
  root: TreeNode | null,
  p: TreeNode | null,
  q: TreeNode | null,
`;
  const retType = sig?.returnType || "TreeNode | null";
  const retVal = sig?.defaultReturn || "root";

  const hasCustomCases = Boolean(initialCases);
  const decls = hasCustomCases
    ? (sig?.declarations ? `${sig.declarations}\n\n` : "")
    : "const tree1 = createBinaryTree([6, 2, 8, 0, 4, 7, 9, null, null, 3, 5])!;\n\n";
  const cases =
    initialCases ||
    `  {
    input: [tree1, tree1.find(2), tree1.find(8)],
    output: tree1.find(6),
  },`;

  return `import { runTests, type TestCase } from "dsa-runner";
import { createBinaryTree, TreeNode } from "dsa-runner/ds/tree";

${comment}function ${fnName}(${params}): ${retType} {
  return ${retVal};
}

// IMPORTANT: p and q must be references into the same tree instance (root).
// Use root.find(val) to locate the node — do NOT create separate trees.
// visualizeInput renders the full tree with p and q highlighted in color.
${decls}const cases: TestCase<typeof ${fnName}>[] = [
${cases}
];

runTests(${fnName}, cases, { visualizeInput: true });
`;
}

// 8. COMPARE TEMPLATE (multiple implementations side-by-side)
export function getCompareTemplate(
  fnName: string,
  initialCases?: string,
  sig?: SignatureInfo,
  lcNumber?: string | number
): string {
  const cases = initialCases || "  { input: [[1, 2, 3]], output: 0 },";
  const params = sig?.paramsCode || "nums: number[]";
  const retType = sig?.returnType || "number";
  const retVal = sig?.defaultReturn || "0";
  const comment = formatLcComment(lcNumber);
  const BF  = `${fnName}_BF`;
  const OPT = `${fnName}_OPT`;

  return `import { runCompare, runTests, type TestCase } from "dsa-runner";

${comment}// Brute-Force
function ${BF}(${params}): ${retType} {
  return ${retVal};
}

// Optimal
function ${OPT}(${params}): ${retType} {
  return ${retVal};
}

const cases: TestCase<typeof ${OPT}>[] = [
${cases}
];

runTests(${OPT}, cases);
runCompare([${BF}, ${OPT}], cases);
`;
}

// ============================================================================
// Template registry for use in the CLI
// ============================================================================
export type TemplateFn = (
  fnName: string,
  initialCases?: string,
  sig?: SignatureInfo,
  lcNumber?: string | number
) => string;

export interface TemplateDefinition {
  label: string;
  hint?: string;
  value: string;
  fn: TemplateFn;
}

export const TEMPLATES: readonly TemplateDefinition[] = [
  {
    label: "Standard",
    hint: "arrays, strings, math",
    value: "standard",
    fn: getStandardTemplate,
  },
  {
    label: "Linked List",
    value: "linked-list",
    fn: getLinkedListTemplate,
  },
  {
    label: "Cyclic Linked List",
    value: "cyclic-linked-list",
    fn: getCyclicLinkedListTemplate,
  },
  {
    label: "Binary Tree",
    value: "binary-tree",
    fn: getBinaryTreeTemplate,
  },
  {
    label: "Graph",
    value: "graph",
    fn: getGraphTemplate,
  },
  {
    label: "Class Design",
    hint: "MinStack, LRU Cache, Trie",
    value: "class-design",
    fn: getClassDesignTemplate,
  },
  {
    label: "Multi-Param Tree",
    hint: "LCA, path problems",
    value: "multi-param-tree",
    fn: getMultiParamTreeTemplate,
  },
  {
    label: "Compare",
    hint: "benchmark multiple implementations",
    value: "compare",
    fn: getCompareTemplate,
  },
] as const;

export type TemplateValue = (typeof TEMPLATES)[number]["value"];
