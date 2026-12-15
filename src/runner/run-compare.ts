import chalk from "chalk";
import { performance } from "node:perf_hooks";
import { smartCompare } from "#utils/compare.js";
import { cloneValue } from "#utils/clone.js";
import { captureConsoleOutput } from "#utils/console-capture.js";
import {
  drawDivider,
  captureLines,
  padEndVisible,
  truncateVisible,
  stripAnsi,
  type GridMode,
  type GridMapping,
} from "#render/display.js";
import type { TestCase, CompareOptions, FnLabelMode, CompareFormat, CompareMode } from "./types.js";
import { renderInputBlock } from "./cards.js";
import {
  badge,
  badgeColor,
  fastestBadge,
  resolveFnLabelMode,
  formatRelativeMetric,
  renderCompareSummaryTable,
  type CompareMetricConfig,
} from "./compare-table.js";

export type { CompareOptions, FnLabelMode, CompareFormat, CompareMode };
export type RunCompareOptions<F extends (...args: any[]) => any = any> = CompareOptions<F>;

type FnResult = {
  passed: boolean;
  time: number;
  actual: any;
  error?: unknown;
};

function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

function compact(val: any): string {
  if (val === null) return "null";
  if (val === undefined) return "undefined";
  try { return JSON.stringify(val); } catch { return String(val); }
}

function padL(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + "…" : s.padEnd(n);
}

function renderCompareTestCard(
  headerLine: string,
  visualLines: string[],
  rowLines: string[],
  termCols: number,
): void {
  const borderColor = chalk.hex("#5d5d5d");
  const allContent = [headerLine, ...visualLines, ...rowLines];
  const innerWidth = Math.min(
    Math.max(20, termCols - 4),
    Math.max(36, ...allContent.map((l) => stripAnsi(l).length)),
  );

  const fit = (line: string) => padEndVisible(truncateVisible(line, innerWidth), innerWidth);

  console.log(borderColor(`┌${"─".repeat(innerWidth + 2)}┐`));
  console.log(borderColor("│ ") + fit(headerLine) + borderColor(" │"));
  console.log(borderColor(`├${"─".repeat(innerWidth + 2)}┤`));

  for (const line of visualLines) {
    console.log(borderColor("│ ") + fit(line) + borderColor(" │"));
  }
  if (visualLines.length > 0 && rowLines.length > 0) {
    console.log(borderColor(`├${"─".repeat(innerWidth + 2)}┤`));
  }
  for (const line of rowLines) {
    console.log(borderColor("│ ") + fit(line) + borderColor(" │"));
  }

  console.log(borderColor(`└${"─".repeat(innerWidth + 2)}┘`));
}

/**
 * Runs multiple function implementations against the same test suite and
 * prints a compact per-test timing card (when `summaryOnly: false` / `showTests: true`)
 * plus an aggregated summary table.
 */
export function runCompare<F extends (...args: any[]) => any>(
  fns: F[],
  tests: TestCase<F>[],
  options: CompareOptions<F> = {},
): void {
  if (fns.length === 0) {
    console.log(chalk.yellow("⚠ No functions provided."));
    return;
  }
  if (tests.length === 0) {
    console.log(chalk.yellow("⚠ No test cases provided."));
    return;
  }

  const fnNames = fns.map((fn, i) => fn.name || `fn${i + 1}`);
  const maxNameLen = Math.max(...fnNames.map((n) => n.length), 8);
  const maxBadgeLen = Math.max(...fns.map((_, i) => badge(i).length));
  const termCols = process.stdout.columns || 60;
  const suiteUnordered = options.unordered ?? false;
  const suiteCompare = options.compare;
  const showStringInput = options.showStringInput ?? true;
  const summaryOnly = options.summaryOnly ?? (options.showTests !== undefined ? options.showTests === false : true);
  const visualizeInput = options.visualizeInput ?? false;
  const suiteIsDirected = options.isDirected;
  const suiteReverseEdges = options.reverseEdges;
  const suiteGridMode = options.gridMode as GridMode | undefined;
  const suiteGridMapping = options.gridMapping as GridMapping | undefined;
  const suiteForceGrid = options.forceGrid;
  const suiteForceGraph = options.forceGraph;
  const suiteVisualizeAs = options.visualizeAs;

  const compareFormat: "multiplier" | "percent" | "none" =
    options.compareFormat === false || options.compareFormat === "none"
      ? "none"
      : options.compareFormat === "percent"
        ? "percent"
        : "multiplier";

  const compareMode: "faster" | "slower" | "baseline" =
    options.compareMode === "slower" || options.compareMode === "baseline"
      ? options.compareMode
      : "faster";

  const showComparisonCol = compareFormat !== "none" && fns.length > 1;
  const showFastestBadge = options.showFastest ?? true;
  const metricConfig: CompareMetricConfig = { showComparisonCol, compareFormat, compareMode };
  const pctHeaderTitle = compareMode === "faster" ? "Faster" : compareMode === "slower" ? "Slower" : "vs [1]";
  const fnLabelMode = resolveFnLabelMode(options.fnLabel, {
    maxNameLen,
    testCount: tests.length,
    termCols,
    showComparisonCol,
    summaryOnly,
  });
  const showHeader = options.showHeader ?? (fnLabelMode !== "name");

  const stats = fns.map(() => ({ passed: 0, totalTime: 0 }));

  if (showHeader) {
    drawDivider("═", termCols);
    console.log(
      `${chalk.bold.bgBlue.white(" COMPARE ")}  ` +
      chalk.gray(`${fns.length} functions · ${tests.length} tests`),
    );
    drawDivider("─", termCols);
    for (const [i, name] of fnNames.entries()) {
      console.log(`  ${badgeColor(badge(i))}  ${chalk.magenta(name)}`);
    }
    if (summaryOnly) console.log();
  }

  // Warmup pass: prime V8 JIT and Inline Caches symmetrically
  for (let w = 0; w < 3; w++) {
    for (const t of tests) {
      for (const fn of fns) {
        try {
          const warmupInput = cloneValue(t.input) as Parameters<F>;
          captureConsoleOutput(() => {
            performance.now();
            fn(...warmupInput);
            performance.now();
          });
        } catch {}
      }
    }
  }

  for (const [testIdx, test] of tests.entries()) {
    const { input, output, compare, unordered, anyOf } = test;
    const isUnordered = unordered ?? suiteUnordered;
    const effectiveCompare = compare ?? suiteCompare;
    const times = new Array(fns.length).fill(0);

    // Pass 1: Forward execution
    const pass1Results = fns.map((fn, i) => {
      const actualInput = cloneValue(input) as Parameters<F>;
      let start = 0;
      let end = 0;
      const execution = captureConsoleOutput(() => {
        start = performance.now();
        const val = fn(...actualInput);
        end = performance.now();
        return val;
      });
      times[i] = end - start;
      return { execution, actualInput };
    });

    // Pass 2: Symmetrical reverse execution
    if (fns.length > 1) {
      for (let i = fns.length - 1; i >= 0; i--) {
        if (!pass1Results[i].execution.error) {
          const actualInput = cloneValue(input) as Parameters<F>;
          let t0 = 0;
          let t1 = 0;
          try {
            captureConsoleOutput(() => {
              t0 = performance.now();
              fns[i](...actualInput);
              t1 = performance.now();
            });
          } catch {}
          times[i] = (times[i] + (t1 - t0)) / 2;
        }
      }
    }

    const results: FnResult[] = fns.map((fn, i) => {
      const { execution, actualInput } = pass1Results[i];
      const actual = execution.value as ReturnType<F>;
      const passed = execution.error
        ? false
        : effectiveCompare
          ? effectiveCompare(actual, output, actualInput)
          : anyOf
            ? [output, ...anyOf].some((alt) =>
                smartCompare(actual, alt, actualInput, { unordered: isUnordered, fnName: fn.name }),
              )
            : smartCompare(actual, output, actualInput, { unordered: isUnordered, fnName: fn.name });
      return { passed, time: times[i], actual, error: execution.error };
    });

    for (const [i, res] of results.entries()) {
      if (res.passed) stats[i].passed++;
      stats[i].totalTime += res.time;
    }

    let fastestIdx = -1;
    let fastestTime = Infinity;
    let secondFastestTime = Infinity;
    let slowestIdx = -1;
    let slowestTime = -Infinity;
    const baselineIdx = 0;
    const baselineTime = results[0]?.passed ? results[0].time : 0;

    for (const [i, res] of results.entries()) {
      if (res.passed) {
        if (res.time < fastestTime) {
          secondFastestTime = fastestTime;
          fastestTime = res.time;
          fastestIdx = i;
        } else if (res.time < secondFastestTime) {
          secondFastestTime = res.time;
        }
        if (res.time > slowestTime) {
          slowestTime = res.time;
          slowestIdx = i;
        }
      }
    }
    const showFastestThisTest =
      showFastestBadge &&
      results.filter((r) => r.passed).length > 1 &&
      secondFastestTime - fastestTime >= 0.0005;

    if (!summaryOnly) {
      const headerLine = chalk.cyan.bold(`Test ${testIdx + 1}`) + (test.name ? chalk.gray(` — ${test.name}`) : "");
      const effectiveShowStringInput = test.showStringInput ?? showStringInput;

      const inputLines = (visualizeInput || effectiveShowStringInput)
        ? captureLines(() => {
            renderInputBlock(
              fns[0],
              input as any[],
              visualizeInput,
              effectiveShowStringInput,
              test.isDirected,
              suiteIsDirected,
              test.reverseEdges,
              suiteReverseEdges,
              test.gridMode,
              suiteGridMode,
              test.gridMapping,
              suiteGridMapping,
              test.forceGrid,
              suiteForceGrid,
              test.forceGraph,
              suiteForceGraph,
              test.visualizeAs,
              suiteVisualizeAs,
            );
          }).filter((l, idx, arr) => !(idx === arr.length - 1 && l.trim() === ""))
        : [];

      const COL_TIME = 9;
      const rowLines = results.map((res, i) => {
        const b = badge(i).padEnd(maxBadgeLen);
        const timeStr = `${res.time.toFixed(3)} ms`.padStart(COL_TIME);
        const isFastest = showFastestThisTest && i === fastestIdx;
        const label = fnLabelMode === "name" ? chalk.magenta(padL(fnNames[i], maxNameLen)) : badgeColor(b);

        if (res.passed) {
          const relStr = formatRelativeMetric(
            metricConfig,
            res.time,
            true,
            i,
            fastestIdx,
            slowestIdx,
            baselineIdx,
            fastestTime,
            slowestTime,
            baselineTime,
          );
          return `${chalk.green("✓")}  ${label}  ${chalk.gray(timeStr)}${relStr}${isFastest ? `  ${fastestBadge}` : ""}`;
        }

        const gotStr = res.error
          ? chalk.red(truncate(`Error: ${res.error instanceof Error ? res.error.message : String(res.error)}`, 24))
          : chalk.red(truncate(compact(res.actual), 18));
        const expStr = chalk.green(truncate(compact(output), 18));
        return `${chalk.red("✗")}  ${label}  ${chalk.gray(timeStr)}  ${chalk.gray("got")} ${gotStr}  ${chalk.gray("exp")} ${expStr}`;
      });

      if (testIdx > 0 || showHeader) console.log();
      renderCompareTestCard(headerLine, inputLines, rowLines, termCols);
    }
  }

  renderCompareSummaryTable({
    fnNames,
    stats,
    testCount: tests.length,
    termCols,
    fnLabelMode,
    maxBadgeLen,
    pctHeaderTitle,
    showFastestBadge,
    metricConfig,
  });
}
