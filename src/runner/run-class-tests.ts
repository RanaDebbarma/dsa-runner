import chalk from "chalk";
import { performance } from "node:perf_hooks";
import { smartCompare } from "#utils/compare.js";
import {
  drawDivider,
  padMultiline,
  indentAll,
  padEndVisible,
  stripAnsi,
} from "#render/display.js";
import { renderDiff } from "#render/diff.js";
import { captureConsoleOutput } from "#utils/console-capture.js";
import { wrapSingleLineOutput } from "./cards.js";
import type { ClassTestCase, ClassTestOptions } from "./types.js";

type StepRecord = {
  index: number;
  step: number;
  op: string;
  args: any[];
  opLabel: string;
  isConstructor: boolean;
  expected: any;
  actual: any;
  passed: boolean;
  skipped: boolean;
  durationMs: number;
  error?: unknown;
  methodLogs: string[];
  hookLogs: string[];
  hookError?: unknown;
};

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

function formatStepDuration(ms: number): string {
  if (ms >= 10) return `${ms.toFixed(1)}ms`;
  return `${ms.toFixed(3)}ms`;
}

function formatErrorMessage(err: unknown): string {
  return err instanceof Error ? `${err.name}: ${err.message}` : String(err);
}

type OpKind = "ctor" | "void" | "value";

function getOpKind(s: Pick<StepRecord, "isConstructor" | "error" | "skipped" | "expected" | "actual">): OpKind {
  if (s.isConstructor) return "ctor";
  if (!s.error && !s.skipped && s.expected === null && s.actual === null) return "void";
  return "value";
}

function styleOpLabel(label: string, kind: OpKind, skipped: boolean): string {
  if (skipped) return chalk.gray(label);
  const nameColor =
    kind === "ctor"
      ? chalk.magenta
      : kind === "void"
        ? chalk.hex("#7aa2f7") // soft blue for void / mutator ops
        : chalk.hex("#e5c07b"); // warm amber for value-returning / query ops
  const parenIdx = label.indexOf("(");
  if (parenIdx === -1) return nameColor(label);

  const name = label.slice(0, parenIdx);
  const rest = label.slice(parenIdx);
  const styledRest = rest
    .replace(/([(),[\]])/g, (m) => chalk.gray(m))
    .replace(/(\.\.\. \+\d+ more|…)/g, (m) => chalk.gray(m));
  return nameColor(name) + styledRest;
}

type TableLayout = {
  tableWidth: number;
  COL_STEP: number;
  COL_OP: number;
  COL_VAL: number;
  COL_TIME: number;
  COL_STATUS: number;
  rawOpLabels: string[];
  isCtorComplex: boolean;
  ctorArgStr: string;
};

function computeTableLayout(
  operations: string[],
  args: any[][],
  steps: StepRecord[],
  showStepTime: boolean,
): TableLayout {
  const ctorArgs = args[0] ?? [];
  const ctorArgStr = formatFullArgs(ctorArgs);
  const isCtorComplex = ctorArgs.some((a) => Array.isArray(a) || typeof a === "object") || ctorArgStr.length > 12;

  const termWidth = process.stdout.columns || 80;
  const COL_STEP = 4;
  const COL_TIME = 8;
  const COL_STATUS = 6;

  // Borders and padding: each column has `│ ` + content + ` `, plus trailing `│`
  const colCount = showStepTime ? 6 : 5;
  const borderOverhead = colCount * 3 + 1;
  const fixedCols = COL_STEP + COL_STATUS + (showStepTime ? COL_TIME : 0) + borderOverhead;

  const methodOpLabels = operations.map((op, i) => {
    if (i === 0) return "";
    return `${op}(${formatFullArgs(args[i] ?? [])})`;
  });

  const maxOpWidth = Math.max(14, termWidth - fixedCols - 20);
  const rawMaxOp = Math.max(14, ...methodOpLabels.slice(1).map((l) => l.length + 1));
  const COL_OP = Math.min(maxOpWidth, rawMaxOp);

  const ctorFullLabel = `${operations[0]}(${formatFullArgs(args[0] ?? [])})`;
  const rawOpLabels = operations.map((op, i) => {
    if (i === 0) {
      if (!isCtorComplex || ctorFullLabel.length + 1 <= COL_OP) return ctorFullLabel;
      return `${op}(…)`;
    }
    return methodOpLabels[i];
  });

  const availableForVal = Math.floor((termWidth - COL_OP - fixedCols) / 2);
  const MAX_COL_VAL = Math.max(8, Math.min(availableForVal, 50));
  const COL_VAL = Math.min(
    MAX_COL_VAL,
    Math.max(
      8,
      ...steps.map((s) => {
        const isVoidNull = !s.error && !s.skipped && (s.isConstructor || (s.expected === null && s.actual === null));
        if (isVoidNull) return 3;
        return Math.max(
          (JSON.stringify(s.expected) ?? "null").length + 1,
          s.skipped || s.error ? 3 : (JSON.stringify(s.actual) ?? "null").length + 1,
        );
      }),
    ),
  );

  const tableWidth = Math.min(
    termWidth,
    fixedCols + COL_OP + COL_VAL * 2,
  );

  return {
    tableWidth,
    COL_STEP,
    COL_OP,
    COL_VAL,
    COL_TIME,
    COL_STATUS,
    rawOpLabels,
    isCtorComplex,
    ctorArgStr,
  };
}

function renderStepTable(
  operations: string[],
  steps: StepRecord[],
  layout: TableLayout,
  options: { showStepTime: boolean; failuresOnly: boolean },
): void {
  const { showStepTime, failuresOnly } = options;
  const { COL_STEP, COL_OP, COL_VAL, COL_TIME, COL_STATUS, rawOpLabels, isCtorComplex, ctorArgStr } = layout;

  if (isCtorComplex) {
    console.log(`  ${chalk.gray("Instance:")}  ${chalk.magenta(`new ${operations[0]}(${ctorArgStr})`)}`);
  }

  const pad = (s: string, n: number) => {
    if (s.length > n) return s.slice(0, Math.max(1, n - 1)) + "…";
    return s.padEnd(n);
  };

  const borderColor = chalk.hex("#5d5d5d");
  const wStep = COL_STEP + 2;
  const wOp = COL_OP + 2;
  const wExp = COL_VAL + 2;
  const wGot = COL_VAL + 2;
  const wTime = COL_TIME + 2;
  const wStatus = COL_STATUS + 2;

  const segs = showStepTime
    ? [wStep, wOp, wExp, wGot, wTime, wStatus]
    : [wStep, wOp, wExp, wGot, wStatus];
  const innerSpanWidth = segs.slice(1).reduce((a, b) => a + b, 0) + (segs.length - 2) - 2;

  const topBorder = borderColor("┌" + segs.map((w) => "─".repeat(w)).join("┬") + "┐");
  const midBorder = borderColor("├" + segs.map((w) => "─".repeat(w)).join("┼") + "┤");
  const botBorder = borderColor("└" + segs.map((w) => "─".repeat(w)).join("┴") + "┘");

  const headerCells = [
    chalk.gray(padEndVisible("Step", COL_STEP)),
    chalk.gray(padEndVisible("Operation", COL_OP)),
    chalk.gray(padEndVisible("Expected", COL_VAL)),
    chalk.gray(padEndVisible("Got", COL_VAL)),
    ...(showStepTime ? [chalk.gray(padEndVisible("Time", COL_TIME))] : []),
    chalk.gray(padEndVisible("Status", COL_STATUS)),
  ];

  console.log(topBorder);
  console.log(borderColor("│ ") + headerCells.join(borderColor(" │ ")) + borderColor(" │"));
  console.log(midBorder);

  const printHiddenRow = (count: number) => {
    const label = `... ${count} passed step${count === 1 ? "" : "s"} hidden ...`;
    console.log(
      borderColor("│ ") +
      padEndVisible("", COL_STEP) +
      borderColor(" │ ") +
      chalk.gray.italic(padEndVisible(pad(label, innerSpanWidth), innerSpanWidth)) +
      borderColor(" │"),
    );
  };

  let hiddenPassCount = 0;

  for (const s of steps) {
    const isCollapsible = failuresOnly && !s.isConstructor && !s.skipped && !s.error && s.passed;
    if (isCollapsible) {
      hiddenPassCount++;
      continue;
    }
    if (hiddenPassCount > 0) {
      printHiddenRow(hiddenPassCount);
      hiddenPassCount = 0;
    }

    const opLabel = pad(rawOpLabels[s.index], COL_OP);
    const kind = getOpKind(s);
    const isVoidNull = !s.error && !s.skipped && (s.isConstructor || kind === "void");
    const expStr = isVoidNull ? "·" : (s.expected !== undefined ? JSON.stringify(s.expected) : "null");
    const gotStr = s.skipped || s.error ? "—" : isVoidNull ? "·" : (JSON.stringify(s.actual) ?? "null");

    const isFail = !s.isConstructor && !s.skipped && !s.error && !s.passed;
    const stepLabel = chalk.gray(`#${String(s.step).padStart(2, "0")}`);
    const expColor = isVoidNull ? chalk.gray.dim : chalk.gray;
    const gotColor = s.skipped || isVoidNull ? chalk.gray.dim : (s.error || isFail) ? chalk.red : chalk.green;
    const timeStr = s.skipped ? chalk.gray("—") : chalk.gray(formatStepDuration(s.durationMs));
    const status = s.skipped
      ? chalk.gray("skip")
      : s.error
        ? chalk.red("✗ ERR")
        : s.isConstructor
          ? chalk.gray("new")
          : isFail
            ? chalk.red("✗ fail")
            : chalk.green("✓");

    const cells = [
      padEndVisible(stepLabel, COL_STEP),
      padEndVisible(styleOpLabel(opLabel, kind, s.skipped), COL_OP),
      expColor(padEndVisible(pad(expStr, COL_VAL), COL_VAL)),
      gotColor(padEndVisible(pad(gotStr, COL_VAL), COL_VAL)),
      ...(showStepTime ? [padEndVisible(pad(timeStr, COL_TIME), COL_TIME)] : []),
      padEndVisible(status, COL_STATUS),
    ];

    console.log(borderColor("│ ") + cells.join(borderColor(" │ ")) + borderColor(" │"));
  }

  if (hiddenPassCount > 0) {
    printHiddenRow(hiddenPassCount);
  }

  console.log(botBorder);
}

function formatLogPreview(val: any): string {
  const str = JSON.stringify(val) ?? "null";
  return str.length > 24 ? str.slice(0, 23) + "…" : str;
}

function printGroupedStepLogs(
  steps: StepRecord[],
  options: { hideLogs: boolean; onlyFailedLogs: boolean },
): void {
  const { hideLogs, onlyFailedLogs } = options;
  const termWidth = process.stdout.columns || 80;
  const maxIndentedWidth = Math.max(16, termWidth - 8);
  const midRail = chalk.hex("#5d5d5d")("│");
  const endRail = chalk.hex("#5d5d5d")("└");

  const printable = steps
    .map((s) => {
      const mLogs = hideLogs ? [] : s.methodLogs;
      const hLogs = s.hookLogs;
      if (mLogs.length === 0 && hLogs.length === 0 && !s.hookError) return null;
      if (onlyFailedLogs && s.passed && !s.error && !s.hookError) return null;
      return { step: s, mLogs, hLogs };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  if (printable.length === 0) return;

  console.log(`${chalk.gray("Console")} ${chalk.gray.dim(`(${printable.length} step${printable.length === 1 ? "" : "s"})`)}`);
  for (let idx = 0; idx < printable.length; idx++) {
    const { step: s, mLogs, hLogs } = printable[idx];
    const kind = getOpKind(s);
    const stepNum = chalk.gray(`#${String(s.step).padStart(2, "0")}`);
    const opText = styleOpLabel(s.opLabel, kind, false);
    const badge = s.error
      ? chalk.red("✗")
      : s.isConstructor
        ? chalk.magenta("•")
        : s.passed
          ? chalk.green("✓")
          : chalk.red("✗");

    let returnHint = "";
    if (!s.isConstructor && !s.error && kind === "value") {
      const gotStr = formatLogPreview(s.actual);
      if (s.passed) {
        returnHint = ` ${chalk.gray("→")} ${chalk.green(gotStr)}`;
      } else {
        const expStr = formatLogPreview(s.expected);
        returnHint = ` ${chalk.gray("→")} ${chalk.red(gotStr)} ${chalk.gray(`(expected ${expStr})`)}`;
      }
    } else if (s.error) {
      returnHint = ` ${chalk.red("→ ERR")}`;
    }

    console.log(`  ${badge} ${stepNum} ${opText}${returnHint}`);

    const showMethodTag = mLogs.length > 0 && hLogs.length > 0;
    const flatLines: string[] = [];

    const pushLogEntry = (entry: string, tag?: string) => {
      const lines = entry.split("\n");
      for (let li = 0; li < lines.length; li++) {
        const prefix = li === 0 && tag ? `${chalk.gray(tag)} ` : "";
        const wrapped = wrapSingleLineOutput(lines[li], maxIndentedWidth);
        for (const wLine of wrapped.split("\n")) {
          flatLines.push(`${prefix}${wLine}`);
        }
      }
    };

    for (const entry of mLogs) {
      pushLogEntry(entry, showMethodTag ? "[method]" : undefined);
    }
    for (const entry of hLogs) {
      pushLogEntry(entry);
    }
    if (s.hookError) {
      flatLines.push(`${chalk.red("onStep Error:")} ${chalk.gray(formatErrorMessage(s.hookError))}`);
    }

    for (let li = 0; li < flatLines.length; li++) {
      const rail = li === flatLines.length - 1 ? endRail : midRail;
      console.log(`    ${rail} ${flatLines[li]}`);
    }

    if (idx < printable.length - 1) {
      console.log();
    }
  }
  console.log();
}

/**
 * Runs test cases for class design / interactive problems (e.g. MinStack, LRUCache, DetectSquares).
 */
export function runClassTests<C extends new (...args: any[]) => any>(
  cls: C,
  tests: ClassTestCase<C>[],
  options: boolean | ClassTestOptions<C> = true,
) {
  if (tests.length === 0) {
    console.log(chalk.yellow("⚠ No test cases provided."));
    return;
  }

  const opts = typeof options === "object" && options !== null ? options : {};
  const showHeader = typeof options === "boolean" ? true : (opts.showHeader ?? true);
  const suiteUnordered = opts.unordered ?? false;
  const showHint = typeof options === "boolean" ? true : (opts.showHint ?? true);
  const suiteHideLogs = opts.hideLogs ?? false;
  const onlyFailedLogs = opts.onlyFailedLogs ?? false;
  const suiteOnStep = opts.onStep;
  const showStepTime = opts.showStepTime ?? false;
  const failuresOnly = opts.failuresOnly ?? false;
  const showDiff = opts.showDiff ?? false;

  let passedCount = 0;
  let totalMethodSteps = 0;
  let passedMethodSteps = 0;
  let totalTimeMs = 0;

  type TestRunResult = {
    index: number;
    name?: string;
    operations: string[];
    args: any[][];
    expected: any[];
    steps: StepRecord[];
    layout: TableLayout;
    durationMs: number;
    passed: boolean;
    lengthMismatch: boolean;
    runtimeErrorStep: StepRecord | null;
    failedSteps: StepRecord[];
    effectiveHideLogs: boolean;
  };

  const runs: TestRunResult[] = [];
  let suiteWidth = 45;

  for (const [index, test] of tests.entries()) {
    const { name, operations, args, expected } = test;
    const effectiveUnordered = test.unordered ?? suiteUnordered;
    const effectiveHideLogs = test.hideLogs ?? suiteHideLogs;
    const effectiveOnStep = test.onStep ?? suiteOnStep;

    let instance: InstanceType<C> | null = null;
    let runtimeErrorStep: StepRecord | null = null;
    let stopped = false;

    const steps: StepRecord[] = [];
    const totalStart = performance.now();

    for (let i = 0; i < operations.length; i++) {
      const op = operations[i];
      const opArgs = args[i] ?? [];
      const isConstructor = i === 0;
      const expVal = i < expected.length ? expected[i] : undefined;
      const opLabel = `${op}(${formatFullArgs(opArgs)})`;

      if (stopped) {
        steps.push({
          index: i,
          step: i + 1,
          op,
          args: opArgs,
          opLabel,
          isConstructor,
          expected: expVal,
          actual: undefined,
          passed: false,
          skipped: true,
          durationMs: 0,
          methodLogs: [],
          hookLogs: [],
        });
        continue;
      }

      const stepStart = performance.now();
      const execution = captureConsoleOutput(() => {
        if (isConstructor) {
          instance = new cls(...opArgs);
          return null;
        }
        if (!instance) throw new Error("Instance was not initialized on first operation");
        if (typeof instance[op] !== "function") throw new Error(`Method "${op}" is not defined on class`);
        const res = instance[op](...opArgs);
        return res !== undefined ? res : null;
      });
      const stepEnd = performance.now();
      const durationMs = stepEnd - stepStart;

      const actualVal = execution.error ? undefined : execution.value;
      const stepPassed = execution.error
        ? false
        : isConstructor
          ? true
          : smartCompare(actualVal, expVal, undefined, { unordered: effectiveUnordered });

      if (!isConstructor) {
        totalMethodSteps++;
        if (stepPassed) passedMethodSteps++;
      }

      const record: StepRecord = {
        index: i,
        step: i + 1,
        op,
        args: opArgs,
        opLabel,
        isConstructor,
        expected: expVal,
        actual: actualVal,
        passed: stepPassed,
        skipped: false,
        durationMs,
        error: execution.error,
        methodLogs: execution.logs,
        hookLogs: [],
      };

      if (effectiveOnStep) {
        const hookExec = captureConsoleOutput(() => {
          effectiveOnStep({
            step: record.step,
            op: record.op,
            args: record.args,
            result: record.actual,
            expected: record.expected,
            passed: record.passed,
            isConstructor: record.isConstructor,
            durationMs: record.durationMs,
            error: record.error,
            instance,
          });
        });
        record.hookLogs = hookExec.logs;
        if (hookExec.error) record.hookError = hookExec.error;
      }

      steps.push(record);

      if (execution.error) {
        runtimeErrorStep = record;
        stopped = true;
      }
    }

    const totalEnd = performance.now();
    const durationMs = totalEnd - totalStart;
    totalTimeMs += durationMs;

    const lengthMismatch = operations.length !== expected.length;
    const failedSteps = steps.filter((s) => !s.isConstructor && !s.skipped && !s.error && !s.passed);
    const passed = !runtimeErrorStep && !lengthMismatch && failedSteps.length === 0;
    if (passed) passedCount++;

    const layout = computeTableLayout(operations, args, steps, showStepTime);
    suiteWidth = Math.max(suiteWidth, layout.tableWidth);

    runs.push({
      index,
      name,
      operations,
      args,
      expected,
      steps,
      layout,
      durationMs,
      passed,
      lengthMismatch,
      runtimeErrorStep,
      failedSteps,
      effectiveHideLogs,
    });
  }

  const termWidth = process.stdout.columns || 80;
  suiteWidth = Math.min(termWidth, suiteWidth);

  drawDivider("═", suiteWidth);
  if (showHeader) {
    console.log(`${chalk.bold.bgMagenta.black(" RUNS ")}  ${chalk.magenta.bold(`new ${cls.name || "Class"}()`)}`);
  }

  for (const run of runs) {
    drawDivider("─", suiteWidth);
    const classBadge = run.passed ? chalk.bold.bgGreen.black(" PASS ") : chalk.bold.bgRed.white(" FAIL ");
    const leftHeader = `${classBadge}  ${chalk.cyan.bold(`Test ${run.index + 1}${run.name ? ` — ${run.name}` : ""}`)}`;
    const rightTime = chalk.gray(`${run.durationMs.toFixed(3)} ms`);
    const gap = Math.max(2, suiteWidth - stripAnsi(leftHeader).length - stripAnsi(rightTime).length);
    console.log(`${leftHeader}${" ".repeat(gap)}${rightTime}`);
    drawDivider("─", suiteWidth);

    renderStepTable(run.operations, run.steps, run.layout, { showStepTime, failuresOnly });
    console.log();

    printGroupedStepLogs(run.steps, { hideLogs: run.effectiveHideLogs, onlyFailedLogs });

    if (run.lengthMismatch) {
      console.log(
        chalk.yellow(`⚠ Expected length (${run.expected.length}) does not match operations length (${run.operations.length}).`),
      );
      console.log();
    }

    if (run.runtimeErrorStep) {
      console.log(
        chalk.red(`✗ Step #${run.runtimeErrorStep.step}: `) +
          chalk.white(run.runtimeErrorStep.opLabel),
      );
      console.log(`  ${chalk.red(formatErrorMessage(run.runtimeErrorStep.error))}`);
      console.log();
    }

    if (showDiff) {
      for (const s of run.failedSteps) {
        const { expLine, gotLine, hint } = renderDiff(s.actual, s.expected);
        console.log(
          chalk.red(`✗ Step #${s.step}: `) +
            chalk.white(s.opLabel),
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
  }

  const isAllPassed = passedCount === tests.length;
  const statusIcon = isAllPassed ? chalk.green.bold("✔") : chalk.red.bold("✖");
  const countMsg = isAllPassed
    ? `${chalk.gray("passed:")} ${chalk.green.bold(`${passedCount}/${tests.length}`)}`
    : `${chalk.gray("passed:")} ${chalk.red.bold(`${passedCount}/${tests.length} (${tests.length - passedCount} failed)`)}`;
  const stepsMsg = `${chalk.gray("·  steps:")} ${chalk.white(`${passedMethodSteps}/${totalMethodSteps}`)}`;
  const timeMsg = `${chalk.gray("·  total:")} ${chalk.white(`${totalTimeMs.toFixed(3)} ms`)}`;
  const summaryLine = `  ${statusIcon}  ${countMsg}  ${stepsMsg}  ${timeMsg}`;

  drawDivider("─", suiteWidth);
  if (stripAnsi(summaryLine).length <= suiteWidth) {
    console.log(summaryLine);
  } else {
    console.log(`  ${statusIcon}  ${countMsg}`);
    console.log(`     ${chalk.gray("steps:")} ${chalk.white(`${passedMethodSteps}/${totalMethodSteps}`)}  ${timeMsg}`);
  }
  drawDivider("═", suiteWidth);
}
