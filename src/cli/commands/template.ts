import * as p from "@clack/prompts";
import chalk from "chalk";
import fs from "node:fs";
import path from "node:path";
import { toCamelCase } from "#cli/title-helper.js";
import { TEMPLATES } from "#cli/templates/boilerplates.js";
import { buildTemplateInputs } from "#cli/parser/index.js";
import { findWorkspaceTsFiles, getWorkspaceRoot } from "#cli/file-detector.js";
import { parseCliArgs, promptClipboardTemplate } from "./clipboard-prompt.js";
import { cliBadge, cliOutro, formatQuickOption, promptFnAndLc, selectTemplate } from "./ui.js";

async function main() {
  const targetDir = process.env.INIT_CWD || process.cwd();
  const { argFile, skipClipboard } = parseCliArgs(); // optional: dsa template practice.ts --no-clipboard

  p.intro(cliBadge("template"));

  let outputPath = "";

  if (argFile) {
    outputPath = path.resolve(targetDir, argFile);
    p.log.info(`${chalk.dim("Target:")} ${chalk.cyan(path.relative(process.cwd(), outputPath))}`);
  } else {
    const wsRoot = getWorkspaceRoot(targetDir);
    const detectedFiles = findWorkspaceTsFiles(targetDir);

    const promptCustomPath = async (): Promise<string> => {
      const val = await p.text({
        message: "File path",
        placeholder: "e.g. playground/practice/practice.ts",
      });
      if (p.isCancel(val) || !(val as string).trim()) {
        p.cancel("Cancelled.");
        process.exit(0);
      }
      return path.resolve(wsRoot, (val as string).trim());
    };

    if (detectedFiles.length === 0) {
      outputPath = await promptCustomPath();
    } else {
      const recentFile = detectedFiles[0];

      const topRecent = detectedFiles.slice(0, 3);
      const selectOptions = [
        ...topRecent.map((f, i) => ({
          label: formatQuickOption(i, f.relativePath, f.isInTargetDir),
          value: f.absolutePath,
        })),
        { label: chalk.dim("Enter a different file path..."), value: "custom" },
      ];

      const chosen = await p.select({
        message: "Target file",
        initialValue: recentFile.absolutePath,
        options: selectOptions,
      });
      if (p.isCancel(chosen)) { p.cancel("Cancelled."); process.exit(0); }
      outputPath = chosen === "custom" ? await promptCustomPath() : (chosen as string);
    }
  }

  if (!fs.existsSync(outputPath)) {
    p.cancel(`File not found: ${path.relative(process.cwd(), outputPath)}`);
    process.exit(1);
  }

  const basename = path.basename(outputPath);
  const rawName = basename.replace(/\.ts$/i, "").replace(/^\d+\./, "");
  const defaultFnName = toCamelCase(rawName) || "solution";

  // Check if existing file already has a LeetCode comment like // LeetCode 297
  let existingLcNumber = "";
  if (fs.existsSync(outputPath)) {
    try {
      const existing = fs.readFileSync(outputPath, "utf-8");
      const lcMatch = existing.match(/\/\/\s*LeetCode\s*(\d+)/i);
      if (lcMatch) {
        existingLcNumber = lcMatch[1];
      }
    } catch {
      // ignore
    }
  }

  // ── Check Clipboard for testcases & infer signature ──────────────────────
  let { clipboardCasesStr, sig, inferredTemplateType, parsedClipboard } =
    await promptClipboardTemplate(skipClipboard);

  // ── Template selection ───────────────────────────────────────────────────
  const templateChoice = await selectTemplate(inferredTemplateType);

  if (parsedClipboard.length > 0 && inferredTemplateType && templateChoice !== inferredTemplateType) {
    const built = buildTemplateInputs(parsedClipboard, templateChoice);
    clipboardCasesStr = built.casesStr;
    sig = built.sig;
  }

  // ── Derive function/class name & optional LC number ─────────────────────
  const isClassTemplate = templateChoice === "class-design";
  const resolvedDefaultName = (isClassTemplate && sig?.className) ? sig.className : defaultFnName;
  const { fnName, lcNumber } = await promptFnAndLc({
    isClassTemplate,
    defaultName: resolvedDefaultName,
    existingLcNumber,
  });

  // ── Overwrite confirmation ───────────────────────────────────────────────
  const stat = fs.statSync(outputPath);
  if (stat.size > 0) {
    p.log.warn(`${chalk.yellow("Exists")} ${chalk.dim(`(${stat.size}B)`)} — will be overwritten`);
    const ok = await p.confirm({
      message: "Overwrite with new template?",
      initialValue: true,
    });
    if (!ok || p.isCancel(ok)) {
      p.cancel("Aborted.");
      process.exit(0);
    }
  }

  const chosen = TEMPLATES.find((t) => t.value === templateChoice)!;
  const content = chosen.fn(fnName, clipboardCasesStr, sig, lcNumber);
  fs.writeFileSync(outputPath, content, "utf-8");

  // ── Open in VS Code ──────────────────────────────────────────────────────
  try {
    const { execSync } = await import("node:child_process");
    execSync(`code "${outputPath}"`);
  } catch {
    // ignore if code CLI not in PATH
  }

  p.outro(cliOutro("Template written:", path.relative(process.cwd(), outputPath)));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
