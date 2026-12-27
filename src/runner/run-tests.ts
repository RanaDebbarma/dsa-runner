import chalk from "chalk";
import { performance } from "node:perf_hooks";
import { smartCompare } from "#utils/compare.js";
import { cloneValue } from "#utils/clone.js";
import {
  formatValue,
  drawDivider,
  captureLines,
  stripAnsi,
} from "#render/display.js";
import {
  captureConsoleOutput,
  printConsoleOutput,
} from "#utils/console-capture.js";
import type { TestCase, TestOptions, RenderedTestBlock } from "./types.js";
import {
  GAP_X_LEN,
  renderInputBlock,
  renderResultBlock,
  printCardBlockColumns,
  wrapSingleLineOutput,
} from "./cards.js";

/**
 * Runs test cases for a standard function and prints a formatted result report.
 */
export function runTests<F extends (...args: any[]) => any>(fn: F, tests: TestCase<F>[], options?: boolean | TestOptions<F>): void;
/**
 * Runs multiple function implementations against the same test suite individually.
 * Equivalent to calling `runTests(fn, tests, options)` for each function in sequence.
 */
export function runTests<F extends (...args: any[]) => any>(fns: F[], tests: TestCase<F>[], options?: boolean | TestOptions<F>): void;
export function runTests<F extends (...args: any[]) => any>(
  fn: F | F[],
  tests: TestCase<F>[],
  options: boolean | TestOptions<F> = true,
) {
  if (Array.isArray(fn)) {
    for (const f of fn) {
      runTests(f, tests, options);
    }
    return;
  }
  if (tests.length === 0) {
    console.log(chalk.yellow("⚠ No test cases provided."));
    return;
  }

  const showHeader = typeof options === "boolean" ? true : (options?.showHeader ?? true);
  const visualizeInput = typeof options === "boolean" ? true : (options?.visualizeInput ?? true);
  const visualizeOutput = typeof options === "boolean" ? true : (options?.visualizeOutput ?? true);
  const showStringInput = typeof options === "boolean" ? true : (options?.showStringInput ?? true);
  const suiteUnordered = typeof options === "object" ? (options?.unordered ?? false) : false;
  const suiteCompare = typeof options === "object" ? options?.compare : undefined;
  const showHint = typeof options === "boolean" ? true : (options?.showHint ?? true);
  const suiteIsDirected = typeof options === "object" ? options?.isDirected : undefined;
  const suiteReverseEdges = typeof options === "object" ? options?.reverseEdges : undefined;
  const suiteGridMode = typeof options === "object" ? options?.gridMode : undefined;
  const suiteGridMapping = typeof options === "object" ? options?.gridMapping : undefined;
  const suiteForceGrid = typeof options === "object" ? options?.forceGrid : undefined;
  const suiteForceGraph = typeof options === "object" ? options?.forceGraph : undefined;
  const suiteVisualizeAs = typeof options === "object" ? options?.visualizeAs : undefined;
  const suiteRawOutput = typeof options === "object" ? (options?.rawOutput ?? options?.prettyOutput ?? false) : false;
  const suiteHideBigOutput = typeof options === "object"
    ? (options?.hideBigOutput ?? options?.hideLargeOutput ?? false)
    : false;
  const suiteHideOutput = typeof options === "object" ? (options?.hideOutput ?? false) : false;
  const suiteShowOutput = typeof options === "object" ? (options?.showOutput ?? true) : true;
  const suiteHideLogs = typeof options === "object" ? (options?.hideLogs ?? false) : false;

  let passedCount = 0;
  const allBlocks: RenderedTestBlock[] = [];

  for (const [index, test] of tests.entries()) {
    const {
      name,
      input,
      output,
      compare,
      cloneInput,
      unordered,
      anyOf,
      rawOutput: testRawOutput,
      prettyOutput: testPrettyOutput,
      hideBigOutput: testHideBigOutput,
      hideLargeOutput: testHideLargeOutput,
      hideOutput: testHideOutput,
      showOutput: testShowOutput,
    } = test;

    const actualInput = cloneInput
      ? cloneInput(input)
      : (cloneValue(input) as Parameters<F>);

    const start = performance.now();
    const execution = captureConsoleOutput(() => fn(...actualInput));
    const end = performance.now();
    const result = execution.value as ReturnType<F>;

    const isUnordered = unordered ?? suiteUnordered;
    const effectiveCompare = compare ?? suiteCompare;

    const passed = execution.error
      ? false
      : effectiveCompare
        ? effectiveCompare(result, output, actualInput)
        : anyOf
          ? [output, ...anyOf].some((alt) =>
              smartCompare(result, alt, actualInput, { unordered: isUnordered, fnName: fn.name }),
            )
          : smartCompare(result, output, actualInput, {
              unordered: isUnordered,
              fnName: fn.name,
            });

    if (passed) passedCount++;

    const timeMs = end - start;
    const timeStr = chalk.gray(`${timeMs.toFixed(3)} ms`);
    const effectiveShowStringInput = test.showStringInput ?? showStringInput;
    const shouldVisualizeOutput = test.visualizeOutput ?? visualizeOutput;
    const effectiveGridMode = test.gridMode ?? suiteGridMode;
    const effectiveGridMapping = test.gridMapping ?? suiteGridMapping;
    const effectiveForceGrid = test.forceGrid ?? suiteForceGrid;
    const effectiveForceGraph = test.forceGraph ?? suiteForceGraph;
    const effectiveVisualizeAs = test.visualizeAs ?? suiteVisualizeAs;
    const effectiveIsDirected = test.isDirected ?? suiteIsDirected;
    const effectiveReverseEdges = test.reverseEdges ?? suiteReverseEdges;
    const effectiveRawOutput = testRawOutput ?? testPrettyOutput ?? suiteRawOutput;
    const effectiveHideBigOutput = testHideBigOutput ?? testHideLargeOutput ?? suiteHideBigOutput;
    const effectiveHideOutput = testHideOutput ?? suiteHideOutput;
    const effectiveShowOutput = testShowOutput ?? suiteShowOutput;
    const effectiveHideLogs = test.hideLogs ?? suiteHideLogs;

    const inputLines = captureLines(() => {
      try {
        renderInputBlock(
          fn,
          Array.from(input),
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
      } catch {
        console.log(JSON.stringify(input.map(formatValue)));
      }
    });

    const inputVisualWidth = inputLines.reduce((max, l) => Math.max(max, stripAnsi(l).length), 0);

    const resolvedBreakLength =
      typeof effectiveRawOutput === "number"
        ? effectiveRawOutput
        : Math.max(40, inputVisualWidth - 4);

    const resultLines = captureLines(() => {
      if (!effectiveHideLogs) {
        const termWidth = process.stdout.columns || 80;
        const maxIndentedWidth = Math.max(16, termWidth - 6);
        printConsoleOutput(
          execution.logs.map((entry) =>
            entry
              .split("\n")
              .map((line) => wrapSingleLineOutput(line, maxIndentedWidth))
              .join("\n"),
          ),
        );
      }
      renderResultBlock(
        passed,
        result,
        output,
        execution.error,
        showHint,
        actualInput,
        shouldVisualizeOutput,
        effectiveGridMode,
        effectiveGridMapping,
        anyOf,
        effectiveRawOutput ? resolvedBreakLength : false,
        effectiveHideBigOutput,
        effectiveHideOutput,
        effectiveShowOutput,
        effectiveForceGrid,
        effectiveForceGraph,
        effectiveVisualizeAs,
        effectiveIsDirected,
        effectiveReverseEdges,
        isUnordered,
      );
    });

    while (inputLines.length > 0 && inputLines[inputLines.length - 1].trim() === "") inputLines.pop();
    const needsGap = inputLines.length > 0 && resultLines.length > 0;
    const body = [...inputLines, ...(needsGap ? [""] : []), ...resultLines];
    while (body.length > 0 && body[0].trim() === "") body.shift();
    while (body.length > 0 && body[body.length - 1].trim() === "") body.pop();

    const maxLineLen = body.reduce((max, l) => Math.max(max, stripAnsi(l).length), 0);
    const naturalWidth = Math.max(26, maxLineLen);

    allBlocks.push({
      passed,
      testIndex: index + 1,
      name,
      timeStr,
      timeMs,
      body,
      naturalWidth,
    });
  }

  const termWidth = process.stdout.columns || 80;
  const totalTime = allBlocks.reduce((sum, b) => sum + b.timeMs, 0);
  const avgTime = tests.length > 0 ? totalTime / tests.length : 0;

  const isAllPassed = passedCount === tests.length;
  const statusIcon = isAllPassed ? chalk.green.bold("✔") : chalk.red.bold("✖");
  const countMsg = isAllPassed
    ? `${chalk.gray("passed:")} ${chalk.green.bold(`${passedCount}/${tests.length}`)}`
    : `${chalk.gray("passed:")} ${chalk.red.bold(`${passedCount}/${tests.length} (${tests.length - passedCount} failed)`)}`;
  const timeMsg = `${chalk.gray("·  avg:")} ${chalk.white(`${avgTime.toFixed(3)} ms`)}  ${chalk.gray("·  total:")} ${chalk.white(`${totalTime.toFixed(3)} ms`)}`;
  const fullSummaryLine = `  ${statusIcon}  ${countMsg}  ${timeMsg}`;
  const fullSummaryWidth = stripAnsi(fullSummaryLine).length;

  let testSuiteWidth = 45;
  {
    let currentCols = 0;
    let currentW = 0;
    for (const b of allBlocks) {
      const nextCols = currentCols + 1;
      const nextTotal = currentW + b.naturalWidth + 4 + (nextCols - 1) * GAP_X_LEN;
      if (currentCols === 0 || nextTotal <= termWidth) {
        currentCols = nextCols;
        currentW += b.naturalWidth + 4;
      } else {
        const rowW = currentW + (currentCols - 1) * GAP_X_LEN;
        testSuiteWidth = Math.max(testSuiteWidth, rowW);
        currentCols = 1;
        currentW = b.naturalWidth + 4;
      }
    }
    if (currentCols > 0) {
      const rowW = currentW + (currentCols - 1) * GAP_X_LEN;
      testSuiteWidth = Math.max(testSuiteWidth, rowW);
    }
    if (fullSummaryWidth <= termWidth) {
      testSuiteWidth = Math.max(testSuiteWidth, fullSummaryWidth);
    }
    testSuiteWidth = Math.min(termWidth, testSuiteWidth);
  }

  if (showHeader) {
    drawDivider("═", testSuiteWidth);
    console.log(`${chalk.bold.bgMagenta.black(" RUNS ")}  ${chalk.magenta.bold(`${fn.name || "solve"}()`)}`);
    drawDivider("─", testSuiteWidth);
  }

  printCardBlockColumns(allBlocks);

  drawDivider("─", testSuiteWidth);
  if (fullSummaryWidth <= testSuiteWidth) {
    console.log(fullSummaryLine);
  } else {
    console.log(`  ${statusIcon}  ${countMsg}`);
    const timeShort = `     ${chalk.gray("avg:")} ${chalk.white(`${avgTime.toFixed(3)} ms`)}  ${chalk.gray("·  total:")} ${chalk.white(`${totalTime.toFixed(3)} ms`)}`;
    if (stripAnsi(timeShort).length <= testSuiteWidth) {
      console.log(timeShort);
    } else {
      console.log(`     ${chalk.gray("avg:")} ${chalk.white(`${avgTime.toFixed(3)} ms`)}`);
      console.log(`     ${chalk.gray("total:")} ${chalk.white(`${totalTime.toFixed(3)} ms`)}`);
    }
  }
  drawDivider("═", testSuiteWidth);
}
