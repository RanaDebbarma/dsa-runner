import chalk from "chalk";
import { formatWithOptions, inspect, type InspectOptions } from "node:util";

export type CapturedExecution<T> = {
  logs: string[];
  value?: T;
  error?: unknown;
};

export function captureConsoleOutput<T>(callback: () => T): CapturedExecution<T> {
  const logs: string[] = [];
  const original = {
    log: console.log,
    info: console.info,
    warn: console.warn,
    error: console.error,
    dir: console.dir,
  };

  const capture = (...args: unknown[]) => {
    logs.push(formatWithOptions({ colors: chalk.level > 0 }, ...args));
  };

  console.log = capture;
  console.info = capture;
  console.warn = capture;
  console.error = capture;
  console.dir = (item?: unknown, options?: InspectOptions) => {
    logs.push(inspect(item, { colors: chalk.level > 0, ...options }));
  };

  try {
    return { logs, value: callback() };
  } catch (error) {
    return { logs, error };
  } finally {
    console.log = original.log;
    console.info = original.info;
    console.warn = original.warn;
    console.error = original.error;
    console.dir = original.dir;
  }
}

export function printConsoleOutput(logs: string[]) {
  if (logs.length === 0) return;

  const midRail = chalk.hex("#5d5d5d")("│");
  const endRail = chalk.hex("#5d5d5d")("└");
  const flatLines: string[] = [];

  for (const entry of logs) {
    for (const line of entry.split("\n")) {
      flatLines.push(line);
    }
  }

  console.log(chalk.gray("Console"));
  for (let i = 0; i < flatLines.length; i++) {
    const rail = i === flatLines.length - 1 ? endRail : midRail;
    console.log(`  ${rail} ${flatLines[i]}`);
  }
  console.log();
}
