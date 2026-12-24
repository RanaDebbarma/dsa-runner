import chalk from "chalk";
import { ListNode } from "#ds/linked-list.js";
import { TreeNode, binaryTreeToArray } from "#ds/tree.js";
import { GraphNode } from "#ds/graph.js";
import { smartCompare } from "#utils/compare.js";
import {
  serializeForDisplay,
  treeToString,
  graphToString,
  TreeHighlightMap,
  isChessBoard,
  isChessBoardList,
  chessBoardsToString,
  matrixToString,
  isMatrixGrid,
  isForceableGrid,
  normalizeGridMatrix,
  GridMode,
  GridMapping,
  VisualizeAs,
} from "#render/display.js";

/**
 * Helper to check if a value is an Array or TypedArray (e.g. Int32Array).
 */
function isArrayLike(val: any): boolean {
  return Array.isArray(val) || (ArrayBuffer.isView(val) && !(val instanceof DataView));
}

/**
 * Renders two arrays/typed-arrays as inline colored strings.
 * Matching elements are green, mismatched elements are red (Received) / green bold (Expected).
 * Returns { expLine, gotLine, hint } where hint is a short text label.
 */
function is2DPrimitiveArray(arr: any[]): boolean {
  return (
    arr.length > 0 &&
    Array.isArray(arr[0]) &&
    arr.every(
      (row) => Array.isArray(row) && row.every((v) => v === null || typeof v !== "object"),
    )
  );
}

function renderUnorderedArrayDiff(
  actual: any[],
  expected: any[],
  indexPath: string = "",
): { expLine: string; gotLine: string; hint: string } {
  const is2D =
    (actual.length > 0 && Array.isArray(actual[0])) ||
    (expected.length > 0 && Array.isArray(expected[0]));

  const expMatched = new Array<boolean>(expected.length).fill(false);
  const actMatched = new Array<boolean>(actual.length).fill(false);

  for (let i = 0; i < actual.length; i++) {
    for (let j = 0; j < expected.length; j++) {
      if (expMatched[j]) continue;
      if (smartCompare(actual[i], expected[j], undefined, { unordered: true })) {
        actMatched[i] = true;
        expMatched[j] = true;
        break;
      }
    }
  }

  const unmatchedExpIdx: number[] = [];
  const unmatchedActIdx: number[] = [];
  for (let j = 0; j < expected.length; j++) if (!expMatched[j]) unmatchedExpIdx.push(j);
  for (let i = 0; i < actual.length; i++) if (!actMatched[i]) unmatchedActIdx.push(i);

  // If every element matched unordered, the failure must be an order mismatch.
  // Fall back to ordered diffing so we never render an all-green failing diff.
  if (unmatchedExpIdx.length === 0 && unmatchedActIdx.length === 0) {
    return renderOrderedArrayDiff(actual, expected, indexPath);
  }

  const expParts = expected.map((e, j) =>
    expMatched[j] ? chalk.green(JSON.stringify(e)) : chalk.magenta(JSON.stringify(e)),
  );
  const gotParts = actual.map((a, i) =>
    actMatched[i] ? chalk.green(JSON.stringify(a)) : chalk.red(JSON.stringify(a)),
  );

  let hint = "";
  // If there is exactly one unmatched pair of nested arrays, diff them element-wise (unordered)
  if (
    is2D &&
    unmatchedExpIdx.length === 1 &&
    unmatchedActIdx.length === 1 &&
    isArrayLike(expected[unmatchedExpIdx[0]]) &&
    isArrayLike(actual[unmatchedActIdx[0]])
  ) {
    const ej = unmatchedExpIdx[0];
    const ai = unmatchedActIdx[0];
    const nested = renderUnorderedArrayDiff(
      Array.from(actual[ai]),
      Array.from(expected[ej]),
      `${indexPath}[${ai}]`,
    );
    expParts[ej] = nested.expLine;
    gotParts[ai] = nested.gotLine;
    hint = nested.hint;
  }

  if (!hint) {
    if (actual.length !== expected.length) {
      hint = indexPath
        ? `length mismatch at ${indexPath} — expected ${expected.length} elements, got ${actual.length}`
        : `length mismatch — expected ${expected.length} elements, got ${actual.length}`;
    } else if (unmatchedExpIdx.length > 0 || unmatchedActIdx.length > 0) {
      const parts: string[] = [];
      if (unmatchedExpIdx.length > 0) {
        parts.push(`missing ${JSON.stringify(expected[unmatchedExpIdx[0]])}`);
      }
      if (unmatchedActIdx.length > 0) {
        parts.push(`unexpected ${JSON.stringify(actual[unmatchedActIdx[0]])}`);
      }
      hint = indexPath ? `${indexPath}: ${parts.join(", ")}` : parts.join(", ");
    }
  }

  const sep = indexPath ? "," : ", ";
  return {
    expLine: `[${expParts.join(sep)}]`,
    gotLine: `[${gotParts.join(sep)}]`,
    hint,
  };
}

export function renderArrayDiff(
  actualInput: unknown,
  expectedInput: unknown,
  indexPath: string = "",
  unordered: boolean = false,
): { expLine: string; gotLine: string; hint: string } {
  const actual = Array.from((actualInput ?? []) as any[]);
  const expected = Array.from((expectedInput ?? []) as any[]);

  if (
    unordered ||
    (indexPath === "" &&
      is2DPrimitiveArray(actual) &&
      is2DPrimitiveArray(expected) &&
      !isMatrixGrid(actual) &&
      !isMatrixGrid(expected))
  ) {
    return renderUnorderedArrayDiff(actual, expected, indexPath);
  }

  return renderOrderedArrayDiff(actual, expected, indexPath);
}

function renderOrderedArrayDiff(
  actual: any[],
  expected: any[],
  indexPath: string = "",
): { expLine: string; gotLine: string; hint: string } {
  const expParts: string[] = [];
  const gotParts: string[] = [];
  let hint = "";

  const minLen = Math.min(actual.length, expected.length);

  for (let i = 0; i < minLen; i++) {
    const a = actual[i];
    const e = expected[i];
    const match = smartCompare(a, e);

    if (match) {
      expParts.push(chalk.green(JSON.stringify(e)));
      gotParts.push(chalk.green(JSON.stringify(a)));
    } else if (isArrayLike(a) && isArrayLike(e)) {
      const nestedPath = `${indexPath}[${i}]`;
      const nested = renderArrayDiff(a, e, nestedPath);
      if (!hint && nested.hint) {
        hint = nested.hint;
      }
      expParts.push(nested.expLine);
      gotParts.push(nested.gotLine);
    } else {
      if (!hint) {
        hint = `index ${indexPath}[${i}]: expected ${JSON.stringify(e)}, got ${JSON.stringify(a)}`;
      }
      expParts.push(chalk.green(JSON.stringify(e)));
      gotParts.push(chalk.red(JSON.stringify(a)));
    }
  }

  // Handle remaining expected elements if actual is shorter (missing)
  for (let i = minLen; i < expected.length; i++) {
    expParts.push(chalk.magenta(JSON.stringify(expected[i])));
  }

  // Handle remaining actual elements if actual is longer
  for (let i = minLen; i < actual.length; i++) {
    gotParts.push(chalk.red(JSON.stringify(actual[i])));
  }

  if (actual.length !== expected.length) {
    if (!hint) {
      hint = indexPath
        ? `length mismatch at ${indexPath} — expected ${expected.length} elements, got ${actual.length}`
        : `length mismatch — expected ${expected.length} elements, got ${actual.length}`;
    }
  }

  const sep = indexPath ? "," : ", ";
  return {
    expLine: `[${expParts.join(sep)}]`,
    gotLine: `[${gotParts.join(sep)}]`,
    hint,
  };
}

/**
 * Renders two linked lists as inline colored strings.
 * Matching nodes are green, mismatched nodes are red(got)/green bold(expected).
 */
export function renderListDiff(
  actual: ListNode | null,
  expected: ListNode | null,
): { expLine: string; gotLine: string; hint: string } {
  const expParts: string[] = [];
  const gotParts: string[] = [];
  let hint = "";

  let a: ListNode | null = actual;
  let e: ListNode | null = expected;
  let idx = 0;
  const visitedA = new Set<ListNode>();
  const visitedE = new Set<ListNode>();

  while (a || e) {
    if (a && visitedA.has(a)) { expParts.push(chalk.gray("(cycle)")); gotParts.push(chalk.gray("(cycle)")); break; }
    if (e && visitedE.has(e)) { expParts.push(chalk.gray("(cycle)")); gotParts.push(chalk.gray("(cycle)")); break; }
    if (a) visitedA.add(a);
    if (e) visitedE.add(e);

    const match = a && e && a.val === e.val;
    if (match) {
      expParts.push(chalk.green(String(e!.val)));
      gotParts.push(chalk.green(String(a!.val)));
    } else {
      if (!hint) {
        if (!a) hint = `node [${idx}]: expected ${e!.val}, got (end of list)`;
        else if (!e) hint = `node [${idx}]: expected (end of list), got ${a.val}`;
        else hint = `node [${idx}]: expected ${e.val}, got ${a.val}`;
      }
      if (e) expParts.push(chalk.green.bold(String(e.val)));
      if (a) gotParts.push(chalk.red.bold(String(a.val)));
    }

    a = a?.next ?? null;
    e = e?.next ?? null;
    idx++;
  }

  const arrow = chalk.gray(" → ");
  return {
    expLine: expParts.join(arrow) + chalk.gray(" → null"),
    gotLine: gotParts.join(arrow) + chalk.gray(" → null"),
    hint,
  };
}

/**
 * Helper to traverse actual and expected tree nodes in parallel
 * and build highlight maps for diff rendering.
 */
function buildTreeDiffMaps(
  actual: TreeNode | null,
  expected: TreeNode | null,
): {
  actualHighlights: TreeHighlightMap;
  expectedHighlights: TreeHighlightMap;
} {
  const actualHighlights: TreeHighlightMap = new Map();
  const expectedHighlights: TreeHighlightMap = new Map();

  function traverse(a: TreeNode | null, e: TreeNode | null) {
    if (!a && !e) return;

    if (a && e) {
      const match = a.val === e.val;
      actualHighlights.set(a, { color: match ? chalk.cyan : chalk.red.bold });
      expectedHighlights.set(e, { color: match ? chalk.cyan : chalk.green.bold });
      traverse(a.left, e.left);
      traverse(a.right, e.right);
    } else if (a) {
      actualHighlights.set(a, { color: chalk.red.bold });
      traverse(a.left, null);
      traverse(a.right, null);
    } else if (e) {
      expectedHighlights.set(e, { color: chalk.green.bold });
      traverse(null, e.left);
      traverse(null, e.right);
    }
  }

  traverse(actual, expected);
  return { actualHighlights, expectedHighlights };
}

/**
 * Renders two binary trees as node-by-node colored ASCII tree diagrams.
 * Matching nodes are green, mismatched nodes are red (Received) / bold green (Expected).
 */
export function renderTreeDiff(
  actual: TreeNode | null,
  expected: TreeNode | null,
): { expLine: string; gotLine: string; hint: string } {
  const { actualHighlights, expectedHighlights } = buildTreeDiffMaps(actual, expected);

  const expLine = treeToString(expected, true, expectedHighlights);
  const gotLine = treeToString(actual, true, actualHighlights);

  const actualArr = binaryTreeToArray(actual);
  const expectedArr = binaryTreeToArray(expected);

  let hint = "";
  const maxLen = Math.max(actualArr.length, expectedArr.length);
  for (let i = 0; i < maxLen; i++) {
    const act = actualArr[i];
    const exp = expectedArr[i];
    if (act !== exp) {
      hint = `tree node mismatch at index [${i}]: expected ${exp ?? "null"}, got ${act ?? "null"}`;
      break;
    }
  }

  return { expLine, gotLine, hint };
}

export interface DiffOptions {
  actualInput?: any[];
  visualizeOutput?: boolean;
  visualizeAs?: VisualizeAs;
  gridMode?: GridMode;
  gridMapping?: GridMapping;
  forceGrid?: boolean;
  forceGraph?: boolean;
  isDirected?: boolean;
  reverseEdges?: boolean;
  unordered?: boolean;
}

/**
 * Renders diff between two 2D matrix grids, highlighting mismatched cells in red/green.
 */
export function renderMatrixDiff(
  actual: any[][],
  expected: any[][],
  gridMode?: GridMode,
  gridMapping?: GridMapping,
): { expLine: string; gotLine: string; hint: string } {
  const resolvedMode: GridMode = gridMode && gridMode !== "none" ? gridMode : "auto";
  const mismatchRef: { current: { r: number; c: number; exp: any; got: any } | null } = { current: null };

  const sameDimensions =
    actual.length === expected.length &&
    actual.length > 0 &&
    Array.isArray(actual[0]) &&
    Array.isArray(expected[0]) &&
    actual[0].length === expected[0].length;

  if (sameDimensions) {
    const expLine = matrixToString(expected, {
      mode: resolvedMode,
      gridMapping,
      cellFormatter: (val, label, r, c, defaultStr) => {
        if (actual[r] && !smartCompare(actual[r][c], val)) {
          if (!mismatchRef.current) mismatchRef.current = { r, c, exp: val, got: actual[r][c] };
          return chalk.green.bold(label);
        }
        return defaultStr;
      },
    });

    const gotLine = matrixToString(actual, {
      mode: resolvedMode,
      gridMapping,
      cellFormatter: (val, label, r, c, defaultStr) => {
        if (expected[r] && !smartCompare(expected[r][c], val)) {
          return chalk.red.bold(label);
        }
        return defaultStr;
      },
    });

    const hint = mismatchRef.current
      ? `cell [${mismatchRef.current.r}, ${mismatchRef.current.c}]: expected ${JSON.stringify(mismatchRef.current.exp)}, got ${JSON.stringify(mismatchRef.current.got)}`
      : "";

    return { expLine, gotLine, hint };
  }

  return {
    expLine: matrixToString(expected, { mode: resolvedMode, gridMapping }),
    gotLine: matrixToString(actual, { mode: resolvedMode, gridMapping }),
    hint: `dimensions mismatch — expected ${expected.length}x${expected[0]?.length ?? 0}, got ${actual.length}x${actual[0]?.length ?? 0}`,
  };
}

/**
 * Main diff renderer. Returns { expLine, gotLine, hint } for any value pair.
 * Falls back to plain serializeForDisplay when no structured diff is possible.
 */
export function renderDiff(
  actual: unknown,
  expected: unknown,
  options?: DiffOptions,
): { expLine: string; gotLine: string; hint: string } {
  const forceGraph = options?.visualizeAs === "graph" || Boolean(options?.forceGraph);
  const forceGrid = options?.visualizeAs === "grid" || Boolean(options?.forceGrid);

  // Forced graph diff (when visualizeAs === "graph" or forceGraph is true)
  if (options?.visualizeOutput !== false && forceGraph) {
    const isExpEdgeList = Array.isArray(expected) && expected.length > 0 && Array.isArray(expected[0]);
    const isActEdgeList = Array.isArray(actual) && actual.length > 0 && Array.isArray(actual[0]);
    if (isExpEdgeList || isActEdgeList) {
      return {
        expLine: isExpEdgeList ? serializeForDisplay(expected, options) : chalk.green(serializeForDisplay(expected, { ...options, visualizeOutput: false })),
        gotLine: isActEdgeList ? serializeForDisplay(actual, options) : chalk.red(serializeForDisplay(actual, { ...options, visualizeOutput: false })),
        hint: "",
      };
    }
  }

  // Chessboard & Matrix Grid diff (only if visualizeOutput !== false and gridMode !== "none")
  if (options?.visualizeOutput !== false && options?.gridMode !== "none") {
    // Chessboard list diff (e.g. N-Queens solution sets) — check before isMatrixGrid
    // because string[][] solutions also match isMatrixGrid.
    if (!forceGrid && (isChessBoardList(expected) || isChessBoardList(actual))) {
      const expLine = isChessBoardList(expected)
        ? chessBoardsToString(expected)
        : serializeForDisplay(expected, options);
      const gotLine = isChessBoardList(actual)
        ? chessBoardsToString(actual)
        : serializeForDisplay(actual, options);
      let hint = "";
      if (Array.isArray(actual) && Array.isArray(expected) && actual.length !== expected.length) {
        hint = `expected ${expected.length} solution(s), got ${actual.length}`;
      }
      return { expLine, gotLine, hint };
    }

    // Single chessboard diff
    if (!forceGrid && (isChessBoard(expected) || isChessBoard(actual))) {
      const expLine = isChessBoard(expected)
        ? matrixToString(expected, { mode: "chess" })
        : serializeForDisplay(expected, options);
      const gotLine = isChessBoard(actual)
        ? matrixToString(actual, { mode: "chess" })
        : serializeForDisplay(actual, options);
      return { expLine, gotLine, hint: "" };
    }

    const isExpGrid = isMatrixGrid(expected, options?.actualInput) || Boolean(forceGrid && isForceableGrid(expected));
    const isActGrid = isMatrixGrid(actual, options?.actualInput) || Boolean(forceGrid && isForceableGrid(actual));

    if (isExpGrid && isActGrid) {
      return renderMatrixDiff(
        forceGrid ? normalizeGridMatrix(actual) : (actual as any[][]),
        forceGrid ? normalizeGridMatrix(expected) : (expected as any[][]),
        options?.gridMode,
        options?.gridMapping,
      );
    }
    if (isExpGrid && !isActGrid) {
      const expLine = matrixToString(
        forceGrid ? normalizeGridMatrix(expected) : (expected as any[][]),
        {
          mode: options?.gridMode ?? "auto",
          gridMapping: options?.gridMapping,
        },
      );
      const { gotLine, hint } = renderDiff(actual, expected, { ...options, visualizeOutput: false });
      return { expLine, gotLine, hint };
    }
    if (!isExpGrid && isActGrid) {
      const gotLine = matrixToString(
        forceGrid ? normalizeGridMatrix(actual) : (actual as any[][]),
        {
          mode: options?.gridMode ?? "auto",
          gridMapping: options?.gridMapping,
        },
      );
      const { expLine, hint } = renderDiff(actual, expected, { ...options, visualizeOutput: false });
      return { expLine, gotLine, hint };
    }
  }

  // Array / TypedArray diff
  if (isArrayLike(actual) && isArrayLike(expected)) {
    return renderArrayDiff(actual, expected, "", Boolean(options?.unordered));
  }

  // Linked list diff
  if (actual instanceof ListNode || expected instanceof ListNode) {
    return renderListDiff(
      actual instanceof ListNode ? actual : null,
      expected instanceof ListNode ? expected : null,
    );
  }

  // Tree diff
  if (actual instanceof TreeNode || expected instanceof TreeNode) {
    return renderTreeDiff(
      actual instanceof TreeNode ? actual : null,
      expected instanceof TreeNode ? expected : null,
    );
  }

  // Graph diff
  if (actual instanceof GraphNode || expected instanceof GraphNode) {
    return {
      expLine: chalk.green(graphToString(expected instanceof GraphNode ? expected : null)),
      gotLine: chalk.red(graphToString(actual instanceof GraphNode ? actual : null)),
      hint: "",
    };
  }

  // String: highlight matching chars in green, first mismatch in red/bold green
  if (typeof actual === "string" && typeof expected === "string") {
    const len = Math.max(actual.length, expected.length);
    let hint = "";
    let expLine = '"';
    let gotLine = '"';
    for (let i = 0; i < len; i++) {
      const ec = expected[i], ac = actual[i];
      if (ec === ac) {
        expLine += chalk.green(ec ?? "");
        gotLine += chalk.green(ac ?? "");
      } else {
        if (!hint) hint = `char [${i}]: expected ${ec !== undefined ? `'${ec}'` : "(end)"}, got ${ac !== undefined ? `'${ac}'` : "(end)"}`;
        expLine += ec !== undefined ? chalk.green.bold(ec) : "";
        gotLine += ac !== undefined ? chalk.red.bold(ac)   : "";
      }
    }
    return { expLine: expLine + '"', gotLine: gotLine + '"', hint };
  }

  // Fallback: plain display, no inline diff possible
  return {
    expLine: chalk.green(serializeForDisplay(expected)),
    gotLine: chalk.red(serializeForDisplay(actual)),
    hint: "",
  };
}
