import * as p from "@clack/prompts";
import fs from "node:fs";
import path from "node:path";
import { titleFormat, toCamelCase } from "#cli/title-helper.js";
import { TEMPLATES } from "#cli/templates/boilerplates.js";
import {
  readClipboard,
  parseLeetCodeText,
  formatParsedCasesForTs,
  inferFunctionSignature,
  detectTemplateType,
  SignatureInfo,
} from "#cli/parser/index.js";
import { findWorkspaceTsFiles, getWorkspaceRoot } from "#cli/file-detector.js";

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
  const argFile = process.argv[2]; // e.g. `pnpm new practice.ts`

  p.intro("  ✦ DSA Template & File Generator  ");

  let outputPath = "";
  let rawName = "";

  if (argFile) {
    // Direct file argument: `pnpm new practice.ts` or `pnpm new 5.my-problem.ts`
    outputPath = path.resolve(targetDir, argFile);
    const basename = path.basename(outputPath);
    rawName = basename.replace(/\.ts$/i, "").replace(/^\d+\./, "");
    p.log.info(`Target file: ${path.relative(process.cwd(), outputPath)}`);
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
        label: `[${i + 1}] ${d.relDir}${isTerminal ? "  📁 (terminal dir)" : ""}`,
        value: `dir:${d.dirPath}`,
      });
    });

    // Add current terminal directory if not already in recentDirs
    const terminalInRecent = recentDirs.some(
      (d) => d.dirPath.toLowerCase() === path.resolve(targetDir).toLowerCase()
    );
    if (!terminalInRecent) {
      locationOptions.push({
        label: `📁  ${relTermDir || "."}  (terminal dir)`,
        value: `dir:${targetDir}`,
      });
    }

    locationOptions.push(
      { label: "📂  Choose a different directory...", value: "new_choose" },
      { label: "📝  Populate template into an existing file", value: "existing" }
    );

    const choice = await p.select({
      message: "Create new file in:",
      initialValue: locationOptions[0]?.value ?? "new_choose",
      options: locationOptions,
    });
    if (p.isCancel(choice)) { p.cancel("Cancelled."); process.exit(0); }

    // ── Step 2: Determine creation dir or existing file ───────────────────
    let creationDir = targetDir;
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
            label: `[${i + 1}] ${f.relativePath}${f.isInTargetDir ? "  📁" : ""}`,
            value: f.absolutePath,
          })),
          { label: "✏️  Enter a custom file path...", value: "custom" },
        ];

        const chosen = await p.select({
          message: "Select file to populate template into",
          initialValue: detectedFiles[0].absolutePath,
          options: fileOptions,
        });
        if (p.isCancel(chosen)) { p.cancel("Cancelled."); process.exit(0); }
        outputPath = chosen === "custom" ? await promptCustomPath() : (chosen as string);
      }

      const basename = path.basename(outputPath);
      rawName = basename.replace(/\.ts$/i, "").replace(/^\d+\./, "");
    } else {
      // ── Create new file ────────────────────────────────────────────────
      const relFolder = path.relative(process.cwd(), creationDir).replace(/\\/g, "/") || ".";
      p.log.info(`Target directory: ${relFolder}`);

      const detected = detectNextNumber(creationDir);
      const detectedHint = detected !== null ? `(auto-detected: ${detected})` : "(none found)";

      const numberInput = await p.text({
        message: `Problem number ${detectedHint}`,
        placeholder: detected !== null ? String(detected) : "e.g. 42 (leave blank for no prefix)",
        initialValue: detected !== null ? String(detected) : "",
      });
      if (p.isCancel(numberInput)) { p.cancel("Cancelled."); process.exit(0); }

      const nameInput = await p.text({
        message: "Problem name",
        placeholder: "e.g. Valid Sudoku (leave blank for 'untitled')",
        initialValue: "",
      });
      if (p.isCancel(nameInput)) { p.cancel("Cancelled."); process.exit(0); }

      rawName = (nameInput as string).trim() || "untitled";
      const slug = titleFormat(rawName);
      const filename = buildFilename(numberInput as string, slug);
      outputPath = path.join(creationDir, filename);
    }
  }

  // ── Check Clipboard for testcases & infer signature/template ────────────
  let clipboardCasesStr: string | undefined = undefined;
  let sig: SignatureInfo | undefined = undefined;
  let inferredTemplateType: string | undefined = undefined;

  const rawClipboard = readClipboard();
  if (rawClipboard.trim()) {
    const parsed = parseLeetCodeText(rawClipboard);
    if (parsed.length > 0) {
      inferredTemplateType = detectTemplateType(parsed);
      clipboardCasesStr = formatParsedCasesForTs(parsed, inferredTemplateType);
      sig = inferFunctionSignature(parsed, inferredTemplateType);
      if (inferredTemplateType === "class-design") {
        p.log.info(
          `✔ Auto-filled ${parsed.length} class testcase(s) for ${sig.className || "Class"}`
        );
      } else {
        p.log.info(
          `✔ Auto-filled ${parsed.length} testcase(s) & inferred signature (${sig.paramsCode}): ${sig.returnType}`
        );
      }
    }
  }

  // ── Derive function/class name & prompt for custom override ──────────────
  const defaultFnName = (inferredTemplateType === "class-design" && sig?.className) ? sig.className : (toCamelCase(rawName) || "solution");
  const namePromptMsg = inferredTemplateType === "class-design" ? "Class name (optional)" : "Function name (optional)";
  const fnNameInput = await p.text({
    message: namePromptMsg,
    placeholder: defaultFnName,
    initialValue: "",
  });
  if (p.isCancel(fnNameInput)) { p.cancel("Cancelled."); process.exit(0); }
  const fnName = (fnNameInput as string).trim() || defaultFnName;

  // ── Optional LeetCode problem number ────────────────────────────────────
  const lcNumberInput = await p.text({
    message: "LeetCode question number (optional)",
    placeholder: "e.g. 297 (leave blank for none)",
    initialValue: "",
  });
  if (p.isCancel(lcNumberInput)) { p.cancel("Cancelled."); process.exit(0); }
  const lcNumber = (lcNumberInput as string).trim();


  // ── Template selection ───────────────────────────────────────────────────
  const templateChoice = await p.select({
    message: "Select boilerplate template",
    initialValue: inferredTemplateType || "standard",
    options: TEMPLATES.map((t) => ({
      label: t.label,
      value: t.value,
    })),
  });
  if (p.isCancel(templateChoice)) { p.cancel("Cancelled."); process.exit(0); }

  // Re-format clipboard cases if user picked a different template
  if (clipboardCasesStr && inferredTemplateType && templateChoice !== inferredTemplateType && rawClipboard.trim()) {
    const parsed = parseLeetCodeText(rawClipboard);
    clipboardCasesStr = formatParsedCasesForTs(parsed, templateChoice as string);
    sig = inferFunctionSignature(parsed, templateChoice as string);
  }

  const chosen = TEMPLATES.find((t) => t.value === templateChoice)!;
  const content = chosen.fn(fnName, clipboardCasesStr, sig, lcNumber);

  // ── Overwrite confirmation if file exists ────────────────────────────────
  if (fs.existsSync(outputPath)) {
    const stat = fs.statSync(outputPath);
    if (stat.size > 0) {
      p.log.warn(`File already exists (${stat.size} bytes): ${path.relative(process.cwd(), outputPath)}`);
      const overwrite = await p.confirm({
        message: "Populate template and overwrite current file contents?",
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
  p.outro(`  ✔ Populated & opened: ${relativeOutput}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
