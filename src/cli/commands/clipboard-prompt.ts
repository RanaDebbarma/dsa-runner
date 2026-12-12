import * as p from "@clack/prompts";
import chalk from "chalk";
import {
  readClipboard,
  parseLeetCodeText,
  buildTemplateInputs,
  detectTemplateType,
  type ParsedResult,
  type SignatureInfo,
} from "#cli/parser/index.js";

export interface ClipboardPromptResult {
  clipboardCasesStr?: string;
  sig?: SignatureInfo;
  inferredTemplateType?: string;
  parsedClipboard: ParsedResult[];
}

/** Parse positional file argument and clipboard flags from CLI argv. */
export function parseCliArgs(argv: string[] = process.argv.slice(2)): {
  argFile?: string;
  skipClipboard: boolean;
} {
  const skipClipboard = argv.includes("--no-clipboard") || argv.includes("--default");
  const argFile = argv.find((arg) => !arg.startsWith("-"));
  return { argFile, skipClipboard };
}

/**
 * Reads and parses clipboard testcases, prompting the user to confirm before
 * applying them so unrelated clipboard text can be skipped in favor of defaults.
 */
export async function promptClipboardTemplate(
  skipClipboard: boolean = false
): Promise<ClipboardPromptResult> {
  if (skipClipboard) return { parsedClipboard: [] };

  const rawClipboard = readClipboard();
  if (!rawClipboard.trim()) return { parsedClipboard: [] };

  const parsedClipboard = parseLeetCodeText(rawClipboard);
  if (parsedClipboard.length === 0) return { parsedClipboard: [] };

  const inferredTemplateType = detectTemplateType(parsedClipboard);
  const built = buildTemplateInputs(parsedClipboard, inferredTemplateType);

  const count = chalk.bold(String(parsedClipboard.length));
  const summary =
    inferredTemplateType === "class-design"
      ? `${chalk.cyan("Clipboard:")} ${count} class case(s) ${chalk.dim("·")} ${chalk.yellow(built.sig.className || "Class")}`
      : `${chalk.cyan("Clipboard:")} ${count} case(s) ${chalk.dim("·")} ${chalk.yellow(`(${built.sig.paramsCode}) => ${built.sig.returnType}`)}`;

  p.log.info(summary);

  const useClipboard = await p.confirm({
    message: `Use clipboard? ${chalk.dim("(No = defaults)")}`,
    initialValue: true,
  });
  if (p.isCancel(useClipboard)) {
    p.cancel("Cancelled.");
    process.exit(0);
  }

  if (!useClipboard) {
    return { parsedClipboard: [] };
  }

  return {
    clipboardCasesStr: built.casesStr,
    sig: built.sig,
    inferredTemplateType,
    parsedClipboard,
  };
}
