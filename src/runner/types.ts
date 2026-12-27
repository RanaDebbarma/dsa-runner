import type { TreeNode } from "#ds/tree.js";
import type { ListNode } from "#ds/linked-list.js";
import type { GridMode, GridMapping, VisualizeAs } from "#render/display.js";

export type ExpectedOutput<T> =
  [T] extends [TreeNode | null] ? T | number :
  [T] extends [ListNode | null] ? T | number :
  T;

export type TestCase<F extends (...args: any[]) => any> = {
  name?: string;
  input: Parameters<F>;
  output: ExpectedOutput<ReturnType<F>>;
  compare?: (
    actual: ReturnType<F>,
    expected: any,
    actualInput: Parameters<F>,
  ) => boolean;
  cloneInput?: (input: Parameters<F>) => Parameters<F>;
  /** When true, treats array output order as insensitive for this test case. */
  unordered?: boolean;
  /** When provided, the test passes if the actual output matches ANY of these values (via smartCompare).
   * `output` is also treated as a valid answer and is used for display.
   * Ignored when a custom `compare` function is set. */
  anyOf?: ExpectedOutput<ReturnType<F>>[];
  /** Explicitly set graph direction for this test case (true for directed, false for undirected). */
  isDirected?: boolean;
  /** When true, reverses the edge direction in the graph visualization (swaps u↔v). */
  reverseEdges?: boolean;
  /** Explicitly choose how to visualize ambiguous 2D arrays ('auto' | 'grid' | 'graph' | 'plane'). */
  visualizeAs?: VisualizeAs;
  /** Explicitly set grid visualization mode ('auto' | 'board' | 'maze' | 'binary' | 'sudoku' | 'numeric' | 'chess' | 'plane' | 'none'). */
  gridMode?: GridMode;
  /** Custom mapping for matrix grid cell representation and color-coding. */
  gridMapping?: GridMapping;
  /** When true, forces 1D primitive arrays and non-square/small 2D arrays to render as an ASCII grid (also overrides graph edge-list detection on inputs). */
  forceGrid?: boolean;
  /** When true, forces 2D numeric/string arrays to render as a graph edge list. */
  forceGraph?: boolean;
  /** When false, disables visual table/structure rendering for expected output and diff for this test case. Defaults to true. */
  visualizeOutput?: boolean;
  /** When false, hides the inline string representation of inputs for this test case. Defaults to the suite-level value. */
  showStringInput?: boolean;
  /** When true (or a number specifying breakLength), formats output using Node's raw inspect so arrays and objects
   * dynamically wrap across lines cleanly without green coloring. Keeps card boxes compact for long arrays. */
  rawOutput?: boolean | number;
  /** Alias for rawOutput. */
  prettyOutput?: boolean | number;
  /** When true (or a number specifying threshold), hides large output (e.g. long arrays, big strings)
   * to keep test cards compact. Displays `<hidden (N items)>` or can be set to `"omit"` to completely omit the output line. */
  hideBigOutput?: boolean | number | "omit";
  /** Alias for hideBigOutput. */
  hideLargeOutput?: boolean | number | "omit";
  /** When true, hides output for this test case. Set to "omit" to completely omit the output line. */
  hideOutput?: boolean | "omit";
  /** When false, completely suppresses output display for this test case. Defaults to true. */
  showOutput?: boolean;
  /** When true, hides captured console.log output for this test case. */
  hideLogs?: boolean;
};

export type ClassStepContext<I = any> = {
  /** 1-indexed step number matching `#01`, `#02`, ... in the table. */
  step: number;
  /** Method name (or class name for the constructor step). */
  op: string;
  /** Arguments passed to the constructor or method call. */
  args: any[];
  /** Return value of the operation (normalized to `null` for constructor/undefined). */
  result: any;
  /** Expected value from `expected[step - 1]`. */
  expected: any;
  /** Whether this operation matched `expected` (always `true` for constructor unless it threw). */
  passed: boolean;
  /** Whether this step is the constructor call. */
  isConstructor: boolean;
  /** Execution time of this step in milliseconds. */
  durationMs: number;
  /** Runtime error thrown by this step, if any. */
  error?: unknown;
  /** The class instance (may be `null` if the constructor threw). */
  instance: I | null;
};

export type ClassTestCase<C extends new (...args: any[]) => any = any> = {
  name?: string;
  operations: string[];
  args: any[][];
  expected: any[];
  /** When true, treats array output order as insensitive for this test case. */
  unordered?: boolean;
  /** When true, hides captured method console.log output for this test case. */
  hideLogs?: boolean;
  /** Callback run after each operation in its own log-capture block. */
  onStep?: (ctx: ClassStepContext<InstanceType<C>>) => void;
};

export type FnLabelMode = "both" | "number" | "name";

/** Base options common to all test runners. */
export type BaseTestOptions<F extends (...args: any[]) => any = any> = {
  /** Controls whether the top header banner is displayed. Defaults to true. */
  showHeader?: boolean;
  /** When true, treats array output order as insensitive across all test cases. Defaults to false. */
  unordered?: boolean;
  /** Suite-level custom comparator. Overridden by per-test case `compare`. */
  compare?: (
    actual: ReturnType<F>,
    expected: any,
    actualInput: Parameters<F>,
  ) => boolean;
};

/** Options for standard single-function test runner (`runTests`). */
export type TestOptions<F extends (...args: any[]) => any = any> = BaseTestOptions<F> & {
  /** When false, disables rich visual diagrams (trees, 2D grids, graphs) before test execution. Defaults to true. */
  visualizeInput?: boolean;
  /** When false, disables visual table/structure rendering for expected output and diff. Defaults to true. */
  visualizeOutput?: boolean;
  /** When false, suppresses the plain `param = value` lines printed below visual input blocks. Defaults to true. */
  showStringInput?: boolean;
  /** When true (or a number specifying breakLength), formats output using Node's raw inspect so arrays and objects
   * dynamically wrap across lines cleanly without green coloring. Keeps card boxes compact for long arrays. */
  rawOutput?: boolean | number;
  /** Alias for rawOutput. */
  prettyOutput?: boolean | number;
  /** When true (or a number specifying threshold), hides large output (e.g. long arrays, big strings)
   * to keep test cards compact. Displays `<hidden (N items)>` or can be set to `"omit"` to completely omit the output line. Defaults to false. */
  hideBigOutput?: boolean | number | "omit";
  /** Alias for hideBigOutput. */
  hideLargeOutput?: boolean | number | "omit";
  /** When true, hides output across all test cases. Set to "omit" to completely omit the output line. Defaults to false. */
  hideOutput?: boolean | "omit";
  /** When false, completely suppresses output display. Defaults to true. */
  showOutput?: boolean;
  /** When true, hides captured console.log output across all test cases. Defaults to false. */
  hideLogs?: boolean;
  /** Controls whether the index failure hint (↳ index [i]: expected X, got Y) is displayed on failure. Defaults to true. */
  showHint?: boolean;
  /** Suite-level default for graph direction (true for directed, false for undirected). Overridden by per-test case `isDirected`. */
  isDirected?: boolean;
  /** Suite-level default to reverse edge direction in graph visualizations (swaps u↔v). Overridden by per-test case `reverseEdges`. */
  reverseEdges?: boolean;
  /** Suite-level default for how to visualize ambiguous 2D arrays ('auto' | 'grid' | 'graph' | 'plane'). Overridden by per-test case `visualizeAs`. */
  visualizeAs?: VisualizeAs;
  /** Suite-level default for grid visualization mode ('auto' | 'board' | 'maze' | 'binary' | 'sudoku' | 'numeric' | 'chess' | 'plane' | 'none'). Overridden by per-test case `gridMode`. */
  gridMode?: GridMode;
  /** Custom mapping for matrix grid cell representation and color-coding. */
  gridMapping?: GridMapping;
  /** When true, forces 1D primitive arrays and non-square/small 2D arrays to render as an ASCII grid (also overrides graph edge-list detection on inputs). */
  forceGrid?: boolean;
  /** When true, forces 2D numeric/string arrays to render as a graph edge list. */
  forceGraph?: boolean;
};

/** Alias for `TestOptions`. */
export type RunTestOptions<F extends (...args: any[]) => any = any> = TestOptions<F>;

/** Format of relative speed comparison in runCompare. */
export type CompareFormat = "multiplier" | "percent" | "none" | false;

/** Mode of relative speed comparison in runCompare. */
export type CompareMode = "faster" | "slower" | "baseline";

/** Options for multi-implementation runtime comparison (`runCompare`). */
export type CompareOptions<F extends (...args: any[]) => any = any> = BaseTestOptions<F> & {
  /** When false, omits inline input values in test headers. Defaults to true. */
  showStringInput?: boolean;
  /** Controls how functions are labeled: `"name"` (default), `"number"` (`[1]`), or `"both"`. */
  fnLabel?: FnLabelMode;
  /** When true, suppresses per-test outputs and displays only the summary table. Defaults to true. */
  summaryOnly?: boolean;
  /** When false, suppresses per-test outputs (alias for `summaryOnly: false` when `true`). Defaults to false. */
  showTests?: boolean;
  /** When true, renders rich visualizations (trees, grids, graphs) for each test. Defaults to false. */
  visualizeInput?: boolean;
  /** Suite-level default for graph direction (true for directed, false for undirected). */
  isDirected?: boolean;
  /** Suite-level default to reverse edge direction in graph visualizations. */
  reverseEdges?: boolean;
  /** Suite-level default for how to visualize ambiguous 2D arrays ('auto' | 'grid' | 'graph' | 'plane'). */
  visualizeAs?: VisualizeAs;
  /** Suite-level default for grid visualization mode. */
  gridMode?: GridMode;
  /** Custom mapping for matrix grid cell representation and color-coding. */
  gridMapping?: GridMapping;
  /** When true, forces 1D primitive arrays and non-square/small 2D arrays to render as an ASCII grid (also overrides graph edge-list detection on inputs). */
  forceGrid?: boolean;
  /** When true, forces 2D numeric/string arrays to render as a graph edge list. */
  forceGraph?: boolean;
  /** Display format for relative speed comparison: `"multiplier"` (default), `"percent"`, `"none"`, or `false`. */
  compareFormat?: CompareFormat;
  /** Relative speed comparison mode: `"faster"` (default), `"slower"`, or `"baseline"`. */
  compareMode?: CompareMode;
  /** When false, hides the `◀` fastest-function badge in per-test rows and the summary table. Defaults to true. */
  showFastest?: boolean;
};

/** Alias for `CompareOptions`. */
export type RunCompareOptions<F extends (...args: any[]) => any = any> = CompareOptions<F>;

/** Options for interactive class / OOP test runner (`runClassTests`). */
export type ClassTestOptions<C extends new (...args: any[]) => any = any> = {
  /** Controls whether the top header banner is displayed. Defaults to true. */
  showHeader?: boolean;
  /** When true, treats array output order as insensitive across all operations. Defaults to false. */
  unordered?: boolean;
  /** Controls whether the index failure hint (↳ index [i]: expected X, got Y) is displayed on failure. Defaults to true. */
  showHint?: boolean;
  /** When true, hides captured method console.log output across all test cases. Defaults to false. */
  hideLogs?: boolean;
  /** When true, shows grouped console logs only for failing or erroring steps. Defaults to false. */
  onlyFailedLogs?: boolean;
  /** Callback run after each operation in its own log-capture block (excluded from step timing). */
  onStep?: (ctx: ClassStepContext<InstanceType<C>>) => void;
  /** When true, displays a per-step execution Time column in the step table. Defaults to false. */
  showStepTime?: boolean;
  /** When true, collapses consecutive passing steps into summary rows. Defaults to false. */
  failuresOnly?: boolean;
  /** When true, prints detailed `- Expected:` / `+ Received:` diffs below the table for failed steps. Defaults to false. */
  showDiff?: boolean;
};

export type RenderedTestBlock = {
  passed: boolean;
  testIndex: number;
  name?: string;
  timeStr: string;
  timeMs: number;
  body: string[];
  naturalWidth: number;
};
