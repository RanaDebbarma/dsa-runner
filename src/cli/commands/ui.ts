import * as p from "@clack/prompts";
import chalk from "chalk";
import { TEMPLATES } from "#cli/templates/boilerplates.js";

/** Compact colored CLI intro badge. */
export function cliBadge(command: string): string {
  return chalk.bgCyan.black.bold(` dsa ${command} `);
}

/** Compact colored CLI outro line. */
export function cliOutro(action: string, targetPath: string): string {
  return `${chalk.green("✔")} ${action} ${chalk.cyan(targetPath)}`;
}

/** Formats a numbered quick-pick option for directories or recent files. */
export function formatQuickOption(index: number, label: string, isCwd: boolean = false): string {
  return `${chalk.cyan(`[${index + 1}]`)} ${label}${isCwd ? chalk.dim(" (cwd)") : ""}`;
}

/** Shared template picker with dimmed hints. */
export async function selectTemplate(initialValue?: string): Promise<string> {
  const choice = await p.select({
    message: "Template",
    initialValue: initialValue || "standard",
    options: TEMPLATES.map((t) => ({
      label: t.label,
      value: t.value,
      hint: "hint" in t ? t.hint : undefined,
    })),
  });
  if (p.isCancel(choice)) {
    p.cancel("Cancelled.");
    process.exit(0);
  }
  return choice as string;
}

/** Shared prompts for function/class name and optional LeetCode number. */
export async function promptFnAndLc(opts: {
  isClassTemplate: boolean;
  defaultName: string;
  existingLcNumber?: string;
}): Promise<{ fnName: string; lcNumber: string }> {
  const nameLabel = opts.isClassTemplate ? "Class" : "Function";
  const fnNameInput = await p.text({
    message: `${nameLabel} ${chalk.dim("(optional)")}`,
    placeholder: opts.defaultName,
    initialValue: "",
  });
  if (p.isCancel(fnNameInput)) {
    p.cancel("Cancelled.");
    process.exit(0);
  }
  const fnName = (fnNameInput as string).trim() || opts.defaultName;

  const lcNumberInput = await p.text({
    message: `LC # ${chalk.dim("(optional)")}`,
    placeholder: opts.existingLcNumber ? `current: ${opts.existingLcNumber}` : "e.g. 297",
    initialValue: opts.existingLcNumber ?? "",
  });
  if (p.isCancel(lcNumberInput)) {
    p.cancel("Cancelled.");
    process.exit(0);
  }
  const lcNumber = (lcNumberInput as string).trim();

  return { fnName, lcNumber };
}
