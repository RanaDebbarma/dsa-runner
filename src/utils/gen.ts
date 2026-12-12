import type { TestCase } from "#runner";
import { createLinkedList, ListNode } from "#ds/linked-list.js";
import { createBinaryTree, TreeNode } from "#ds/tree.js";
import { cloneValue } from "#utils/clone.js";

export interface SortedArrayOptions {
  /** Ensure all elements are strictly increasing. Default: false. */
  unique?: boolean;
}

export interface IntervalOptions {
  /** Minimum interval length (right - left). Default: 0. */
  minLen?: number;
  /** Maximum interval length (right - left). Default: 100. */
  maxLen?: number;
}

export interface GraphEdgeOptions {
  /** Directed edges (default: false). */
  directed?: boolean;
  /** Include a 3rd weight element [u, v, w] (default: false). */
  weighted?: boolean;
  minWeight?: number;
  maxWeight?: number;
  /** Enforce u < v (when directed) to guarantee a DAG (default: false). */
  dag?: boolean;
  /** Allow self-loops u === v (default: false). */
  allowSelfLoops?: boolean;
  /** Use 1..n vertex labels instead of 0..n-1 (default: false). */
  oneIndexed?: boolean;
}

export interface TreeGenOptions {
  minVal?: number;
  maxVal?: number;
  /** Probability of a child slot being null when building level-order array. Default: 0.25. */
  nullProb?: number;
}

export interface LinkedListGenOptions {
  minVal?: number;
  maxVal?: number;
  sorted?: boolean;
}

export interface Rng {
  /** Raw float in [0, 1). */
  next(): number;
  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number;
  /** Boolean with given probability of true (default: 0.5). */
  bool(prob?: number): boolean;
  /** Random element from a non-empty array. */
  pick<T>(arr: readonly T[]): T;
  /** Returns a new shuffled copy of `arr` (Fisher-Yates). */
  shuffle<T>(arr: readonly T[]): T[];
  /** Returns `k` distinct elements sampled from `arr`. */
  sample<T>(arr: readonly T[], k: number): T[];
  /** Array of length `length` populated by `fn(index)`. */
  array<T>(length: number, fn: (index: number) => T): T[];
  /** Sorted array of integers in [min, max]. */
  sortedArray(
    length: number,
    min: number,
    max: number,
    opts?: SortedArrayOptions,
  ): number[];
  /** Shuffled permutation of [start, start + n - 1]. */
  permutation(n: number, start?: number): number[];
  /** Random string of `length` from `alphabet` (default: lowercase a-z). */
  string(length: number, alphabet?: string): string;
  /** 2D matrix of size `rows x cols` populated by `fn(r, c)`. */
  matrix<T>(rows: number, cols: number, fn: (r: number, c: number) => T): T[][];
  /** Array of `[left, right]` intervals with `left <= right`. */
  intervals(
    count: number,
    minStart: number,
    maxStart: number,
    opts?: IntervalOptions,
  ): [number, number][];
  /** Edge list of up to `m` edges on `n` vertices (deduplicated). */
  graphEdges(n: number, m: number, opts?: GraphEdgeOptions): number[][];
  /** Level-order array with `n` non-null nodes, suitable for `createBinaryTree`. */
  treeArray(n: number, opts?: TreeGenOptions): (number | null)[];
  /** Binary tree with `n` nodes. */
  tree(n: number, opts?: TreeGenOptions): TreeNode | null;
  /** Linked list with `n` nodes. */
  linkedList(n: number, opts?: LinkedListGenOptions): ListNode | null;
}

/**
 * Creates a deterministic seeded PRNG (Mulberry32) with DSA input helpers.
 */
export function createRng(seed = 42): Rng {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const int = (min: number, max: number): number => {
    if (min > max) {
      throw new RangeError(`int(min, max): min (${min}) > max (${max})`);
    }
    return min + Math.floor(next() * (max - min + 1));
  };

  const bool = (prob = 0.5): boolean => next() < prob;

  const pick = <T>(arr: readonly T[]): T => {
    if (arr.length === 0) {
      throw new RangeError("pick(): cannot pick from an empty array");
    }
    return arr[int(0, arr.length - 1)];
  };

  const shuffle = <T>(arr: readonly T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = int(0, i);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const sample = <T>(arr: readonly T[], k: number): T[] => {
    if (k < 0 || k > arr.length) {
      throw new RangeError(`sample(): k (${k}) out of bounds [0, ${arr.length}]`);
    }
    return shuffle(arr).slice(0, k);
  };

  const array = <T>(length: number, fn: (index: number) => T): T[] =>
    Array.from({ length }, (_, i) => fn(i));

  const sortedArray = (
    length: number,
    min: number,
    max: number,
    opts: SortedArrayOptions = {},
  ): number[] => {
    const { unique = false } = opts;
    if (unique) {
      const span = max - min + 1;
      if (length > span) {
        throw new RangeError(
          `sortedArray(): cannot pick ${length} unique values from [${min}, ${max}]`,
        );
      }
      // Floyd's algorithm for O(length) unique sampling without allocating full range
      const chosen = new Set<number>();
      for (let i = span - length; i < span; i++) {
        const v = min + int(0, i);
        chosen.add(chosen.has(v) ? min + i : v);
      }
      return Array.from(chosen).sort((a, b) => a - b);
    }
    return array(length, () => int(min, max)).sort((a, b) => a - b);
  };

  const permutation = (n: number, start = 0): number[] =>
    shuffle(array(n, (i) => start + i));

  const string = (
    length: number,
    alphabet = "abcdefghijklmnopqrstuvwxyz",
  ): string => {
    if (alphabet.length === 0 && length > 0) {
      throw new RangeError("string(): alphabet must be non-empty");
    }
    let out = "";
    for (let i = 0; i < length; i++) {
      out += alphabet[int(0, alphabet.length - 1)];
    }
    return out;
  };

  const matrix = <T>(
    rows: number,
    cols: number,
    fn: (r: number, c: number) => T,
  ): T[][] => array(rows, (r) => array(cols, (c) => fn(r, c)));

  const intervals = (
    count: number,
    minStart: number,
    maxStart: number,
    opts: IntervalOptions = {},
  ): [number, number][] => {
    const { minLen = 0, maxLen = 100 } = opts;
    return array(count, () => {
      const left = int(minStart, maxStart);
      return [left, left + int(minLen, maxLen)];
    });
  };

  const graphEdges = (
    n: number,
    m: number,
    opts: GraphEdgeOptions = {},
  ): number[][] => {
    const {
      directed = false,
      weighted = false,
      minWeight = 1,
      maxWeight = 100,
      dag = false,
      allowSelfLoops = false,
      oneIndexed = false,
    } = opts;

    const offset = oneIndexed ? 1 : 0;
    const isDirected = directed || dag;
    const seen = new Set<string>();
    const edges: number[][] = [];
    const maxPossible = dag
      ? (n * (n - 1)) / 2
      : isDirected
        ? n * n - (allowSelfLoops ? 0 : n)
        : (n * (n - 1)) / 2 + (allowSelfLoops ? n : 0);
    const target = Math.min(m, Math.max(0, maxPossible));

    while (edges.length < target) {
      let u = int(0, n - 1);
      let v = int(0, n - 1);
      if (!allowSelfLoops && u === v) continue;
      if (dag && u > v) [u, v] = [v, u];

      const key = isDirected
        ? `${u},${v}`
        : `${Math.min(u, v)},${Math.max(u, v)}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const edge = [u + offset, v + offset];
      if (weighted) edge.push(int(minWeight, maxWeight));
      edges.push(edge);
    }
    return edges;
  };

  const treeArray = (
    n: number,
    opts: TreeGenOptions = {},
  ): (number | null)[] => {
    const { minVal = 0, maxVal = 100, nullProb = 0.25 } = opts;
    if (n <= 0) return [];

    const result: (number | null)[] = [int(minVal, maxVal)];
    const queue: number[] = [0]; // indices of non-null nodes in result
    let remaining = n - 1;
    let qHead = 0;

    while (remaining > 0 && qHead < queue.length) {
      qHead++;
      for (let child = 0; child < 2 && remaining > 0; child++) {
        // Force a non-null node if no other open parent slots remain
        const mustPlace = qHead >= queue.length && child === 1;
        if (mustPlace || !bool(nullProb)) {
          result.push(int(minVal, maxVal));
          queue.push(result.length - 1);
          remaining--;
        } else {
          result.push(null);
        }
      }
    }
    return result;
  };

  const tree = (n: number, opts?: TreeGenOptions): TreeNode | null =>
    createBinaryTree(treeArray(n, opts));

  const linkedList = (
    n: number,
    opts: LinkedListGenOptions = {},
  ): ListNode | null => {
    const { minVal = 0, maxVal = 100, sorted = false } = opts;
    const vals = sorted
      ? sortedArray(n, minVal, maxVal)
      : array(n, () => int(minVal, maxVal));
    return createLinkedList(vals);
  };

  return {
    next,
    int,
    bool,
    pick,
    shuffle,
    sample,
    array,
    sortedArray,
    permutation,
    string,
    matrix,
    intervals,
    graphEdges,
    treeArray,
    tree,
    linkedList,
  };
}

export interface StressCaseOptions<Args extends any[], R> {
  seed?: number;
  name?: string;
  unordered?: boolean;
  showStringInput?: boolean;
  compare?: TestCase<(...args: Args) => R>["compare"];
}

/**
 * Generates a deterministic TestCase by computing `output` via `refFn`
 * on a cloned copy of the input built by `buildInput(rng)`.
 */
export function stressCase<Args extends any[], R>(
  refFn: (...args: Args) => R,
  buildInput: (rng: Rng) => NoInfer<Args>,
  options: number | StressCaseOptions<Args, R> = {},
): TestCase<(...args: Args) => R> {
  const opts = typeof options === "number" ? { seed: options } : options;
  const rng = createRng(opts.seed ?? 42);
  const input = buildInput(rng);
  const cloned = cloneValue(input) as Args;
  const output = refFn(...cloned);

  const testCase: TestCase<(...args: Args) => R> = { input, output };
  if (opts.name !== undefined) testCase.name = opts.name;
  if (opts.unordered !== undefined) testCase.unordered = opts.unordered;
  if (opts.showStringInput !== undefined)
    testCase.showStringInput = opts.showStringInput;
  if (opts.compare !== undefined) testCase.compare = opts.compare;
  return testCase;
}

export interface StressCasesOptions<Args extends any[], R> {
  baseSeed?: number;
  name?: string | ((index: number, seed: number) => string);
  unordered?: boolean;
  showStringInput?: boolean;
  compare?: TestCase<(...args: Args) => R>["compare"];
}

/**
 * Generates `count` deterministic stress TestCases using seeds `baseSeed..baseSeed + count - 1`.
 */
export function stressCases<Args extends any[], R>(
  count: number,
  refFn: (...args: Args) => R,
  buildInput: (rng: Rng, index: number) => NoInfer<Args>,
  options: number | StressCasesOptions<Args, R> = {},
): TestCase<(...args: Args) => R>[] {
  const opts = typeof options === "number" ? { baseSeed: options } : options;
  const baseSeed = opts.baseSeed ?? 1;

  return Array.from({ length: count }, (_, i) => {
    const seed = baseSeed + i;
    const name =
      typeof opts.name === "function"
        ? opts.name(i, seed)
        : opts.name !== undefined
          ? `${opts.name} #${i + 1}`
          : undefined;

    return stressCase(refFn, (rng) => buildInput(rng, i), {
      seed,
      name,
      unordered: opts.unordered,
      showStringInput: opts.showStringInput,
      compare: opts.compare,
    });
  });
}
