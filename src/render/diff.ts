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
export function renderArrayDiff(
  actualInput: unknown,
  expectedInput: unknown,
): { expLine: string; gotLine: string; hint: string } {
  const actual = Array.from((actualInput ?? []) as any[]);
  const expected = Array.from((expectedInput ?? []) as any[]);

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
    } else {
      if (!hint) {
        hint = `index [${i}]: expected ${JSON.stringify(e)}, got ${JSON.stringify(a)}`;
      }
      expParts.push(chalk.green.bold(JSON.stringify(e)));
      gotParts.push(chalk.red.bold(JSON.stringify(a)));
    }
  }

  // Handle remaining expected elements if actual is shorter
  for (let i = minLen; i < expected.length; i++) {
    expParts.push(chalk.green.bold(JSON.stringify(expected[i])));
  }

  // Handle remaining actual elements if actual is longer
  for (let i = minLen; i < actual.length; i++) {
    gotParts.push(chalk.red.bold(JSON.stringify(actual[i])));
  }

  if (actual.length !== expected.length) {
    if (!hint) {
      hint = `length mismatch — expected ${expected.length} elements, got ${actual.length}`;
    }
  }

  return {
    expLine: `[${expParts.join(", ")}]`,
    gotLine: `[${gotParts.join(", ")}]`,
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
    return renderArrayDiff(actual, expected);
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
