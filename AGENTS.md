# dsa-runner — Framework & Agent Instructions

This repository is the `dsa-runner` npm package: a zero-boilerplate TypeScript test runner, benchmark comparator (`runCompare`), OOP trace runner (`runClassTests`), data structure toolkit, and ASCII visualizer library, plus the `dsa` CLI.

---

## Commands

* **Build `dist/` (`.js` + `.d.ts`)**:
  ```bash
  pnpm run build
  ```
  *(Runs `tsc -p tsconfig.build.json`, which excludes `src/tests/` from `dist/`.)*

* **Run the framework test suite**:
  ```bash
  pnpm test
  ```
  *(Builds `dist/` first and runs `tsx src/tests/feature-test.ts`.)*

* **Preview the npm tarball**:
  ```bash
  npm pack --dry-run
  ```

* **Test the compiled CLI locally**:
  ```bash
  node dist/cli/index.js --help
  ```

* **Run CLI commands from source**:
  ```bash
  pnpm new [file]
  pnpm template [file]
  pnpm populate [file]
  ```

---

## Architecture & Package Layout

```text
src/
├── runner/           # runTests, runClassTests, runCompare, test cards, compare table
├── ds/               # TreeNode, ListNode, GraphNode, DSU/DisjointSet, MinPriorityQueue/MaxPriorityQueue/Heap
├── utils/            # smartCompare, cloneValue, console-capture, stress/RNG (gen.ts)
├── render/           # Terminal formatting, diffs & ASCII visualizers (tree, grid, graph, plane)
├── cli/              # `dsa` CLI (index.ts), commands (new, populate, template), parser/ & templates/
└── tests/            # Comprehensive feature test suite (feature-test.ts)
```

---

## Imports, Exports & Build Rules

* **ESM (`"type": "module"`, `NodeNext`)**: Always include the `.js` extension on relative and `#*` subpath imports inside `src/` (e.g. `import { smartCompare } from "#utils/compare.js";`).
* **Internal `#*` imports vs `dist/`**:
  * [package.json](package.json) maps `"imports"` (`#runner`, `#ds/*`, `#utils/*`, `#render/*`, `#cli/*`) to `./dist/...` so the compiled package resolves them at runtime.
  * [tsconfig.json](tsconfig.json) maps `"paths"` to `./src/...` for TypeScript type-checking.
  * Because `package.json` `"imports"` resolve to `./dist/`, always run `pnpm run build` (or `pnpm test`, which builds first) after editing `src/` before testing.
* **Public `"exports"`**: `.`, `./runner`, `./ds/*`, `./utils/*`, and `./render/*` (supporting both extensionless and `.js` consumer imports) point to `./dist/...`.
* **CLI `"bin"`**: `"dsa": "./dist/cli/index.js"` (entry file [src/cli/index.ts](src/cli/index.ts) must keep `#!/usr/bin/env node` at line 1).
* **pnpm build scripts**: [pnpm-workspace.yaml](pnpm-workspace.yaml) allows `esbuild` build scripts for `tsx`.
