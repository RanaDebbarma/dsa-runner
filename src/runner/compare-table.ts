import chalk from "chalk";
import { padEndVisible, padStartVisible, stripAnsi } from "#render/display.js";
import type { FnLabelMode } from "./types.js";

export const badgeColor = chalk.hex("#94a3b8");
export const fastestBadge = chalk.yellow.bold("◀");
export const COL_PCT = 6;

export function badge(i: number): string {
  return `[${i + 1}]`;
}

export function padR(s: string, n: number): string {
  return s.padStart(n);
}

export type CompareStat = { passed: number; totalTime: number };

export type CompareMetricConfig = {
  showComparisonCol: boolean;
  compareFormat: "multiplier" | "percent" | "none";
  compareMode: "faster" | "slower" | "baseline";
};

export function resolveFnLabelMode(
  fnLabel: FnLabelMode | undefined,
  params?: {
    maxNameLen: number;
    testCount: number;
    termCols: number;
    showComparisonCol: boolean;
    summaryOnly: boolean;
  },
): FnLabelMode {
  if (fnLabel === "number" || fnLabel === "both" || fnLabel === "name") {
    return fnLabel;
  }
  if (params) {
    // Exact fixed width of Pass/Avg/Total (+ Faster) + table borders & padding
    const wPass = Math.max(4, `${params.testCount}/${params.testCount}`.length);
    const fixedSummaryCols = (params.showComparisonCol ? 42 : 29) + wPass;
    const fitsSummary = params.maxNameLen + fixedSummaryCols <= params.termCols;
    const fitsTestRow = params.summaryOnly || params.maxNameLen + 26 <= params.termCols;
    if (!fitsSummary || !fitsTestRow) {
      return "number";
    }
  }
  return "name";
}

export function formatRelativeMetric(
  config: CompareMetricConfig,
  time: number,
  isPassed: boolean,
  fnIdx: number,
  fastestIdx: number,
  slowestIdx: number,
  baselineIdx: number,
  fastestTime: number,
  slowestTime: number,
  baselineTime: number,
  colWidth: number = COL_PCT,
): string {
  const { showComparisonCol, compareFormat, compareMode } = config;
  if (!showComparisonCol || !isPassed || time <= 0) return "";

  const NOISE_FLOOR_MS = 0.001;
  if (slowestTime - fastestTime < NOISE_FLOOR_MS) {
    return `  ${chalk.hex("#888888")(padR("—", colWidth))}`;
  }

  let refTime = fastestTime;
  let isAnchor = false;
  const isWinner = fnIdx === fastestIdx;

  if (compareMode === "slower") {
    refTime = fastestTime;
    isAnchor = fnIdx === fastestIdx;
  } else if (compareMode === "faster") {
    refTime = slowestTime;
    isAnchor = fnIdx === slowestIdx;
  } else {
    refTime = baselineTime;
    isAnchor = fnIdx === baselineIdx;
  }

  if (refTime <= 0 || !Number.isFinite(refTime)) return "";

  let rawStr = "";
  if (compareFormat === "multiplier") {
    const mult = compareMode === "slower" ? time / refTime : refTime / time;
    rawStr = `${mult.toFixed(2)}×`;
  } else if (compareFormat === "percent") {
    if (isAnchor) {
      rawStr = "—";
    } else if (compareMode === "slower") {
      const pct = ((time - refTime) / refTime) * 100;
      rawStr = `+${pct >= 100 ? Math.round(pct) : pct.toFixed(1)}%`;
    } else if (compareMode === "faster") {
      const pct = ((refTime - time) / time) * 100;
      rawStr = `+${pct >= 100 ? Math.round(pct) : pct.toFixed(1)}%`;
    } else if (time < refTime) {
      const pct = ((refTime - time) / time) * 100;
      rawStr = `+${pct >= 100 ? Math.round(pct) : pct.toFixed(1)}%`;
    } else {
      const pct = ((time - refTime) / refTime) * 100;
      rawStr = `-${pct >= 100 ? Math.round(pct) : pct.toFixed(1)}%`;
    }
  }

  const padded = padR(rawStr, colWidth);
  return isWinner ? `  ${chalk.yellow(padded)}` : `  ${chalk.hex("#888888")(padded)}`;
}

export function renderCompareSummaryTable(params: {
  fnNames: string[];
  stats: CompareStat[];
  testCount: number;
  termCols: number;
  fnLabelMode: FnLabelMode;
  maxBadgeLen: number;
  pctHeaderTitle: string;
  showFastestBadge: boolean;
  metricConfig: CompareMetricConfig;
}): void {
  const {
    fnNames,
    stats,
    testCount,
    termCols,
    fnLabelMode,
    maxBadgeLen,
    pctHeaderTitle,
    showFastestBadge,
    metricConfig,
  } = params;
  const { showComparisonCol } = metricConfig;

  let overallFastestIdx = -1;
  let overallFastestTime = Infinity;
  let overallSecondFastestTime = Infinity;
  let overallSlowestIdx = -1;
  let overallSlowestTime = -Infinity;
  const overallBaselineIdx = 0;
  const overallBaselineTime = stats[0]?.passed === testCount ? stats[0].totalTime : 0;
  let fullPassCount = 0;

  for (const [i, stat] of stats.entries()) {
    if (stat.passed === testCount) {
      fullPassCount++;
      if (stat.totalTime < overallFastestTime) {
        overallSecondFastestTime = overallFastestTime;
        overallFastestTime = stat.totalTime;
        overallFastestIdx = i;
      } else if (stat.totalTime < overallSecondFastestTime) {
        overallSecondFastestTime = stat.totalTime;
      }
      if (stat.totalTime > overallSlowestTime) {
        overallSlowestTime = stat.totalTime;
        overallSlowestIdx = i;
      }
    }
  }

  const showOverallFastest =
    showFastestBadge &&
    fullPassCount > 1 &&
    overallSecondFastestTime - overallFastestTime >= 0.0005;

  const borderColor = chalk.hex("#5d5d5d");
  const colFnHeader = fnLabelMode === "number" ? "Fn" : "Function";
  let wFn = Math.max(
    colFnHeader.length,
    ...fnNames.map((name, i) =>
      fnLabelMode === "number"
        ? badge(i).length
        : fnLabelMode === "name"
          ? name.length
          : badge(i).length + 2 + name.length,
    ),
  );
  const wPass = Math.max("Pass".length, `${testCount}/${testCount}`.length);
  const wAvg = Math.max("Avg".length, ...stats.map((s) => `${(s.totalTime / testCount).toFixed(3)} ms`.length));
  const wTot = Math.max("Total".length, ...stats.map((s) => `${s.totalTime.toFixed(3)} ms`.length));

  let maxRelLen = pctHeaderTitle.length;
  if (showComparisonCol) {
    for (const [i, stat] of stats.entries()) {
      const allPassed = stat.passed === testCount;
      const fastest = showOverallFastest && i === overallFastestIdx;
      const relStr = formatRelativeMetric(
        metricConfig,
        stat.totalTime,
        allPassed,
        i,
        overallFastestIdx,
        overallSlowestIdx,
        overallBaselineIdx,
        overallFastestTime,
        overallSlowestTime,
        overallBaselineTime,
      );
      const relTrimmed = stripAnsi(relStr).trim();
      const relContent = relTrimmed.length > 0 ? relTrimmed : "—";
      const badgeStr = fastest ? "  " + fastestBadge : (showFastestBadge ? "   " : "");
      const fullLen = stripAnsi(relContent + badgeStr).length;
      if (fullLen > maxRelLen) maxRelLen = fullLen;
    }
  }
  const wPct = showComparisonCol ? Math.max(maxRelLen, 10) : 0;

  const fullOtherCols = [wPass, wAvg, wTot, ...(showComparisonCol ? [wPct] : [])];
  const midOtherCols = [wPass, wTot, ...(showComparisonCol ? [wPct] : [])];
  const compactOtherCols = [wTot, ...(showComparisonCol ? [wPct] : [])];
  const measureOtherWidth = (other: number[]) => other.reduce((sum, w) => sum + w + 3, 0) + 1;

  const minFnCols = fnLabelMode === "number" ? wFn : Math.min(wFn, 8);
  const fullOtherColsWidth = measureOtherWidth(fullOtherCols);
  const midOtherColsWidth = measureOtherWidth(midOtherCols);
  const compactOtherColsWidth = measureOtherWidth(compactOtherCols);

  const layoutMode: "full" | "mid" | "compact" | "narrow" =
    minFnCols + 3 + fullOtherColsWidth <= termCols
      ? "full"
      : minFnCols + 3 + midOtherColsWidth <= termCols
        ? "mid"
        : minFnCols + 3 + compactOtherColsWidth <= termCols
          ? "compact"
          : "narrow";

  const currentOtherCols =
    layoutMode === "full"
      ? fullOtherCols
      : layoutMode === "mid"
        ? midOtherCols
        : layoutMode === "compact"
          ? compactOtherCols
          : [wTot];
  const currentOtherColsWidth = measureOtherWidth(currentOtherCols);
  const maxPossibleFn = termCols - currentOtherColsWidth - 3;
  if (fnLabelMode === "name" && wFn > maxPossibleFn && maxPossibleFn >= 8) {
    wFn = maxPossibleFn;
  }

  const cols = [wFn, ...currentOtherCols];

  const topBorder = borderColor("┌" + cols.map((w) => "─".repeat(w + 2)).join("┬") + "┐");
  const midBorder = borderColor("├" + cols.map((w) => "─".repeat(w + 2)).join("┼") + "┤");
  const botBorder = borderColor("└" + cols.map((w) => "─".repeat(w + 2)).join("┴") + "┘");

  console.log();
  console.log(`${chalk.bold.bgBlue.white(" SUMMARY ")}`);
  console.log(topBorder);

  const headerParts = [
    chalk.gray(padEndVisible(colFnHeader, wFn)),
    ...(layoutMode === "full" || layoutMode === "mid" ? [chalk.gray(padStartVisible("Pass", wPass))] : []),
    ...(layoutMode === "full" ? [chalk.gray(padStartVisible("Avg", wAvg))] : []),
    chalk.gray(padStartVisible("Total", wTot)),
    ...(layoutMode !== "narrow" && showComparisonCol ? [chalk.gray(padStartVisible(pctHeaderTitle, wPct))] : []),
  ];
  console.log(borderColor("│ ") + headerParts.join(borderColor(" │ ")) + borderColor(" │"));
  console.log(midBorder);

  for (const [i, stat] of stats.entries()) {
    const allPassed = stat.passed === testCount;
    const passedStr = `${stat.passed}/${testCount}`;
    const avgStr = `${(stat.totalTime / testCount).toFixed(3)} ms`;
    const totStr = `${stat.totalTime.toFixed(3)} ms`;
    const fastest = showOverallFastest && i === overallFastestIdx;
    const nameColor = allPassed ? chalk.magenta : chalk.red;
    const passColor = allPassed ? chalk.green : chalk.red;
    const b = badge(i).padEnd(maxBadgeLen);

    const relStr = formatRelativeMetric(
      metricConfig,
      stat.totalTime,
      allPassed,
      i,
      overallFastestIdx,
      overallSlowestIdx,
      overallBaselineIdx,
      overallFastestTime,
      overallSlowestTime,
      overallBaselineTime,
    );

    let fnCell = "";
    if (fnLabelMode === "number") {
      fnCell = padEndVisible(badgeColor(b), wFn);
    } else if (fnLabelMode === "name") {
      const displayName = fnNames[i].length > wFn ? fnNames[i].slice(0, wFn - 1) + "…" : fnNames[i];
      fnCell = padEndVisible(nameColor(displayName), wFn);
    } else {
      fnCell = padEndVisible(`${badgeColor(b)}  ${nameColor(fnNames[i])}`, wFn);
    }

    const relTrimmed = stripAnsi(relStr).trim();
    const relContent = allPassed ? (relTrimmed.length > 0 ? relTrimmed : "—") : "FAIL";
    const badgeStr = fastest ? "  " + fastestBadge : (showFastestBadge ? "   " : "");
    const fullText = (fastest ? chalk.yellow(relContent) : (allPassed ? chalk.hex("#888888")(relContent) : chalk.red(relContent))) + badgeStr;
    const rowParts = [
      fnCell,
      ...(layoutMode === "full" || layoutMode === "mid" ? [padStartVisible(passColor(passedStr), wPass)] : []),
      ...(layoutMode === "full" ? [padStartVisible(chalk.gray(avgStr), wAvg)] : []),
      padStartVisible(allPassed ? chalk.gray(totStr) : chalk.red(totStr), wTot),
      ...(layoutMode !== "narrow" && showComparisonCol ? [padStartVisible(fullText, wPct)] : []),
    ];
    console.log(borderColor("│ ") + rowParts.join(borderColor(" │ ")) + borderColor(" │"));
  }

  console.log(botBorder);
}
