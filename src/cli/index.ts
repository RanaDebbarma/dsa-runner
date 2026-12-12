#!/usr/bin/env node
import chalk from "chalk";

const [command, ...rest] = process.argv.slice(2);

// Strip the subcommand so command modules see the expected argv[2] (e.g. file path).
process.argv = [process.argv[0], process.argv[1], ...rest];

switch (command) {
  case "new":
    await import("./commands/new.js");
    break;
  case "populate":
    await import("./commands/populate.js");
    break;
  case "template":
    await import("./commands/template.js");
    break;
  default: {
    const isUnknown = Boolean(command && command !== "--help" && command !== "-h");
    if (isUnknown) {
      console.error(`${chalk.red("✖ Unknown command:")} ${chalk.bold(command)}\n`);
    }

    const lines = [
      `${chalk.bgCyan.black.bold(" dsa ")}  ${chalk.dim("Zero-boilerplate DSA test runner & scaffolding CLI")}`,
      "",
      `${chalk.bold("Usage:")}  dsa ${chalk.cyan("<command>")} ${chalk.dim("[file] [options]")}`,
      "",
      chalk.bold("Commands:"),
      `  ${chalk.cyan("new")} ${chalk.dim("[file]")}       Scaffold a new problem file ${chalk.dim("(auto-fills clipboard cases)")}`,
      `  ${chalk.cyan("template")} ${chalk.dim("[file]")}  Apply or replace a boilerplate template in an existing file`,
      `  ${chalk.cyan("populate")} ${chalk.dim("[file]")}  Append parsed clipboard test cases into an existing file`,
      "",
      chalk.bold("Options:"),
      `  ${chalk.yellow("--no-clipboard")}, ${chalk.yellow("--default")}  Skip clipboard parsing in ${chalk.cyan("new")} / ${chalk.cyan("template")}`,
      `  ${chalk.yellow("-h, --help")}                 Show this help message`,
      "",
      chalk.bold("Examples:"),
      `  ${chalk.dim("$")} dsa new`,
      `  ${chalk.dim("$")} dsa new 5.valid-sudoku.ts --no-clipboard`,
      `  ${chalk.dim("$")} dsa populate`,
      `  ${chalk.dim("$")} dsa template practice.ts`,
    ];

    console.log(lines.join("\n"));
    process.exit(isUnknown ? 1 : 0);
  }
}
