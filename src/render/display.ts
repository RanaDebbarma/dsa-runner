import chalk from "chalk";
import { ListNode, linkedListToString, Node, randomListToArray } from "#ds/linked-list.js";
import { TreeNode, binaryTreeToArray } from "#ds/tree.js";
import { GraphNode, graphToAdjList } from "#ds/graph.js";

import { treeToString } from "./visualizers/tree.js";
import { matrixToString, isChessBoard, isChessBoardList, chessBoardsToString, isMatrixGrid, isForceableGrid, normalizeGridMatrix, stripAnsi, GridMode, GridMapping } from "./visualizers/grid.js";
import { planeToString, isPointList } from "./visualizers/plane.js";
import { graphToString, edgeListGraphToString, edgeListStringGraphToString, isStringEdgeList, isAdjacencyMap, adjMapToString } from "./visualizers/graph/index.js";

export * from "./visualizers/tree.js";
export * from "./visualizers/grid.js";
export * from "./visualizers/plane.js";
export * from "./visualizers/graph/index.js";

/**
 * Extracts the parameter names of a function at runtime.
 */
export function getParamNames(fn: Function): string[] {
  const fnStr = fn.toString().replace(/[\r\n\s]+/g, " ").trim();
  
  let paramsStr = "";
  const parenMatch = fnStr.match(/^(?:async\s+)?(?:function\s*[^(]*\s*)?\(([^)]*)\)/);
  if (parenMatch) {
    paramsStr = parenMatch[1];
  } else {
    const arrowMatch = fnStr.match(/^([^=]+)=>/);
    if (arrowMatch) {
      paramsStr = arrowMatch[1].trim();
    }
  }

  if (!paramsStr.trim()) return [];

  return paramsStr
    .split(",")
    .map((p) => {
      let name = p.split("=")[0].trim();
      name = name.replace(/\/\*.*?\*\//g, "").trim();
      return name;
    })
    .filter((p) => p !== "");
}

/**
 * Formats a value recursively into a clean, human-readable JSON/string format.
 * Automatically serializes ListNodes, TreeNodes, and GraphNodes as arrays/strings.
 */
export function formatValue(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (value instanceof ListNode) {
    return linkedListToString(value);
  }

  if (value instanceof Node) {
    return randomListToArray(value);
  }

  if (value instanceof TreeNode) {
    return binaryTreeToArray(value);
  }

  if (value instanceof GraphNode) {
    return graphToAdjList(value);
  }

  if (Array.isArray(value)) {
    return value.map(formatValue);
  }

  return value;
}

/**
 * Indents all lines of a multiline string except the first, to align with console labels.
 */
export function padMultiline(str: string, indentSize: number): string {
  const lines = str.split("\n");
  if (lines.length <= 1) return str;
  const padding = " ".repeat(indentSize);
  return lines[0] + "\n" + lines.slice(1).map(line => padding + line).join("\n");
}

/**
 * Indents ALL lines of a multiline string (including the first) uniformly.
 * Use this for standalone block outputs (trees, grids) where all lines must stay column-aligned.
 */
export function indentAll(str: string, indentSize: number): string {
  const padding = " ".repeat(indentSize);
  return str.split("\n").map(line => padding + line).join("\n");
}

export type VisualizeAs = "auto" | "grid" | "graph" | "plane";

export interface DisplayOptions {
  actualInput?: any[];
  visualizeOutput?: boolean;
  /** Explicitly choose how to visualize ambiguous 2D arrays ('auto' | 'grid' | 'graph' | 'plane'). */
  visualizeAs?: VisualizeAs;
  gridMode?: GridMode;
  gridMapping?: GridMapping;
  /** When true, forces 1D primitive arrays and non-square/small 2D arrays to render as an ASCII grid. */
  forceGrid?: boolean;
  /** When true, forces 2D numeric/string edge-list arrays to render as a graph. */
  forceGraph?: boolean;
  /** Graph direction for forced graph output rendering. */
  isDirected?: boolean;
  /** Reverse edge direction for forced graph output rendering. */
  reverseEdges?: boolean;
  /** Optional labels for each row when rendering as a grid. */
  rowLabels?: (string | number)[];
  /** Optional labels for each column when rendering as a grid. */
  colLabels?: (string | number)[];
  /** Color for single points (`●`) when rendering a plane. Accepts hex or chalk color name. */
  pointColor?: string;
  /** Color for duplicate-count points (`2`–`9`, `*`) when rendering a plane. Accepts hex or chalk color name. */
  dupColor?: string;
}

/**
 * Like formatValue but always returns a printable string (for inline display).
 * Uses visual structures for ListNodes, TreeNodes, GraphNodes, and Matrix Grids.
 */
export function serializeForDisplay(value: unknown, options?: DisplayOptions): string {
  if (value === null || value === undefined) return String(value);

  if (value instanceof ListNode)  return linkedListToString(value);
  if (value instanceof TreeNode)  return treeToString(value, true);
  if (value instanceof GraphNode) return graphToString(value);

  const forceGraph = options?.visualizeAs === "graph" || Boolean(options?.forceGraph);
  const forceGrid = options?.visualizeAs === "grid" || Boolean(options?.forceGrid);
  const forcePlane = options?.visualizeAs === "plane" || options?.gridMode === "plane";

  // Force 2D edge-list array to render as a graph
  if (
    options?.visualizeOutput !== false &&
    forceGraph &&
    Array.isArray(value) &&
    value.length > 0 &&
    Array.isArray(value[0])
  ) {
    if (isStringEdgeList(value)) return edgeListStringGraphToString(value, undefined, options?.isDirected);
    return edgeListGraphToString(value, undefined, undefined, options?.isDirected, options?.reverseEdges);
  }

  // Render string edge lists (e.g. [["w","x"],["x","y"]]) as a graph visualization (unless forced to grid/plane)
  if (!forceGrid && !forcePlane && isStringEdgeList(value)) return edgeListStringGraphToString(value);

  // Render adjacency maps (e.g. { 0: ["8","1"], a: ["b","c"] }) as a graph visualization
  if (isAdjacencyMap(value)) return adjMapToString(value);

  // Render chessboard or list of chessboards (e.g. N-Queens solutions)
  if (!forceGrid && isChessBoard(value)) return matrixToString(value, { mode: "chess" });
  if (!forceGrid && isChessBoardList(value)) return chessBoardsToString(value);

  // Render 2D Cartesian plane scatter plot when explicitly requested
  if (
    options?.visualizeOutput !== false &&
    forcePlane &&
    isPointList(value)
  ) {
    return planeToString(value, {
      pointColor: options?.pointColor,
      dupColor: options?.dupColor,
    });
  }

  // Render true 2D matrix grid (or forced 1D/2D grid) as ASCII table
  if (
    options?.visualizeOutput !== false &&
    options?.gridMode !== "none" &&
    (isMatrixGrid(value, options?.actualInput) || (forceGrid && isForceableGrid(value)))
  ) {
    const gridMatrix = forceGrid ? normalizeGridMatrix(value) : (value as any[][]);
    return matrixToString(gridMatrix, {
      mode: options?.gridMode ?? "auto",
      gridMapping: options?.gridMapping,
      rowLabels: options?.rowLabels,
      colLabels: options?.colLabels,
    });
  }

  if (typeof value === "string") return `"${value}"`;

  return JSON.stringify(formatValue(value)) ?? String(value);
}

/**
 * Pads a string to a visible width on the right (left-aligned text), respecting ANSI escape sequences.
 */
export function padEndVisible(text: string, targetWidth: number): string {
  const visibleLen = stripAnsi(text).length;
  const padLen = Math.max(0, targetWidth - visibleLen);
  return text + " ".repeat(padLen);
}

/**
 * Pads a string to a visible width on the left (right-aligned text), respecting ANSI escape sequences.
 */
export function padStartVisible(text: string, targetWidth: number): string {
  const visibleLen = stripAnsi(text).length;
  const padLen = Math.max(0, targetWidth - visibleLen);
  return " ".repeat(padLen) + text;
}

/**
 * Truncates a string to a maximum visible width, preserving ANSI escape sequences
 * and appending an ellipsis (`…`) when truncated.
 */
export function truncateVisible(text: string, maxWidth: number): string {
  if (maxWidth <= 0) return "";
  if (stripAnsi(text).length <= maxWidth) return text;
  if (maxWidth === 1) return "…";

  const ansiRegex = /\x1b\[[0-9;]*m/g;
  let visible = 0;
  let out = "";
  let i = 0;
  let hasAnsi = false;
  const limit = maxWidth - 1;

  while (i < text.length && visible < limit) {
    ansiRegex.lastIndex = i;
    const match = ansiRegex.exec(text);
    if (match && match.index === i) {
      out += match[0];
      i += match[0].length;
      hasAnsi = true;
    } else {
      out += text[i];
      i++;
      visible++;
    }
  }

  return out + (hasAnsi ? "\x1b[0m" : "") + "…";
}

/**
 * Draws a visual divider in the console with optional custom width.
 * Defaults to process.stdout.columns or 80.
 */
export function drawDivider(char = "─", width?: number, colorFn = chalk.hex('#5d5d5d')) {
  const termWidth = process.stdout.columns || 80;
  const w = width !== undefined ? Math.min(termWidth, width) : termWidth;
  console.log(colorFn(char.repeat(w)));
}

/**
 * Captures all console.log output within fn() as an array of raw strings.
 * Accurately splits embedded newlines so that multiline visualizers and tables
 * are handled line-by-line in column layouts.
 */
export function captureLines(fn: () => void): string[] {
  const lines: string[] = [];
  const origLog = console.log;
  (console as any).log = (...args: any[]) => {
    if (args.length === 0) {
      lines.push("");
      return;
    }
    const text = args.map(a => String(a)).join(" ");
    for (const sub of text.split("\n")) {
      lines.push(sub);
    }
  };
  try {
    fn();
  } finally {
    (console as any).log = origLog;
  }
  return lines;
}
