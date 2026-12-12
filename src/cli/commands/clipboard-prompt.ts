import * as p from "@clack/prompts";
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

  const summary =
    inferredTemplateType === "class-design"
      ? `Detected ${parsedClipboard.length} class testcase(s) in clipboard for ${built.sig.className || "Class"}`
      : `Detected ${parsedClipboard.length} testcase(s) in clipboard (${built.sig.paramsCode}): ${built.sig.returnType}`;

  p.log.info(summary);

  const useClipboard = await p.confirm({
    message: "Use parsed clipboard testcases & signature? (No = use standard defaults)",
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
