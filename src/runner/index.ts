export type {
  ExpectedOutput,
  TestCase,
  ClassStepContext,
  ClassTestCase,
  FnLabelMode,
  BaseTestOptions,
  TestOptions,
  RunTestOptions,
  CompareFormat,
  CompareMode,
  CompareOptions,
  RunCompareOptions,
  ClassTestOptions,
  RenderedTestBlock,
} from "./types.js";

export { renderInputBlock } from "./cards.js";
export { runTests } from "./run-tests.js";
export { runClassTests } from "./run-class-tests.js";
export { runCompare } from "./run-compare.js";

// Re-export utilities for general import and backward compatibility
export type { VisualizeAs, GridMode, GridMapping } from "#render/display.js";
export { cloneValue } from "#utils/clone.js";
export { formatValue, matrixToString } from "#render/display.js";
export {
  smartCompare,
  compareUnorderedArrays,
  compareUnordered2DArrays,
  compareGroupAnagrams,
  compare3Sum,
} from "#utils/compare.js";
