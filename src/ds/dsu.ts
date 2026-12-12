/**
 * Generic Disjoint Set Union (Union-Find) with path compression and union by size.
 *
 * Supports:
 *   - Numeric size initialization: `new DSU(n)` (registers `0 .. n - 1`)
 *   - Iterable initialization: `new DSU(["a", "b", "c"])`
 *   - Lazy/dynamic registration: `new DSU<string>()` (auto-registers on `find` / `union`)
 */
export class DisjointSet<T = number> {
  private parent = new Map<T, T>();
  private compSize = new Map<T, number>();
  private _count = 0;

  constructor(initial?: number | Iterable<T>) {
    if (initial !== undefined) {
      this.reset(initial);
    }
  }

  /** Number of disjoint components currently in the set. */
  get count(): number {
    return this._count;
  }

  /** Total number of registered elements. */
  get size(): number {
    return this.parent.size;
  }

  /** Returns true if `x` is currently registered in the DSU. */
  has(x: T): boolean {
    return this.parent.has(x);
  }

  /** Registers `x` as a singleton component if not already present. Returns true if added. */
  add(x: T): boolean {
    if (this.parent.has(x)) {
      return false;
    }
    this.parent.set(x, x);
    this.compSize.set(x, 1);
    this._count++;
    return true;
  }

  /**
   * Finds the root representative of `x` using iterative path halving.
   * Auto-registers `x` if it is not yet present.
   */
  find(x: T): T {
    if (!this.parent.has(x)) {
      this.add(x);
      return x;
    }

    let curr = x;
    while (this.parent.get(curr) !== curr) {
      const p = this.parent.get(curr)!;
      const gp = this.parent.get(p)!;
      this.parent.set(curr, gp);
      curr = gp;
    }
    return curr;
  }

  /**
   * Unions the components containing `a` and `b` by size.
   * Auto-registers `a` or `b` if not yet present.
   * Returns true if a merge occurred, or false if they were already connected.
   */
  union(a: T, b: T): boolean {
    let rootA = this.find(a);
    let rootB = this.find(b);
    if (rootA === rootB) {
      return false;
    }

    const sizeA = this.compSize.get(rootA)!;
    const sizeB = this.compSize.get(rootB)!;
    if (sizeA < sizeB) {
      [rootA, rootB] = [rootB, rootA];
    }

    this.parent.set(rootB, rootA);
    this.compSize.set(rootA, sizeA + sizeB);
    this.compSize.delete(rootB);
    this._count--;
    return true;
  }

  /** Returns true if `a` and `b` belong to the same component (false if either is unregistered). */
  connected(a: T, b: T): boolean {
    if (!this.parent.has(a) || !this.parent.has(b)) {
      return false;
    }
    return this.find(a) === this.find(b);
  }

  /** Returns the size of the component containing `x`, or 0 if `x` is unregistered. */
  getSize(x: T): number {
    if (!this.parent.has(x)) {
      return 0;
    }
    return this.compSize.get(this.find(x))!;
  }

  /** Returns all disjoint components as arrays of elements. */
  groups(): T[][] {
    const map = new Map<T, T[]>();
    for (const item of this.parent.keys()) {
      const root = this.find(item);
      let group = map.get(root);
      if (!group) {
        group = [];
        map.set(root, group);
      }
      group.push(item);
    }
    return Array.from(map.values());
  }

  /** Clears the DSU and optionally re-initializes it with `0 .. n - 1` or an iterable. */
  reset(initial?: number | Iterable<T>): void {
    this.parent.clear();
    this.compSize.clear();
    this._count = 0;

    if (typeof initial === "number") {
      if (!Number.isInteger(initial) || initial < 0) {
        throw new RangeError(`DSU size must be a non-negative integer, received ${initial}`);
      }
      for (let i = 0; i < initial; i++) {
        this.add(i as T);
      }
    } else if (initial !== undefined) {
      for (const item of initial) {
        this.add(item);
      }
    }
  }
}

export { DisjointSet as DSU };
