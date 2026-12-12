import * as p from "@clack/prompts";
import chalk from "chalk";
import fs from "node:fs";
import path from "node:path";
import { titleFormat, toCamelCase } from "#cli/title-helper.js";
import { TEMPLATES } from "#cli/templates/boilerplates.js";
import { buildTemplateInputs } from "#cli/parser/index.js";
import { findWorkspaceTsFiles, getWorkspaceRoot } from "#cli/file-detector.js";
import { parseCliArgs, promptClipboardTemplate } from "./clipboard-prompt.js";
import { cliBadge, cliOutro, formatQuickOption, promptFnAndLc, selectTemplate } from "./ui.js";

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Scan target directory for files like `N.*.ts` and return the next number, or null. */
function detectNextNumber(dir: string): number | null {
  if (!fs.existsSync(dir)) return null;
  const entries = fs.readdirSync(dir);
  const nums: number[] = [];

  for (const entry of entries) {
    const match = entry.match(/^(\d+)\./);
    if (match) nums.push(parseInt(match[1], 10));
  }

  if (nums.length === 0) return null;
  return Math.max(...nums) + 1;
}

/** Build the output filename from optional number + slug. */
function buildFilename(number: string, slug: string): string {
  const num = number.trim();
  const name = slug.trim() || "untitled";
  return num ? `${num}.${name}.ts` : `${name}.ts`;
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  const targetDir = process.env.INIT_CWD || process.cwd();
  const { argFile, skipClipboard } = parseCliArgs(); // e.g. `dsa new practice.ts --no-clipboard`

  p.intro(cliBadge("new"));

  let outputPath = "";
  let rawName = "";
  let creationDir = targetDir;

  if (argFile) {
    // Direct file argument: `pnpm new practice.ts` or `pnpm new 5.my-problem.ts`
    outputPath = path.resolve(targetDir, argFile);
    const basename = path.basename(outputPath);
    rawName = basename.replace(/\.ts$/i, "").replace(/^\d+\./, "");
    p.log.info(`${chalk.dim("Target:")} ${chalk.cyan(path.relative(process.cwd(), outputPath))}`);
  } else {
    const wsRoot = getWorkspaceRoot(targetDir);
    const isAtRoot = path.resolve(targetDir).toLowerCase() === wsRoot.toLowerCase();
    const detectedFiles = findWorkspaceTsFiles(targetDir);

    // ── Step 1: Decide what to do ──────────────────────────────────────────
    // Collect unique directories from recent files (up to 3)
    const recentDirs: { dirPath: string; relDir: string; relFile: string }[] = [];
    const seenDirs = new Set<string>();

    for (const file of detectedFiles) {
      const dir = path.dirname(file.absolutePath);
      const normalized = dir.toLowerCase();
      if (!seenDirs.has(normalized)) {
        seenDirs.add(normalized);
        const relDir = path.relative(wsRoot, dir).replace(/\\/g, "/") || ".";
        recentDirs.push({
          dirPath: dir,
          relDir,
          relFile: file.relativePath,
        });
        if (recentDirs.length >= 3) break;
      }
    }

    const relTermDir = path.relative(wsRoot, targetDir).replace(/\\/g, "/") || ".";

    const locationOptions: { label: string; value: string }[] = [];

    // Top recently modified directories with numbered labels [1], [2], [3]
    recentDirs.forEach((d, i) => {
      const isTerminal = d.dirPath.toLowerCase() === path.resolve(targetDir).toLowerCase();
      locationOptions.push({
        label: formatQuickOption(i, d.relDir, isTerminal),
        value: `dir:${d.dirPath}`,
      });
    });

    // Add current terminal directory if not already in recentDirs
    const terminalInRecent = recentDirs.some(
      (d) => d.dirPath.toLowerCase() === path.resolve(targetDir).toLowerCase()
    );
    if (!terminalInRecent) {
      locationOptions.push({
        label: `${chalk.cyan("[·]")} ${relTermDir || "."}${chalk.dim(" (cwd)")}`,
        value: `dir:${targetDir}`,
      });
    }

    locationOptions.push(
      { label: chalk.dim("Choose a different directory..."), value: "new_choose" },
      { label: chalk.dim("Populate an existing file..."), value: "existing" }
    );

    const choice = await p.select({
      message: "Directory",
      initialValue: locationOptions[0]?.value ?? "new_choose",
      options: locationOptions,
    });
    if (p.isCancel(choice)) { p.cancel("Cancelled."); process.exit(0); }

    // ── Step 2: Determine creation dir or existing file ───────────────────
    let isExisting = false;

    if (typeof choice === "string" && choice.startsWith("dir:")) {
      creationDir = choice.slice(4);
    } else if (choice === "new_choose") {
      const customDir = await p.text({
        message: "Enter target directory path",
        placeholder: `e.g. NeetCode150/3.Stack`,
        initialValue: "",
      });
      if (p.isCancel(customDir) || !(customDir as string).trim()) {
        p.cancel("Cancelled.");
        process.exit(0);
      }
      creationDir = path.resolve(wsRoot, (customDir as string).trim());
    } else if (choice === "existing") {
      isExisting = true;
    }

    if (isExisting) {
      // ── Browse / custom path for existing file ─────────────────────────
      const promptCustomPath = async (): Promise<string> => {
        const customPath = await p.text({
          message: "Enter target file path",
          placeholder: "e.g. ./playground/practice/practice.ts",
          initialValue: "",
        });
        if (p.isCancel(customPath) || !(customPath as string).trim()) {
          p.cancel("Cancelled.");
          process.exit(0);
        }
        return path.resolve(targetDir, (customPath as string).trim());
      };

      if (detectedFiles.length === 0) {
        outputPath = await promptCustomPath();
      } else {
        const topRecent = detectedFiles.slice(0, 3);
        const fileOptions = [
          ...topRecent.map((f, i) => ({
            label: formatQuickOption(i, f.relativePath, f.isInTargetDir),
            value: f.absolutePath,
          })),
          { label: chalk.dim("Enter a custom file path..."), value: "custom" },
        ];

        const chosen = await p.select({
          message: "Target file",
          initialValue: detectedFiles[0].absolutePath,
          options: fileOptions,
        });
        if (p.isCancel(chosen)) { p.cancel("Cancelled."); process.exit(0); }
        outputPath = chosen === "custom" ? await promptCustomPath() : (chosen as string);
      }

      const basename = path.basename(outputPath);
      rawName = basename.replace(/\.ts$/i, "").replace(/^\d+\./, "");
    } else {
      const relFolder = path.relative(process.cwd(), creationDir).replace(/\\/g, "/") || ".";
      p.log.info(`${chalk.dim("Dir:")} ${chalk.cyan(relFolder)}`);
    }
  }

  // ── Check Clipboard for testcases & infer signature/template ────────────
  let { clipboardCasesStr, sig, inferredTemplateType, parsedClipboard } =
    await promptClipboardTemplate(skipClipboard);

  // ── Template selection (right after directory / clipboard) ───────────────
  const templateChoice = await selectTemplate(inferredTemplateType);

  // Re-format clipboard cases if user picked a different template
  if (parsedClipboard.length > 0 && inferredTemplateType && templateChoice !== inferredTemplateType) {
    const built = buildTemplateInputs(parsedClipboard, templateChoice);
    clipboardCasesStr = built.casesStr;
    sig = built.sig;
  }

  // ── Create new file: Problem number & name ───────────────────────────────
  if (!outputPath) {
    const detected = detectNextNumber(creationDir);
    const detectedHint = detected !== null ? chalk.dim(`(next: ${detected})`) : chalk.dim("(optional)");

    const numberInput = await p.text({
      message: `Problem # ${detectedHint}`,
      placeholder: detected !== null ? String(detected) : "e.g. 42",
      initialValue: detected !== null ? String(detected) : "",
    });
    if (p.isCancel(numberInput)) { p.cancel("Cancelled."); process.exit(0); }

    const nameInput = await p.text({
      message: "Problem name",
      placeholder: "e.g. Valid Sudoku (blank = untitled)",
      initialValue: "",
    });
    if (p.isCancel(nameInput)) { p.cancel("Cancelled."); process.exit(0); }

    rawName = (nameInput as string).trim() || "untitled";
    const slug = titleFormat(rawName);
    const filename = buildFilename(numberInput as string, slug);
    outputPath = path.join(creationDir, filename);
  }

  // ── Derive function/class name & optional LC number ─────────────────────
  const isClassTemplate = templateChoice === "class-design";
  const defaultFnName = (isClassTemplate && sig?.className) ? sig.className : (toCamelCase(rawName) || "solution");
  const { fnName, lcNumber } = await promptFnAndLc({
    isClassTemplate,
    defaultName: defaultFnName,
  });

  const chosen = TEMPLATES.find((t) => t.value === templateChoice)!;
  const content = chosen.fn(fnName, clipboardCasesStr, sig, lcNumber);

  // ── Overwrite confirmation if file exists ────────────────────────────────
  if (fs.existsSync(outputPath)) {
    const stat = fs.statSync(outputPath);
    if (stat.size > 0) {
      p.log.warn(`${chalk.yellow("Exists")} ${chalk.dim(`(${stat.size}B):`)} ${chalk.cyan(path.relative(process.cwd(), outputPath))}`);
      const overwrite = await p.confirm({
        message: "Overwrite existing file?",
        initialValue: true,
      });
      if (!overwrite || p.isCancel(overwrite)) {
        p.cancel("Aborted — file was not modified.");
        process.exit(0);
      }
    }
  } else {
    const dir = path.dirname(outputPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  fs.writeFileSync(outputPath, content, "utf-8");

  // Automatically open in VS Code
  try {
    const { execSync } = await import("node:child_process");
    execSync(`code "${outputPath}"`);
  } catch {
    // Ignore if 'code' CLI is not in PATH
  }

  const relativeOutput = path.relative(process.cwd(), outputPath);
  p.outro(cliOutro("Created", relativeOutput));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
