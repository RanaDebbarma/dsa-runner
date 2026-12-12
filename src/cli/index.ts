#!/usr/bin/env node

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
  default:
    console.log(
      [
        "Usage: dsa-runner <command> [args]",
        "",
        "Commands:",
        "  new [file]       Scaffold a new problem file",
        "  populate [file]  Append parsed clipboard test cases into a file",
        "  template [file]  Apply a boilerplate template to an existing file",
      ].join("\n"),
    );
    process.exit(command && command !== "--help" && command !== "-h" ? 1 : 0);
}
