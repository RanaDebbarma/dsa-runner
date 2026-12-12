import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import * as p from "@clack/prompts";
import chalk from "chalk";
import {
  parseLeetCodeText,
  formatParsedCasesForTs,
  formatMultiParamTreeCases,
  detectTemplateType,
  readClipboard,
  ParsedResult,
  StandardTestCase,
} from "#cli/parser/index.js";
import { findWorkspaceTsFiles } from "#cli/file-detector.js";
import { cliBadge, cliOutro, formatQuickOption } from "./ui.js";

/** Detect template type from target file content or fallback to parsed cases. */
export function detectFileTemplate(fileContent: string, fallbackCases: ParsedResult[]): string {
  if (fileContent.includes("runClassTests")) return "class-design";
  if (fileContent.includes("createBinaryTree") || fileContent.includes("#ds/tree.js") || fileContent.includes("dsa-runner/ds/tree")) {
    const isMultiParamTree =
      fileContent.includes(".find(") ||
      /\bconst\s+tree\d+\s*=/.test(fileContent) ||
      (fileContent.match(/:\s*TreeNode\b/g) || []).length >= 2;
    return isMultiParamTree ? "multi-param-tree" : "binary-tree";
  }
  if (fileContent.includes("createCyclicLinkedList")) return "cyclic-linked-list";
  if (fileContent.includes("createLinkedList") || fileContent.includes("#ds/linked-list.js") || fileContent.includes("dsa-runner/ds/linked-list")) return "linked-list";
  if (fileContent.includes("createGraph") || fileContent.includes("#ds/graph.js") || fileContent.includes("dsa-runner/ds/graph")) return "graph";
  if (fileContent.includes("runCompare")) return "compare";

  return detectTemplateType(fallbackCases);
}

/** Extracts parameter types and return type from the first top-level function in fileContent. */
export function extractFileSignature(fileContent: string): { paramTypes: string[]; returnType?: string } {
  const fnMatch = fileContent.match(/function\s+[a-zA-Z_$][a-zA-Z0-9_$]*\s*\(([\s\S]*?)\)\s*:\s*([^{]+)\{/);
  if (!fnMatch) return { paramTypes: [] };

  const rawParams = fnMatch[1].trim();
  const returnType = fnMatch[2].trim();
  if (!rawParams) return { paramTypes: [], returnType };

  const rawList: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of rawParams) {
    if (ch === "<" || ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ">" || ch === ")" || ch === "]" || ch === "}") depth--;
    if (ch === "," && depth === 0) {
      if (current.trim()) rawList.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) rawList.push(current.trim());

  const paramTypes = rawList.map((param) => {
    const colonIdx = param.indexOf(":");
    return colonIdx !== -1 ? param.slice(colonIdx + 1).trim() : "any";
  });

  return { paramTypes, returnType };
}

function getNextTreeIndex(fileContent: string): number {
  let maxIdx = 0;
  for (const m of fileContent.matchAll(/\bconst\s+tree(\d+)\s*=/g)) {
    const n = parseInt(m[1], 10);
    if (n > maxIdx) maxIdx = n;
  }
  return maxIdx + 1;
}

function insertTreeDeclarations(fileContent: string, declarations: string): string {
  if (!declarations.trim()) return fileContent;
  const casesMatch = fileContent.match(/^[ \t]*const\s+cases\b/m);
  if (casesMatch && casesMatch.index !== undefined) {
    const before = fileContent.slice(0, casesMatch.index).replace(/\n*$/, "\n");
    const after = fileContent.slice(casesMatch.index);
    return `${before}${declarations}\n\n${after}`;
  }
  const runMatch = fileContent.match(/^[ \t]*(?:runTests|runClassTests)\s*\(/m);
  if (runMatch && runMatch.index !== undefined) {
    const before = fileContent.slice(0, runMatch.index).replace(/\n*$/, "\n");
    const after = fileContent.slice(runMatch.index);
    return `${before}${declarations}\n\n${after}`;
  }
  return `${declarations}\n\n${fileContent}`;
}

/** Appends formatted test cases into runTests or runClassTests array in fileContent. */
export function appendTestCasesToFile(fileContent: string, formattedCasesStr: string): string {
  // Primary: inline array in runTests(fn, [...]) or runClassTests(fn, [...])
  let match = fileContent.match(/(runTests|runClassTests)\s*\(\s*([^,]+),\s*\[/);

  // Fallback for compare template: `const cases... = [` variable declaration
  if (!match || match.index === undefined) {
    match = fileContent.match(/const\s+cases[^=]*=\s*\[/);
  }

  if (!match || match.index === undefined) {
    const trimmed = fileContent.trimEnd();
    return `${trimmed}\n\nrunTests(solution, [\n${formattedCasesStr}\n]);\n`;
  }

  const arrayStartIdx = match.index + match[0].length - 1;

  let depth = 0;
  let arrayEndIdx = -1;
  let inString = false;
  let stringChar = "";
  let escaped = false;

  for (let i = arrayStartIdx; i < fileContent.length; i++) {
    const char = fileContent[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (inString) {
      if (char === stringChar) {
        inString = false;
      }
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      inString = true;
      stringChar = char;
      continue;
    }
    if (char === "[") {
      depth++;
    } else if (char === "]") {
      depth--;
      if (depth === 0) {
        arrayEndIdx = i;
        break;
      }
    }
  }

  if (arrayEndIdx === -1) {
    return `${fileContent.trimEnd()}\n\n// Appended Testcases:\n${formattedCasesStr}\n`;
  }

  const beforeEnd = fileContent.slice(0, arrayEndIdx);
  const afterEnd = fileContent.slice(arrayEndIdx);

  const trimmedBefore = beforeEnd.trimEnd();
  const needsComma = !trimmedBefore.endsWith(",") && !trimmedBefore.endsWith("[");
  const commaSeparator = needsComma ? "," : "";

  return `${trimmedBefore}${commaSeparator}\n${formattedCasesStr}\n${afterEnd.trimStart()}`;
}

async function main() {
  const targetDir = process.env.INIT_CWD || process.cwd();
  const argFile = process.argv[2];

  p.intro(cliBadge("populate"));

  // Read Clipboard
  const rawClipboard = readClipboard();

  if (!rawClipboard.trim()) {
    p.cancel("Clipboard is empty! Copy testcase text from LeetCode first.");
    process.exit(0);
  }

  const parsed = parseLeetCodeText(rawClipboard);
  if (parsed.length === 0) {
    p.log.warn("Clipboard preview:\n" + rawClipboard.trim().slice(0, 150));
    p.cancel("No valid LeetCode test cases found in clipboard.");
    process.exit(0);
  }

  p.log.info(`${chalk.cyan("Clipboard:")} ${chalk.bold(String(parsed.length))} case(s)`);

  // Target file resolution
  let outputPath = "";
  if (argFile) {
    outputPath = path.resolve(targetDir, argFile);
  } else {
    const detectedFiles = findWorkspaceTsFiles(targetDir);

    const promptCustomPath = async (): Promise<string> => {
      const customPath = await p.text({
        message: "Enter target file path",
        placeholder: "e.g. ./playground/practice/practice.ts",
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
      const recentFile = detectedFiles[0];

      const selectOptions = [
        // Top-3 most recently modified files with numbered labels
        ...detectedFiles.slice(0, 3).map((f, i) => ({
          label: formatQuickOption(i, f.relativePath, f.isInTargetDir),
          value: f.absolutePath,
        })),
        { label: chalk.dim("Enter custom file path..."), value: "custom" },
      ];

      const chosenFile = await p.select({
        message: "Target file",
        initialValue: recentFile.absolutePath,
        options: selectOptions,
      });

      if (p.isCancel(chosenFile)) {
        p.cancel("Cancelled.");
        process.exit(0);
      }

      outputPath = chosenFile === "custom" ? await promptCustomPath() : (chosenFile as string);
    }
  }

  if (!fs.existsSync(outputPath)) {
    p.cancel(`File does not exist: ${path.relative(process.cwd(), outputPath)}`);
    process.exit(1);
  }

  const existingContent = fs.readFileSync(outputPath, "utf-8");
  const templateType = detectFileTemplate(existingContent, parsed);
  const { paramTypes, returnType } = extractFileSignature(existingContent);

  let updatedContent = existingContent;
  let formattedCases: string;

  if (templateType === "multi-param-tree" && parsed[0].type === "standard") {
    const startTreeIndex = getNextTreeIndex(existingContent);
    const { declarations, cases } = formatMultiParamTreeCases(parsed as StandardTestCase[], {
      startTreeIndex,
      paramTypes,
      returnType,
    });
    updatedContent = insertTreeDeclarations(existingContent, declarations);
    formattedCases = cases;
  } else {
    formattedCases = formatParsedCasesForTs(parsed, templateType, { paramTypes, returnType });
  }

  updatedContent = appendTestCasesToFile(updatedContent, formattedCases);
  fs.writeFileSync(outputPath, updatedContent, "utf-8");

  // Open file in VS Code
  try {
    execSync(`code "${outputPath}"`);
  } catch {
    // Ignore if 'code' CLI is not installed
  }

  const relativePath = path.relative(process.cwd(), outputPath);
  p.outro(cliOutro(`Appended ${parsed.length} case(s) →`, relativePath));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
