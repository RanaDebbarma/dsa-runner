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

const ANSI_SGR_REGEX = /(\u001b\[[0-9;]*m)/;

interface SgrState {
  fg?: string;
  bg?: string;
  bold?: string;
  dim?: string;
  italic?: string;
  underline?: string;
  other: string[];
}

function emptySgrState(): SgrState {
  return { other: [] };
}

function updateSgrState(state: SgrState, seq: string): SgrState {
  const matches = seq.match(/\u001b\[[0-9;]*m/g);
  if (!matches) return state;

  const next: SgrState = { ...state, other: [...state.other] };
  for (const m of matches) {
    const inner = m.slice(2, -1);
    if (inner === "" || inner === "0") {
      next.fg = undefined;
      next.bg = undefined;
      next.bold = undefined;
      next.dim = undefined;
      next.italic = undefined;
      next.underline = undefined;
      next.other = [];
    } else if (inner === "39") {
      next.fg = undefined;
    } else if (inner === "49") {
      next.bg = undefined;
    } else if (inner === "22") {
      next.bold = undefined;
      next.dim = undefined;
    } else if (inner === "23") {
      next.italic = undefined;
    } else if (inner === "24") {
      next.underline = undefined;
    } else if (inner === "1") {
      next.bold = m;
    } else if (inner === "2") {
      next.dim = m;
    } else if (inner === "3") {
      next.italic = m;
    } else if (inner === "4") {
      next.underline = m;
    } else if (/^(?:3[0-7]|9[0-7]|38;)/.test(inner)) {
      next.fg = m;
    } else if (/^(?:4[0-7]|10[0-7]|48;)/.test(inner)) {
      next.bg = m;
    } else {
      next.other.push(m);
    }
  }
  return next;
}

function serializeSgrState(state: SgrState): string {
  return [
    state.bold ?? "",
    state.dim ?? "",
    state.italic ?? "",
    state.underline ?? "",
    state.fg ?? "",
    state.bg ?? "",
    ...state.other,
  ].join("");
}

function wrapAnsiText(text: string, width: number): string[] {
  // Never wrap multi-line strings (preserves ASCII visualizers untouched)
  if (text.includes("\n")) return text.split("\n");
  const maxW = Math.max(8, width);
  if (stripAnsi(text).length <= maxW) return [text];

  const parts = text.split(ANSI_SGR_REGEX);
  const chars: { ch: string; seqsBefore: string }[] = [];
  let pendingSeqs = "";

  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith("\u001b[") && part.endsWith("m")) {
      pendingSeqs += part;
    } else {
      for (const ch of part) {
        chars.push({ ch, seqsBefore: pendingSeqs });
        pendingSeqs = "";
      }
    }
  }
  const trailingSeq = pendingSeqs;

  const lines: string[] = [];
  let state = emptySgrState();
  let idx = 0;

  while (idx < chars.length) {
    const remaining = chars.length - idx;
    if (remaining <= maxW) {
      let line = serializeSgrState(state);
      for (let i = idx; i < chars.length; i++) {
        const item = chars[i];
        line += item.seqsBefore + item.ch;
        if (item.seqsBefore) state = updateSgrState(state, item.seqsBefore);
      }
      line += trailingSeq;
      if (serializeSgrState(state) && !line.endsWith("\u001b[0m")) {
        line += "\u001b[0m";
      }
      lines.push(line);
      break;
    }

    const half = Math.floor(maxW / 2);
    let breakAt = -1;
    for (let i = maxW - 1; i >= half; i--) {
      const ch = chars[idx + i].ch;
      if (ch === " " || ch === ",") {
        breakAt = i;
        break;
      }
    }
    const count = breakAt >= half ? breakAt + 1 : maxW;

    let line = serializeSgrState(state);
    for (let i = 0; i < count; i++) {
      const item = chars[idx + i];
      line += item.seqsBefore + item.ch;
      if (item.seqsBefore) state = updateSgrState(state, item.seqsBefore);
    }
    line = line.replace(/ +((?:\u001b\[[0-9;]*m)*)$/, "$1");
    if (serializeSgrState(state)) {
      line += "\u001b[0m";
    }
    lines.push(line);

    idx += count;
    while (idx < chars.length && chars[idx].ch === " ") {
      if (chars[idx].seqsBefore) state = updateSgrState(state, chars[idx].seqsBefore);
      idx++;
    }
  }

  return lines.length > 0 ? lines : [text];
}

function splitTopLevelAnsiArray(text: string): { prefix: string; items: string[]; suffix: string } | null {
  const plainTrimmed = stripAnsi(text).trim();
  if (!plainTrimmed.startsWith("[") || !plainTrimmed.endsWith("]")) return null;

  const trimmed = text.trim();
  const items: string[] = [];
  let prefix = "";
  let suffix = "";
  let current = "";
  let depth = 0;
  let inString = false;
  let escaped = false;
  let started = false;
  let i = 0;

  while (i < trimmed.length) {
    // Preserve ANSI SGR sequences verbatim without affecting syntax tracking
    if (trimmed[i] === "\u001b" && trimmed[i + 1] === "[") {
      const mEnd = trimmed.indexOf("m", i + 2);
      if (mEnd !== -1) {
        const seq = trimmed.slice(i, mEnd + 1);
        if (started) current += seq;
        else prefix += seq;
        i = mEnd + 1;
        continue;
      }
    }

    const ch = trimmed[i];
    if (!started) {
      if (ch === "[") {
        started = true;
        i++;
        continue;
      }
      return null;
    }

    if (inString) {
      current += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      i++;
      continue;
    }

    if (ch === '"') {
      inString = true;
      current += ch;
    } else if (ch === "[" || ch === "{") {
      depth++;
      current += ch;
    } else if (ch === "]" || ch === "}") {
      if (depth === 0) {
        if (ch !== "]") return null;
        // Ensure nothing non-ANSI/non-whitespace follows the outer closing bracket
        const rest = trimmed.slice(i + 1);
        if (stripAnsi(rest).trim().length > 0) return null;
        suffix = rest.trim();
        const last = current.trim();
        if (last.length > 0) items.push(last);
        return { prefix, items, suffix };
      }
      depth--;
      current += ch;
    } else if (ch === "," && depth === 0) {
      const part = current.trim();
      if (part.length > 0) items.push(part);
      current = "";
    } else {
      current += ch;
    }
    i++;
  }

  return null;
}

function formatWrappedAnsiArrayLines(
  items: string[],
  maxWidth: number,
  prefix: string = "",
  suffix: string = "",
): string[] {
  const lines: string[] = [`${prefix}[`];
  let current = "  ";
  let currentVisLen = 2;

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const isLast = idx === items.length - 1;
    const sep = isLast ? "" : ", ";
    const token = item + sep;
    const itemVisLen = stripAnsi(item).length + (isLast ? 0 : 1);

    if (2 + itemVisLen <= maxWidth) {
      if (currentVisLen > 2 && currentVisLen + itemVisLen > maxWidth) {
        lines.push(current.replace(/ +$/, ""));
        current = "  " + token;
        currentVisLen = 2 + stripAnsi(token).length;
      } else {
        current += token;
        currentVisLen += stripAnsi(token).length;
      }
    } else {
      if (currentVisLen > 2) {
        lines.push(current.replace(/ +$/, ""));
        current = "  ";
        currentVisLen = 2;
      }
      const comma = isLast ? "" : ",";
      for (const chunk of wrapAnsiText(item + comma, maxWidth - 2)) {
        lines.push(`  ${chunk}`);
      }
    }
  }

  if (currentVisLen > 2) {
    lines.push(current.replace(/ +$/, ""));
  }

  lines.push(`]${suffix}`);
  return lines;
}

export function wrapSingleLineOutput(text: string, maxWidth: number): string {
  if (text.includes("\n")) return text;
  if (stripAnsi(text).length <= maxWidth) return text;
  const parsed = splitTopLevelAnsiArray(text);
  if (parsed && parsed.items.length > 0) {
    return formatWrappedAnsiArrayLines(parsed.items, maxWidth, parsed.prefix, parsed.suffix).join("\n");
  }
  return wrapAnsiText(text, maxWidth).join("\n");
}

const VALUE_TOKEN_REGEX =
  /("(?:\\.|[^"\\])*")|\b(true|false)\b|\b(null|undefined)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([[\]{},:])/g;

function colorizeValue(str: string): string {
  if (!str || str.includes("\u001b")) return str;
  return str.replace(VALUE_TOKEN_REGEX, (match, s, bool, nil, num, punct) => {
    if (s !== undefined) return chalk.hex("#98c379")(s);
    if (bool !== undefined) return chalk.hex("#7aa2f7")(bool);
    if (nil !== undefined) return chalk.gray(nil);
    if (num !== undefined) return chalk.hex("#e5c07b")(num);
    if (punct !== undefined) return chalk.gray(punct);
    return match;
  });
}

function formatWrappedArrayLines(rawArr: any[], maxWidth: number): string[] {
  const lines: string[] = ["["];
  let current = "  ";

  for (let idx = 0; idx < rawArr.length; idx++) {
    const itemStr = JSON.stringify(formatValue(rawArr[idx]));
    const isLast = idx === rawArr.length - 1;
    const suffix = isLast ? "" : ", ";
    const token = itemStr + suffix;

    // If the single item fits on its own indented line, pack greedily
    if (2 + token.trimEnd().length <= maxWidth) {
      if (current.length > 2 && current.length + token.trimEnd().length > maxWidth) {
        lines.push(current.trimEnd());
        current = "  " + token;
      } else {
        current += token;
      }
    } else {
      // Flush any packed items before wrapping an oversized single item
      if (current.trim().length > 0) {
        lines.push(current.trimEnd());
        current = "  ";
      }
      const comma = isLast ? "" : ",";
      for (const chunk of wrapPlainText(itemStr + comma, maxWidth - 2)) {
        lines.push(`  ${chunk}`);
      }
    }
  }

  if (current.trim().length > 0) {
    lines.push(current.trimEnd());
  }

  lines.push("]");
  return lines;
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
  const maxIndentedWidth = Math.max(16, maxWidth - 2);
  const plainPrefix = `${paramName} = `;

  if (serialized.length <= 30 && plainPrefix.length + serialized.length <= maxWidth) {
    console.log(`${chalk.hex("#7aa2f7")(paramName)} ${chalk.gray("=")} ${colorizeValue(serialized)}`);
    return;
  }

  console.log(`${chalk.hex("#7aa2f7")(paramName)} ${chalk.gray("=")}`);

  if (serialized.length <= maxIndentedWidth) {
    console.log(`  ${colorizeValue(serialized)}`);
    return;
  }

  if (Array.isArray(rawVal) && rawVal.length > 0) {
    const lines = formatWrappedArrayLines(rawVal, maxIndentedWidth);
    for (const line of lines) {
      console.log(`  ${colorizeValue(line)}`);
    }
    return;
  }

  for (const chunk of wrapPlainText(serialized, maxIndentedWidth)) {
    console.log(`  ${colorizeValue(chunk)}`);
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
  unordered?: boolean,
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
    unordered,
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

  const termWidth = process.stdout.columns || 80;
  const maxInnerWidth = Math.max(20, termWidth - 4);
  const maxIndentedWidth = Math.max(16, maxInnerWidth - 2);

  if (executionError) {
    const error =
      executionError instanceof Error
        ? `${executionError.name}: ${executionError.message}`
        : String(executionError);
    const expStr = serializeForDisplay(output, displayOpts);
    console.log(chalk.green("- Expected:"));
    console.log(indentAll(wrapSingleLineOutput(chalk.green(expStr), maxIndentedWidth), 2));
    console.log(chalk.red("+ Received:"));
    console.log(indentAll(wrapSingleLineOutput(chalk.red(`Runtime Error: ${error}`), maxIndentedWidth), 2));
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
      const hasNewline = outStr.includes("\n");
      const coloredOut = isRaw ? outStr : (outStr.includes("\u001b") ? outStr : colorizeValue(outStr));
      if (hasNewline || visLen > 30) {
        console.log(chalk.gray("Output:"));
        if (!hasNewline && visLen > maxIndentedWidth) {
          if (!isRaw && Array.isArray(result) && result.length > 0 && !outStr.includes("\u001b")) {
            const wrapped = formatWrappedArrayLines(result, maxIndentedWidth).map(colorizeValue).join("\n");
            console.log(indentAll(wrapped, 2));
          } else {
            console.log(indentAll(wrapSingleLineOutput(coloredOut, maxIndentedWidth), 2));
          }
        } else {
          console.log(indentAll(coloredOut, 2));
        }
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
      console.log(indentAll(wrapSingleLineOutput(anyOfStr, maxIndentedWidth), 2));
      console.log(chalk.red("+ Received:"));
      console.log(indentAll(wrapSingleLineOutput(chalk.red(gotStr), maxIndentedWidth), 2));
    } else {
      console.log(`${chalk.green("- Expected (any of):")} ${anyOfStr}`);
      console.log(`${chalk.red("+ Received:")} ${chalk.red(gotStr)}`);
    }
  } else {
    const { expLine, gotLine, hint } = renderDiff(result, output, displayOpts);
    const isMulti = expLine.includes("\n") || gotLine.includes("\n") || stripAnsi(expLine).length > 25 || stripAnsi(gotLine).length > 25;
    if (isMulti) {
      console.log(chalk.green("- Expected:"));
      console.log(indentAll(wrapSingleLineOutput(expLine, maxIndentedWidth), 2));
      console.log(chalk.red("+ Received:"));
      console.log(indentAll(wrapSingleLineOutput(gotLine, maxIndentedWidth), 2));
    } else {
      console.log(`${chalk.green("- Expected:")} ${expLine}`);
      console.log(`${chalk.red("+ Received:")} ${gotLine}`);
    }
    if (showHint && hint) {
      const hintLines = wrapPlainText(hint, Math.max(16, maxIndentedWidth - 2));
      console.log(`  ${chalk.yellow("↳")} ${chalk.gray(hintLines[0])}`);
      for (let i = 1; i < hintLines.length; i++) {
        console.log(`    ${chalk.gray(hintLines[i])}`);
      }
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
      const leftPart = `${badge} ${indexLabel}`;
      const leftLen = stripAnsi(leftPart).length;
      const rightLen = stripAnsi(right).length;
      const space = w - leftLen - rightLen;
      const inner = space >= 1
        ? leftPart + " ".repeat(space) + right
        : padEndVisible(leftPart + " " + right, w);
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
