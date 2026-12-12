import chalk from "chalk";
import { performance } from "node:perf_hooks";
import { smartCompare } from "#utils/compare.js";
import {
  drawDivider,
  padMultiline,
  indentAll,
  padEndVisible,
} from "#render/display.js";
import { renderDiff } from "#render/diff.js";
import {
  captureConsoleOutput,
  printConsoleOutput,
} from "#utils/console-capture.js";
import type { ClassTestCase, ClassTestOptions } from "./types.js";

function formatFullArgs(args: any[]): string {
  if (!args || args.length === 0) return "";
  return args
    .map((a) => {
      if (Array.isArray(a)) {
        if (a.length <= 8) return `[${a.map((v) => JSON.stringify(v)).join(", ")}]`;
        const preview = a.slice(0, 6).map((v) => JSON.stringify(v)).join(", ");
        return `[${preview}, ... +${a.length - 6} more]`;
      }
      return JSON.stringify(a);
    })
    .join(", ");
}

function renderStepTable(
  operations: string[],
  args: any[][],
  expected: any[],
  actualOutputs: any[],
): void {
  const ctorArgs = args[0] ?? [];
  const ctorArgStr = formatFullArgs(ctorArgs);
  const isCtorComplex = ctorArgs.some((a) => Array.isArray(a) || typeof a === "object") || ctorArgStr.length > 12;

  if (isCtorComplex) {
    console.log();
    console.log(`  ${chalk.gray("Instance:")}  ${chalk.magenta(`new ${operations[0]}(${ctorArgStr})`)}`);
  }

  const termWidth = process.stdout.columns || 80;
  const COL_STEP = 5;

  const methodOpLabels = operations.map((op, i) => {
    if (i === 0) return "";
    return `${op}(${formatFullArgs(args[i] ?? [])})`;
  });

  const COL_OP = Math.max(14, ...methodOpLabels.slice(1).map((l) => l.length + 2));

  const ctorFullLabel = `${operations[0]}(${formatFullArgs(args[0] ?? [])})`;
  const rawOpLabels = operations.map((op, i) => {
    if (i === 0) {
      if (!isCtorComplex || ctorFullLabel.length + 2 <= COL_OP) return ctorFullLabel;
      return `${op}(…)`;
    }
    return `${op}(${formatFullArgs(args[i] ?? [])})`;
  });

  const availableForVal = Math.floor((termWidth - COL_STEP - COL_OP - 22) / 2);
  const MAX_COL_VAL = Math.max(12, Math.min(availableForVal, 50));
  const COL_VAL = Math.min(
    MAX_COL_VAL,
    Math.max(8, ...expected.map((v) => (JSON.stringify(v) ?? "null").length + 2)),
  );

  const pad = (s: string, n: number) => {
    if (s.length > n) return s.slice(0, n - 1) + "…";
    return s.padEnd(n);
  };

  const borderColor = chalk.hex("#5d5d5d");
  const COL_STATUS = 8;
  const wStep = COL_STEP + 2;
  const wOp = COL_OP + 2;
  const wExp = COL_VAL + 2;
  const wGot = COL_VAL + 2;
  const wStatus = COL_STATUS + 2;

  const topBorder = borderColor("┌" + "─".repeat(wStep) + "┬" + "─".repeat(wOp) + "┬" + "─".repeat(wExp) + "┬" + "─".repeat(wGot) + "┬" + "─".repeat(wStatus) + "┐");
  const midBorder = borderColor("├" + "─".repeat(wStep) + "┼" + "─".repeat(wOp) + "┼" + "─".repeat(wExp) + "┼" + "─".repeat(wGot) + "┼" + "─".repeat(wStatus) + "┤");
  const botBorder = borderColor("└" + "─".repeat(wStep) + "┴" + "─".repeat(wOp) + "┴" + "─".repeat(wExp) + "┴" + "─".repeat(wGot) + "┴" + "─".repeat(wStatus) + "┘");

  console.log();
  console.log(topBorder);
  console.log(
    borderColor("│ ") +
    chalk.gray(padEndVisible("Step", COL_STEP)) + borderColor(" │ ") +
    chalk.gray(padEndVisible("Operation", COL_OP)) + borderColor(" │ ") +
    chalk.gray(padEndVisible("Expected", COL_VAL)) + borderColor(" │ ") +
    chalk.gray(padEndVisible("Got", COL_VAL)) + borderColor(" │ ") +
    chalk.gray(padEndVisible("Status", COL_STATUS)) + borderColor(" │"),
  );
  console.log(midBorder);

  for (let i = 0; i < operations.length; i++) {
    const opLabel = rawOpLabels[i];
    const expVal = i < expected.length ? expected[i] : undefined;
    const gotVal = i < actualOutputs.length ? actualOutputs[i] : undefined;
    const expStr = JSON.stringify(expVal) ?? "null";
    const gotStr = JSON.stringify(gotVal) ?? "null";

    const isConstructor = i === 0;
    const stepMatch = smartCompare(gotVal, expVal);
    const isFail = !isConstructor && !stepMatch;

    const stepLabel = chalk.gray(`#${String(i + 1).padStart(2, "0")}`);
    const opColor = isConstructor ? chalk.magenta : chalk.white;
    const gotColor = isFail ? chalk.red : chalk.green;
    const status = isConstructor
      ? chalk.gray("new")
      : isFail
        ? chalk.red("✗ FAIL")
        : chalk.green("✓");

    console.log(
      borderColor("│ ") +
      padEndVisible(stepLabel, COL_STEP) + borderColor(" │ ") +
      opColor(padEndVisible(pad(opLabel, COL_OP), COL_OP)) + borderColor(" │ ") +
      chalk.gray(padEndVisible(pad(expStr, COL_VAL), COL_VAL)) + borderColor(" │ ") +
      gotColor(padEndVisible(pad(gotStr, COL_VAL), COL_VAL)) + borderColor(" │ ") +
      padEndVisible(status, COL_STATUS) + borderColor(" │"),
    );
  }

  console.log(botBorder);
}

/**
 * Runs test cases for class design / interactive problems (e.g. MinStack, LRUCache).
 */
export function runClassTests<C extends new (...args: any[]) => any>(
  cls: C,
  tests: ClassTestCase[],
  options: boolean | ClassTestOptions = true,
) {
  if (tests.length === 0) {
    console.log(chalk.yellow("⚠ No test cases provided."));
    return;
  }

  const showHeader = typeof options === "boolean" ? true : (options?.showHeader ?? true);
  const suiteUnordered = typeof options === "object" ? (options?.unordered ?? false) : false;
  const showHint = typeof options === "boolean" ? true : (options?.showHint ?? true);

  let passedCount = 0;

  drawDivider("═");
  if (showHeader) {
    console.log(`${chalk.bold.bgMagenta.black(" RUNS ")}  ${chalk.magenta.bold(`new ${cls.name || "Class"}()`)}`);
  }

  for (const [index, test] of tests.entries()) {
    const { name, operations, args, expected } = test;
    const actualOutputs: any[] = [];
    let instance: any = null;
    let failedIdx = -1;
    let runtimeError: unknown;

    const start = performance.now();
    const execution = captureConsoleOutput(() => {
      for (let i = 0; i < operations.length; i++) {
        const op = operations[i];
        const opArgs = args[i] || [];

        if (i === 0) {
          instance = new cls(...opArgs);
          actualOutputs.push(null);
        } else {
          if (!instance) throw new Error("Instance was not initialized on first operation");
          if (typeof instance[op] !== "function") throw new Error(`Method "${op}" is not defined on class`);
          const res = instance[op](...opArgs);
          actualOutputs.push(res !== undefined ? res : null);
        }
      }
    });
    if (execution.error) {
      runtimeError = execution.error;
      actualOutputs.push(null);
    }
    const end = performance.now();

    let passed = true;
    if (runtimeError || actualOutputs.length !== expected.length) {
      passed = false;
    } else {
      for (let i = 0; i < expected.length; i++) {
        if (!smartCompare(actualOutputs[i], expected[i], undefined, { unordered: suiteUnordered })) {
          passed = false;
          failedIdx = i;
          break;
        }
      }
    }

    if (passed) passedCount++;

    drawDivider();
    const classBadge = passed ? chalk.bold.bgGreen.black(" PASS ") : chalk.bold.bgRed.white(" FAIL ");
    const classTime = chalk.gray(`${(end - start).toFixed(3)} ms`);
    console.log(`${classBadge}  ${chalk.cyan.bold(`Test ${index + 1}${name ? ` — ${name}` : ""}`)}  ${classTime}`);
    drawDivider();

    renderStepTable(operations, args, expected, actualOutputs);
    console.log();

    printConsoleOutput(execution.logs);

    if (runtimeError) {
      const error = runtimeError instanceof Error
        ? `${runtimeError.name}: ${runtimeError.message}`
        : String(runtimeError);
      console.log(`${chalk.red("Runtime Error:")} ${chalk.gray(error)}`);
      console.log();
    }

    if (!passed && failedIdx !== -1) {
      const { expLine, gotLine, hint } = renderDiff(actualOutputs[failedIdx], expected[failedIdx]);
      console.log(
        chalk.red(`✗ Step #${failedIdx + 1}: `) +
          chalk.white(`${operations[failedIdx]}(${(args[failedIdx] ?? []).join(", ")})`),
      );
      if (expLine.includes("\n") || gotLine.includes("\n")) {
        console.log(`${chalk.green("- Expected:")}\n${indentAll(expLine, 2)}`);
        console.log();
        console.log(`${chalk.red("+ Received:")}\n${indentAll(gotLine, 2)}`);
        if (showHint && hint) {
          console.log();
          console.log(`  ${chalk.yellow("↳")} ${chalk.gray(hint)}`);
        }
      } else {
        console.log(`${chalk.green("- Expected:")}  ${padMultiline(expLine, 14)}`);
        console.log(`${chalk.red("+ Received:")}  ${padMultiline(gotLine, 14)}`);
        if (showHint && hint) console.log(`  ${chalk.yellow("↳")} ${chalk.gray(hint)}`);
      }
      console.log();
    }
  }

  drawDivider();
  if (passedCount === tests.length) {
    console.log(chalk.green.bold(`🎉 All ${passedCount}/${tests.length} tests passed!`));
  } else {
    console.log(chalk.red.bold(`❌ Passed ${passedCount}/${tests.length} tests`));
  }
  drawDivider("═");
}
