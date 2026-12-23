import chalk from "chalk";
import util from "node:util";
import { ListNode, Node } from "#ds/linked-list.js";
import { TreeNode } from "#ds/tree.js";
import { GraphNode } from "#ds/graph.js";
import {
  getParamNames,
  formatValue,
  serializeForDisplay,
  indentAll,
  treeToString,
  matrixToString,
  planeToString,
  isPointList,
  graphToString,
  edgeListGraphToString,
  edgeListStringGraphToString,
  isEdgeListParam,
  isStringEdgeList,
  containsTreeNode,
  TreeHighlightMap,
  GridMode,
  GridMapping,
  VisualizeAs,
  isForceableGrid,
  normalizeGridMatrix,
  detectGridMode,
  padEndVisible,
  stripAnsi,
} from "#render/display.js";
import { renderDiff } from "#render/diff.js";
import type { RenderedTestBlock } from "./types.js";

const DIRECTED_PARAM_REGEX = /directed|prereq|flight|dag|order|dependency|dependencies|topo/i;

export const GAP_X = "   "; // 3 spaces between cards (visually balances the 1-line vertical gap)
export const GAP_X_LEN = 3;

export function resolveIsDirected(
  paramName: string,
  testIsDirected?: boolean,
  suiteIsDirected?: boolean,
  fnName?: string,
): boolean {
  if (typeof testIsDirected === "boolean") {
    return testIsDirected;
  }
  if (typeof suiteIsDirected === "boolean") {
    return suiteIsDirected;
  }
  if (DIRECTED_PARAM_REGEX.test(paramName) || (fnName && DIRECTED_PARAM_REGEX.test(fnName))) {
    return true;
  }
  return false;
}

function wrapPlainText(text: string, width: number): string[] {
  const maxW = Math.max(8, width);
  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > maxW) {
    // Prefer breaking after a space or comma within the last half of the line
    const slice = remaining.slice(0, maxW);
    const breakAt = Math.max(
      slice.lastIndexOf(" "),
      slice.lastIndexOf(","),
    );
    const splitIdx = breakAt >= Math.floor(maxW / 2) ? breakAt + 1 : maxW;
    chunks.push(remaining.slice(0, splitIdx).trimEnd());
    remaining = remaining.slice(splitIdx).trimStart();
  }

  if (remaining.length > 0) {
    chunks.push(remaining);
  }
  return chunks;
}

function logWrappedStringInput(
  paramName: string,
  rawVal: unknown,
  serialized: string,
  maxWidth: number,
): void {
  const plainPrefix = `${paramName} = `;
  if (plainPrefix.length + serialized.length <= maxWidth) {
    console.log(`${chalk.cyan(paramName)} ${chalk.gray("=")} ${chalk.white(serialized)}`);
    return;
  }

  if (Array.isArray(rawVal) && rawVal.length > 0) {
    const isCompactPrimitives = rawVal.every(
      (el) => typeof el === "number" || typeof el === "boolean" || el === null,
    );

    console.log(`${chalk.cyan(paramName)} ${chalk.gray("=")} ${chalk.white("[")}`);
    if (isCompactPrimitives) {
      let current = "  ";
      for (let idx = 0; idx < rawVal.length; idx++) {
        const token = `${JSON.stringify(formatValue(rawVal[idx]))}${idx < rawVal.length - 1 ? ", " : ""}`;
        if (current.length > 2 && current.length + token.length > maxWidth) {
          console.log(chalk.white(current.trimEnd()));
          current = "  " + token;
        } else {
          current += token;
        }
      }
      if (current.trim().length > 0) {
        console.log(chalk.white(current.trimEnd()));
      }
    } else {
      for (let idx = 0; idx < rawVal.length; idx++) {
        const itemStr = JSON.stringify(formatValue(rawVal[idx]));
        const comma = idx < rawVal.length - 1 ? "," : "";
        const itemLine = `  ${itemStr}${comma}`;
        if (itemLine.length <= maxWidth) {
          console.log(chalk.white(itemLine));
        } else {
          for (const chunk of wrapPlainText(itemStr + comma, maxWidth - 2)) {
            console.log(chalk.white(`  ${chunk}`));
          }
        }
      }
    }
    console.log(chalk.white("]"));
    return;
  }

  const firstWidth = maxWidth - plainPrefix.length;
  if (firstWidth >= 16) {
    const firstSlice = serialized.slice(0, firstWidth);
    const breakAt = Math.max(firstSlice.lastIndexOf(" "), firstSlice.lastIndexOf(","));
    const splitIdx = breakAt >= Math.floor(firstWidth / 2) ? breakAt + 1 : firstWidth;
    const head = serialized.slice(0, splitIdx).trimEnd();
    const rest = serialized.slice(splitIdx).trimStart();
    console.log(`${chalk.cyan(paramName)} ${chalk.gray("=")} ${chalk.white(head)}`);
    if (rest.length > 0) {
      for (const chunk of wrapPlainText(rest, maxWidth - 2)) {
        console.log(chalk.white(`  ${chunk}`));
      }
    }
  } else {
    console.log(`${chalk.cyan(paramName)} ${chalk.gray("=")}`);
    for (const chunk of wrapPlainText(serialized, maxWidth - 2)) {
      console.log(chalk.white(`  ${chunk}`));
    }
  }
}

/**
 * Renders the visual and text input block for a single test case.
 * Handles tree subnode highlights, 2D grids, edge lists, and GraphNodes.
 */
export function renderInputBlock(
  fn: (...args: any[]) => any,
  input: any[],
  visualizeInput: boolean,
  showStringInput: boolean,
  testIsDirected?: boolean,
  suiteIsDirected?: boolean,
  testReverseEdges?: boolean,
  suiteReverseEdges?: boolean,
  testGridMode?: GridMode,
  suiteGridMode?: GridMode,
  testGridMapping?: GridMapping,
  suiteGridMapping?: GridMapping,
  testForceGrid?: boolean,
  suiteForceGrid?: boolean,
  testForceGraph?: boolean,
  suiteForceGraph?: boolean,
  testVisualizeAs?: VisualizeAs,
  suiteVisualizeAs?: VisualizeAs,
): void {
  const paramNames = getParamNames(fn);
  const formattedInputs = input.map(formatValue);

  if (paramNames.length !== input.length) {
    console.dir(formattedInputs, { depth: null });
    return;
  }

  for (let i = 0; i < input.length; i++) {
    const rawVal = input[i];
    const formattedVal = formattedInputs[i];
    const pName = paramNames[i] || `param${i + 1}`;
    const resolvedDirected = resolveIsDirected(pName, testIsDirected, suiteIsDirected, fn.name);
    const resolvedGridMode = testGridMode ?? suiteGridMode ?? "auto";
    const resolvedForceGrid = testForceGrid ?? suiteForceGrid ?? false;
    const resolvedForceGraph = testForceGraph ?? suiteForceGraph ?? false;
    const resolvedVisualizeAs = testVisualizeAs ?? suiteVisualizeAs ?? "auto";

    const is2DArray = Array.isArray(rawVal) && rawVal.length > 0 && Array.isArray(rawVal[0]);
    const isForceable1DGrid = !is2DArray && (resolvedForceGrid || resolvedVisualizeAs === "grid") && isForceableGrid(rawVal);

    const shouldRenderGraph =
      visualizeInput &&
      is2DArray &&
      (resolvedVisualizeAs === "graph" ||
        (resolvedVisualizeAs === "auto" &&
          (resolvedForceGraph ||
            (!resolvedForceGrid &&
              (resolvedGridMode === "auto" || resolvedGridMode === "none") &&
              (isStringEdgeList(rawVal) || isEdgeListParam(pName, rawVal))))));

    if (visualizeInput) {
      if (i === 0) {
        const treeParams: { idx: number; name: string; node: TreeNode }[] = [];
        for (let j = 0; j < input.length; j++) {
          if (input[j] instanceof TreeNode) {
            treeParams.push({ idx: j, name: paramNames[j] || `param${j + 1}`, node: input[j] });
          }
        }

        if (treeParams.length > 0) {
          const primaryTree = treeParams[0];
          const subnodeHighlights: TreeHighlightMap = new Map();
          const colors = [chalk.green, chalk.yellow, chalk.magenta];

          for (let j = 1; j < treeParams.length; j++) {
            const tp = treeParams[j];
            if (containsTreeNode(primaryTree.node, tp.node)) {
              subnodeHighlights.set(tp.node, {
                label: tp.name,
                color: colors[(j - 1) % colors.length],
              });
            }
          }

          if (subnodeHighlights.size > 0) {
            console.log(chalk.gray(`${primaryTree.name}:`));
            console.log(indentAll(treeToString(primaryTree.node, true, subnodeHighlights), 2));
            console.log();
          } else {
            for (const tp of treeParams) {
              console.log(chalk.gray(`${tp.name}:`));
              console.log(indentAll(treeToString(tp.node, true), 2));
              console.log();
            }
          }
        }
      }

      if (is2DArray || isForceable1DGrid) {
        if (shouldRenderGraph) {
          const resolvedReverse = testReverseEdges ?? suiteReverseEdges ?? false;
          if (isStringEdgeList(rawVal)) {
            console.log(edgeListStringGraphToString(rawVal, pName, resolvedDirected));
          } else {
            console.log(edgeListGraphToString(rawVal, pName, undefined, resolvedDirected, resolvedReverse));
          }
          console.log();
        } else if (
          (resolvedVisualizeAs === "plane" || (resolvedVisualizeAs === "auto" && resolvedGridMode === "plane")) &&
          isPointList(rawVal)
        ) {
          const modeLabel = `${chalk.gray("mode: ")}${chalk.cyan("plane")}`;
          console.log(`${chalk.gray(`${pName} (${rawVal.length} pts · `)}${modeLabel}${chalk.gray("):")}`);
          console.log(indentAll(planeToString(rawVal), 2));
          console.log();
        } else if (resolvedGridMode !== "none" || resolvedForceGrid || resolvedVisualizeAs === "grid") {
          const gridMatrix = is2DArray ? rawVal : normalizeGridMatrix(rawVal);
          const effectiveMode = resolvedGridMode === "auto" || resolvedGridMode === "none"
            ? detectGridMode(gridMatrix)
            : resolvedGridMode;
          const effectiveGridMapping = testGridMapping ?? suiteGridMapping;
          const modeColor =
            effectiveMode === "board" ? chalk.hex("#ffeaa7") :
            effectiveMode === "maze" ? chalk.hex("#00cec9") :
            effectiveMode === "binary" ? chalk.hex("#55efc4") :
            effectiveMode === "sudoku" ? chalk.hex("#fdcb6e") :
            effectiveMode === "chess" ? chalk.hex("#f1c40f") :
            chalk.cyan;

          const modeLabel = resolvedGridMode === "auto" || resolvedGridMode === "none"
            ? `${chalk.gray("auto: ")}${modeColor(effectiveMode)}`
            : `${chalk.gray("mode: ")}${modeColor(resolvedGridMode)}`;

          console.log(`${chalk.gray(`${pName} (${gridMatrix.length}x${gridMatrix[0].length} · `)}${modeLabel}${chalk.gray("):")}`);
          console.log(indentAll(matrixToString(gridMatrix, {
            mode: resolvedGridMode === "none" ? "auto" : resolvedGridMode,
            gridMapping: effectiveGridMapping,
          }), 2));
          console.log();
        }
      } else if (rawVal instanceof GraphNode) {
        console.log(graphToString(rawVal, pName, resolvedDirected));
        console.log();
      }
    }

    if (showStringInput) {
      let serialized = "";
      if (rawVal instanceof ListNode) {
        serialized = String(formattedVal);
      } else if (rawVal instanceof TreeNode || rawVal instanceof GraphNode || rawVal instanceof Node) {
        serialized = JSON.stringify(formattedVal);
      } else if (typeof rawVal === "string") {
        serialized = `"${rawVal}"`;
      } else if (shouldRenderGraph) {
        continue;
      } else if (Array.isArray(rawVal)) {
        serialized = JSON.stringify(formattedVal);
      } else {
        serialized = String(formattedVal);
      }
      const termWidth = process.stdout.columns || 80;
      const maxInnerWidth = Math.max(20, termWidth - 4);
      logWrappedStringInput(paramNames[i], rawVal, serialized, maxInnerWidth);
    }
  }
}

function getOutputSummary(val: any, visLen?: number): string {
  if (val === null || val === undefined) return "";
  if (Array.isArray(val)) {
    if (val.length > 0 && Array.isArray(val[0])) {
      return `${val.length}×${val[0].length} matrix`;
    }
    return `${val.length} items`;
  }
  if (typeof val === "string") return `${val.length} chars`;
  if (val instanceof Set) return `${val.size} items`;
  if (val instanceof Map) return `${val.size} entries`;
  if (val instanceof TreeNode) return "tree";
  if (val instanceof ListNode) return "linked list";
  if (val instanceof GraphNode) return "graph";
  if (typeof val === "object") return `${Object.keys(val).length} keys`;
  if (typeof visLen === "number" && visLen > 0) return `${visLen} chars`;
  return "";
}

function isBigOutputValue(
  val: any,
  outStr: string,
  threshold: boolean | number | "omit",
): boolean {
  if (!threshold) return false;

  const visLen = stripAnsi(outStr).length;
  const lineCount = outStr.split("\n").length;

  if (typeof threshold === "number") {
    if (Array.isArray(val)) return val.length > threshold;
    if (typeof val === "string") return val.length > threshold;
    if (val instanceof Set || val instanceof Map) return val.size > threshold;
    if (val && typeof val === "object" && !(val instanceof ListNode || val instanceof TreeNode || val instanceof GraphNode)) {
      return Object.keys(val).length > threshold;
    }
    return visLen > threshold;
  }

  if (Array.isArray(val)) {
    if (val.length > 20 || visLen > 50) return true;
  }
  if (typeof val === "string" && val.length > 60) return true;
  if (val instanceof Set && val.size > 20) return true;
  if (val instanceof Map && val.size > 20) return true;
  if (val && typeof val === "object" && !(val instanceof ListNode || val instanceof TreeNode || val instanceof GraphNode)) {
    if (Object.keys(val).length > 20) return true;
  }

  return lineCount > 5 || visLen > 50;
}

/**
 * Renders the result block (Expected / Got / diff or Output) for a single test case.
 */
export function renderResultBlock(
  passed: boolean,
  result: any,
  output: any,
  executionError: unknown,
  showHint: boolean = true,
  actualInput?: any[],
  visualizeOutput: boolean = true,
  gridMode?: GridMode,
  gridMapping?: GridMapping,
  anyOf?: any[],
  rawOutput: boolean | number = false,
  hideBigOutput: boolean | number | "omit" = false,
  hideOutput: boolean | "omit" = false,
  showOutput: boolean = true,
  forceGrid?: boolean,
  forceGraph?: boolean,
  visualizeAs?: VisualizeAs,
  isDirected?: boolean,
  reverseEdges?: boolean,
): void {
  const displayOpts = {
    actualInput,
    visualizeOutput,
    visualizeAs,
    gridMode,
    gridMapping,
    forceGrid,
    forceGraph,
    isDirected,
    reverseEdges,
  };
  const isRaw = Boolean(rawOutput);
  const breakLength = typeof rawOutput === "number" ? rawOutput : 40;

  const serialize = (val: any) => {
    if (isRaw) {
      return util.inspect(val, {
        depth: null,
        maxArrayLength: null,
        colors: true,
        breakLength,
      });
    }
    return serializeForDisplay(val, displayOpts);
  };

  if (executionError) {
    const error =
      executionError instanceof Error
        ? `${executionError.name}: ${executionError.message}`
        : String(executionError);
    const expStr = serializeForDisplay(output, displayOpts);
    console.log(chalk.green("- Expected:"));
    console.log(indentAll(chalk.green(expStr), 2));
    console.log(chalk.red("+ Received:"));
    console.log(indentAll(chalk.red(`Runtime Error: ${error}`), 2));
    return;
  }

  if (passed) {
    if (!showOutput || hideOutput === "omit") return;

    const outStr = serialize(result);
    const visLen = stripAnsi(outStr).length;
    const isBig = isBigOutputValue(result, outStr, hideBigOutput);

    if (hideBigOutput === "omit" && isBig) return;

    if (hideOutput === true || isBig) {
      const summary = getOutputSummary(result, visLen);
      const badge = summary
        ? `${chalk.gray("<hidden")} ${chalk.cyan(`(${summary})`)}${chalk.gray(">")}`
        : chalk.gray("<hidden>");
      console.log(`${chalk.gray("Output:")} ${badge}`);
    } else {
      const coloredOut = isRaw ? outStr : (outStr.includes("\u001b") ? outStr : chalk.green(outStr));
      if (outStr.includes("\n") || visLen > 30) {
        console.log(chalk.gray("Output:"));
        console.log(indentAll(coloredOut, 2));
      } else {
        console.log(`${chalk.gray("Output:")} ${coloredOut}`);
      }
    }
    return;
  }

  if (anyOf && anyOf.length > 0) {
    const allValid = [output, ...anyOf];
    const anyOfStr = allValid
      .map((v) => serializeForDisplay(v, displayOpts))
      .join(chalk.gray(" | "));
    const gotStr = serializeForDisplay(result, displayOpts);
    const isMulti = anyOfStr.includes("\n") || gotStr.includes("\n") || stripAnsi(anyOfStr).length > 25;
    if (isMulti) {
      console.log(chalk.green("- Expected (any of):"));
      console.log(indentAll(anyOfStr, 2));
      console.log(chalk.red("+ Received:"));
      console.log(indentAll(chalk.red(gotStr), 2));
    } else {
      console.log(`${chalk.green("- Expected (any of):")} ${anyOfStr}`);
      console.log(`${chalk.red("+ Received:")} ${chalk.red(gotStr)}`);
    }
  } else {
    const { expLine, gotLine, hint } = renderDiff(result, output, displayOpts);
    const isMulti = expLine.includes("\n") || gotLine.includes("\n") || stripAnsi(expLine).length > 25 || stripAnsi(gotLine).length > 25;
    if (isMulti) {
      console.log(chalk.green("- Expected:"));
      console.log(indentAll(expLine, 2));
      console.log(chalk.red("+ Received:"));
      console.log(indentAll(gotLine, 2));
    } else {
      console.log(`${chalk.green("- Expected:")} ${expLine}`);
      console.log(`${chalk.red("+ Received:")} ${gotLine}`);
    }
    if (showHint && hint) {
      console.log(`  ${chalk.yellow("↳")} ${chalk.gray(hint)}`);
    }
  }
}

/**
 * Prints test blocks as individual cards packed greedily into multi-column rows.
 * Returns the maximum row width for sizing outer dividers.
 */
export function printCardBlockColumns(blocks: RenderedTestBlock[]): number {
  if (blocks.length === 0) return 0;
  const termWidth = process.stdout.columns || 80;
  const borderColor = chalk.hex("#5d5d5d");

  const rows: { blocks: RenderedTestBlock[]; colWidths: number[]; rowWidth: number }[] = [];
  let currentRow: RenderedTestBlock[] = [];
  let currentWidths: number[] = [];

  for (const b of blocks) {
    const w = b.naturalWidth;
    const nextCols = currentRow.length + 1;
    const nextTotalWidth =
      [...currentWidths, w].reduce((acc, val) => acc + val + 4, 0) +
      (nextCols - 1) * GAP_X_LEN;

    if (currentRow.length === 0 || nextTotalWidth <= termWidth) {
      currentRow.push(b);
      currentWidths.push(w);
    } else {
      const rowWidth =
        currentWidths.reduce((acc, val) => acc + val + 4, 0) +
        (currentRow.length - 1) * GAP_X_LEN;
      rows.push({ blocks: currentRow, colWidths: currentWidths, rowWidth });
      currentRow = [b];
      currentWidths = [w];
    }
  }
  if (currentRow.length > 0) {
    const rowWidth =
      currentWidths.reduce((acc, val) => acc + val + 4, 0) +
      (currentRow.length - 1) * GAP_X_LEN;
    rows.push({ blocks: currentRow, colWidths: currentWidths, rowWidth });
  }

  const maxSuiteWidth = Math.min(termWidth, Math.max(45, ...rows.map((r) => r.rowWidth)));

  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const { blocks: rBlocks, colWidths } = rows[rIdx];

    console.log(
      rBlocks
        .map((_, i) => borderColor("┌" + "─".repeat(colWidths[i] + 2) + "┐"))
        .join(GAP_X),
    );

    const divider = rBlocks
      .map((_, i) => borderColor("├" + "─".repeat(colWidths[i] + 2) + "┤"))
      .join(GAP_X);

    const badgeTimingLine = rBlocks.map((b, i) => {
      const w = colWidths[i];
      const badge = b.passed ? chalk.bold.bgGreen.black(" PASS ") : chalk.bold.bgRed.white(" FAIL ");
      const indexLabel = chalk.cyan.bold(`Test ${b.testIndex}`);
      const right = b.timeStr;
      const leftPart = `${badge}  ${indexLabel}`;
      const leftLen = stripAnsi(leftPart).length;
      const rightLen = stripAnsi(right).length;
      const space = w - leftLen - rightLen;
      const inner = space >= 1
        ? leftPart + " ".repeat(space) + right
        : padEndVisible(leftPart + "  " + right, w);
      return borderColor("│ ") + inner + borderColor(" │");
    });
    console.log(badgeTimingLine.join(GAP_X));

    if (rBlocks.some((b) => b.name)) {
      console.log(divider);
      const nameLineCells = rBlocks.map((b, i) => {
        const w = colWidths[i];
        if (!b.name) return borderColor("│ ") + " ".repeat(w) + borderColor(" │");
        const displayName = b.name.length <= w ? b.name : b.name.slice(0, w - 1) + "…";
        return borderColor("│ ") + padEndVisible(chalk.cyan(displayName), w) + borderColor(" │");
      });
      console.log(nameLineCells.join(GAP_X));
    }

    console.log(divider);

    const maxBodyHeight = Math.max(1, ...rBlocks.map((b) => b.body.length));
    for (let lineIdx = 0; lineIdx < maxBodyHeight; lineIdx++) {
      const lineCells = rBlocks.map((b, i) => {
        const line = b.body[lineIdx] ?? "";
        return borderColor("│ ") + padEndVisible(line, colWidths[i]) + borderColor(" │");
      });
      console.log(lineCells.join(GAP_X));
    }

    console.log(
      rBlocks
        .map((_, i) => borderColor("└" + "─".repeat(colWidths[i] + 2) + "┘"))
        .join(GAP_X),
    );

    if (rIdx < rows.length - 1) {
      console.log();
    }
  }

  return maxSuiteWidth;
}
