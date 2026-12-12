import { ClassTestCase, ParsedResult, StandardTestCase } from "./text-parser.js";
import { inferFunctionSignature, isTreeNodeParamName, SignatureInfo } from "./signature-infer.js";

export interface FormatCasesOptions {
  /** Starting index for `treeN` variables in multi-param-tree (default: 1). */
  startTreeIndex?: number;
  /** Optional parameter types from existing file signature (e.g. ["TreeNode | null", ...]). */
  paramTypes?: string[];
  /** Optional return type from existing file signature (e.g. "TreeNode | null"). */
  returnType?: string;
}

export interface FormattedMultiParamTreeCases {
  declarations: string;
  cases: string;
}

function formatSingleCaseEntry(inputStr: string, outputStr: string): string {
  const singleLine = `  { input: ${inputStr}, output: ${outputStr} },`;
  if (!inputStr.includes("\n") && !outputStr.includes("\n") && singleLine.length <= 100) {
    return singleLine;
  }

  const indent = (str: string, spaces: number) => {
    const pad = " ".repeat(spaces);
    return str
      .split("\n")
      .map((line, i) => (i === 0 ? line : `${pad}${line}`))
      .join("\n");
  };

  return `  {
    input: ${indent(inputStr, 4)},
    output: ${indent(outputStr, 4)},
  },`;
}

/**
 * Pretty-stringifies JS values with spaces after commas and clean formatting
 */
export function stringifyTsValue(val: any, inline = true): string {
  if (val === undefined) return "undefined";
  if (val === null || typeof val !== "object") return JSON.stringify(val);

  if (Array.isArray(val)) {
    if (val.length === 0) return "[]";

    const isFlatPrimitives = val.every((item) => typeof item !== "object" || item === null);
    if (isFlatPrimitives) {
      const itemsStr = val.map((v) => JSON.stringify(v)).join(", ");
      if (itemsStr.length < 60 || inline) {
        return `[${itemsStr}]`;
      }
    }

    const itemsStr = val.map((v) => stringifyTsValue(v, true)).join(", ");
    if (itemsStr.length < 80) {
      return `[${itemsStr}]`;
    }

    const lines = val.map((v) => `  ${stringifyTsValue(v, false)}`);
    return `[\n${lines.join(",\n")}\n]`;
  }

  return JSON.stringify(val);
}

/**
 * Formats multi-param binary tree testcases, generating `const treeN = createBinaryTree(...)!;`
 * declarations when node-reference parameters (`p`, `q`, `target`, etc.) or TreeNode return
 * values need `treeN.find(val)` into the same tree instance.
 */
export function formatMultiParamTreeCases(
  stdCases: StandardTestCase[],
  options?: FormatCasesOptions,
): FormattedMultiParamTreeCases {
  const startTreeIndex = options?.startTreeIndex ?? 1;
  const paramTypes = options?.paramTypes;
  const returnType = options?.returnType;

  const declLines: string[] = [];
  const caseLines: string[] = [];
  let treeCounter = startTreeIndex;

  for (const c of stdCases) {
    const treeVar = `tree${treeCounter}`;
    const hasTreeRoot = Array.isArray(c.input[0]);

    const isNodeRefParam = (idx: number, val: any): boolean => {
      if (idx === 0 || typeof val !== "number") return false;
      if (paramTypes && idx < paramTypes.length) {
        return paramTypes[idx].includes("TreeNode");
      }
      const pName = c.params[idx]?.name ?? "";
      return isTreeNodeParamName(pName) || /^arg\d+$/i.test(pName);
    };

    const usesNodeRefInInputs = hasTreeRoot && c.input.some((val, idx) => isNodeRefParam(idx, val));
    const outputIsNodeRef =
      hasTreeRoot &&
      typeof c.output === "number" &&
      (returnType ? returnType.includes("TreeNode") : usesNodeRefInInputs);

    const needsTreeVar = hasTreeRoot && (usesNodeRefInInputs || outputIsNodeRef);

    const inputParts = c.input.map((val, idx) => {
      if (idx === 0 && hasTreeRoot) {
        return needsTreeVar ? treeVar : `createBinaryTree(${stringifyTsValue(val)})`;
      }
      if (Array.isArray(val) && (!paramTypes || paramTypes[idx]?.includes("TreeNode") || idx > 0)) {
        // Secondary array param in multi-param-tree (e.g. subRoot, root2)
        if (!paramTypes || paramTypes[idx]?.includes("TreeNode")) {
          return `createBinaryTree(${stringifyTsValue(val)})`;
        }
      }
      if (needsTreeVar && isNodeRefParam(idx, val)) {
        return `${treeVar}.find(${val})`;
      }
      return stringifyTsValue(val);
    });

    let outputStr = stringifyTsValue(c.output);
    if (outputIsNodeRef) {
      outputStr = `${treeVar}.find(${c.output})`;
    } else if (
      Array.isArray(c.output) &&
      c.output.length > 0 &&
      !Array.isArray(c.output[0]) &&
      (!returnType || returnType.includes("TreeNode"))
    ) {
      outputStr = `createBinaryTree(${stringifyTsValue(c.output)})`;
    }

    if (needsTreeVar) {
      declLines.push(`const ${treeVar} = createBinaryTree(${stringifyTsValue(c.input[0])})!;`);
      treeCounter++;
    }

    caseLines.push(formatSingleCaseEntry(`[${inputParts.join(", ")}]`, outputStr));
  }

  return {
    declarations: declLines.join("\n"),
    cases: caseLines.join("\n"),
  };
}

/**
 * Formats parsed testcase objects into clean, pretty TypeScript code string.
 * Automatically wraps Tree, Linked List, and Graph inputs/outputs with proper builder functions.
 */
export function formatParsedCasesForTs(
  cases: ParsedResult[],
  template?: string,
  options?: FormatCasesOptions,
): string {
  if (cases.length === 0) return "";

  if (cases[0].type === "class" || template === "class-design") {
    const classCases: ClassTestCase[] = cases.map((c) => {
      if (c.type === "class") return c as ClassTestCase;
      const st = c as StandardTestCase;
      return {
        type: "class",
        operations: st.input[0] || [],
        args: st.input[1] || [],
        expected: Array.isArray(st.output) ? st.output : [],
      };
    });

    return classCases
      .map((c) => {
        return `  {
    operations: ${stringifyTsValue(c.operations)},
    args: ${stringifyTsValue(c.args)},
    expected: ${stringifyTsValue(c.expected)},
  },`;
      })
      .join("\n");
  }

  const stdCases = cases as StandardTestCase[];

  if (template === "multi-param-tree") {
    return formatMultiParamTreeCases(stdCases, options).cases;
  }

  const paramTypes = options?.paramTypes;
  const returnType = options?.returnType;

  const formatted = stdCases.map((c) => {
    const inputParts = c.input.map((val, idx) => {
      const pType = paramTypes?.[idx];
      if (Array.isArray(val)) {
        if (template === "binary-tree" && (idx === 0 || pType?.includes("TreeNode"))) {
          return `createBinaryTree(${stringifyTsValue(val)})`;
        }
        if (template === "linked-list" && (idx === 0 || pType?.includes("ListNode"))) {
          return `createLinkedList(${stringifyTsValue(val)})`;
        }
        if (template === "cyclic-linked-list" && idx === 0) {
          const pos = c.input[1] !== undefined ? c.input[1] : 0;
          return `createCyclicLinkedList(${stringifyTsValue(val)}, ${pos})`;
        }
        if (template === "graph" && (idx === 0 || pType?.includes("GraphNode"))) {
          return `createGraph(${stringifyTsValue(val)})`;
        }
      }
      return stringifyTsValue(val);
    });

    const inputStr = `[${inputParts.join(", ")}]`;

    let outputStr = stringifyTsValue(c.output);
    if (
      template === "binary-tree" &&
      Array.isArray(c.output) &&
      c.output.length > 0 &&
      !Array.isArray(c.output[0]) &&
      (!returnType || returnType.includes("TreeNode"))
    ) {
      outputStr = `createBinaryTree(${stringifyTsValue(c.output)})`;
    } else if (
      template === "linked-list" &&
      Array.isArray(c.output) &&
      c.output.length > 0 &&
      !Array.isArray(c.output[0]) &&
      (!returnType || returnType.includes("ListNode"))
    ) {
      outputStr = `createLinkedList(${stringifyTsValue(c.output)})`;
    } else if (template === "graph" && Array.isArray(c.output) && (!returnType || returnType.includes("GraphNode"))) {
      outputStr = `createGraph(${stringifyTsValue(c.output)})`;
    }

    return formatSingleCaseEntry(inputStr, outputStr);
  });

  return formatted.join("\n");
}

/**
 * Builds both the formatted test-case string and the inferred SignatureInfo
 * (including `sig.declarations` for multi-param-tree) for `new` and `template`.
 */
export function buildTemplateInputs(
  parsed: ParsedResult[],
  templateType: string,
): { casesStr: string; sig: SignatureInfo } {
  const sig = inferFunctionSignature(parsed, templateType);
  if (templateType === "multi-param-tree" && parsed.length > 0 && parsed[0].type === "standard") {
    const { declarations, cases } = formatMultiParamTreeCases(parsed as StandardTestCase[]);
    sig.declarations = declarations;
    return { casesStr: cases, sig };
  }
  return {
    casesStr: formatParsedCasesForTs(parsed, templateType),
    sig,
  };
}
