import chalk from "chalk";
import { GraphNode } from "#ds/graph.js";
import {
  type NormalizedGraph,
  type NormalizedStringGraph,
  type NormalizedStringGraphNode,
  getStringGraphComponents,
  graphToNormalized,
  edgeListToNormalizedGraph,
  edgeListStringToNormalizedGraph,
} from "./normalize.js";
import { render2DGraphLayout } from "./layout-2d.js";

function formatStringGraph(graph: NormalizedStringGraph, name: string): string {
  const badges: string[] = [`${graph.nodes.size} nodes`];
  if (graph.components.length > 1) badges.push(`${graph.components.length} components`);
  const header = chalk.gray(`${name} (${badges.join(", ")}):`);

  const connector = graph.isDirected ? chalk.gray(" ──► ") : chalk.gray(" ── ");
  const showCompHeader = graph.components.length > 1;
  const lines: string[] = [];

  for (let cIdx = 0; cIdx < graph.components.length; cIdx++) {
    if (showCompHeader) lines.push(chalk.gray(`Component #${cIdx + 1}:`));
    for (const val of graph.components[cIdx]) {
      const node = graph.nodes.get(val);
      if (!node) continue;
      const indent = showCompHeader ? "  " : "";
      const nbrStrs = node.neighbors.map(n => chalk.yellow(n)).join(", ");
      lines.push(`${indent}${chalk.cyan(node.val)}${connector}${chalk.gray("[")}${nbrStrs}${chalk.gray("]")}`);
    }
  }

  return `${header}\n${lines.map(l => "  " + l).join("\n")}`;
}

export function normalizedGraphToString(graph: NormalizedGraph, name = "graph"): string {
  const spatial2D = render2DGraphLayout(graph);
  if (spatial2D) {
    return `${chalk.gray(`${name}:`)}\n${spatial2D.split("\n").map(l => "  " + l).join("\n")}`;
  }

  const badges: string[] = [`${graph.nodes.size} nodes`];
  if (graph.isWeighted) badges.push("weighted");
  if (graph.components.length > 1) badges.push(`${graph.components.length} components`);
  const header = chalk.gray(`${name} (${badges.join(", ")}):`);

  const lines: string[] = [];
  const showCompHeader = graph.components.length > 1;
  const connector = graph.isDirected ? chalk.gray(" ──► ") : chalk.gray(" ── ");

  for (let cIdx = 0; cIdx < graph.components.length; cIdx++) {
    if (showCompHeader) lines.push(chalk.gray(`Component #${cIdx + 1}:`));
    for (const val of graph.components[cIdx]) {
      const node = graph.nodes.get(val);
      if (!node) continue;
      const nbrStrs = node.neighbors.map(edge => {
        const wStr = edge.weight !== undefined ? chalk.gray(`(w=${edge.weight}) `) : "";
        return `${wStr}${chalk.yellow(edge.target)}`;
      }).join(", ");
      const indent = showCompHeader ? "  " : "";
      lines.push(`${indent}${chalk.cyan(node.val)}${connector}${chalk.gray("[")}${nbrStrs}${chalk.gray("]")}`);
    }
  }

  return `${header}\n${lines.map(l => "  " + l).join("\n")}`;
}

export function graphToString(node: GraphNode | null, name = "graph", isDirectedOverride?: boolean): string {
  if (!node) return chalk.gray("empty graph");
  const normalized = graphToNormalized(node, isDirectedOverride);
  if (!normalized) return chalk.gray("empty graph");
  return normalizedGraphToString(normalized, name);
}

export function edgeListGraphToString(
  edges: number[][],
  name = "edges",
  numNodes?: number,
  isDirectedOverride?: boolean,
  reverseEdges?: boolean,
): string {
  const normalized = edgeListToNormalizedGraph(edges, numNodes, isDirectedOverride, reverseEdges);
  if (!normalized) return JSON.stringify(edges);
  return normalizedGraphToString(normalized, name);
}

export function edgeListStringGraphToString(edges: string[][], name = "edges", isDirectedOverride?: boolean): string {
  const graph = edgeListStringToNormalizedGraph(edges, isDirectedOverride);
  if (!graph) return JSON.stringify(edges);
  return formatStringGraph(graph, name);
}

export function adjMapToString(
  map: Record<string, (string | number)[]>,
  name = "graph",
  isDirectedOverride?: boolean,
): string {
  const nodesMap = new Map<string, NormalizedStringGraphNode>();
  const ensureNode = (val: string) => {
    if (!nodesMap.has(val)) nodesMap.set(val, { val, neighbors: [] });
    return nodesMap.get(val)!;
  };

  for (const [key, neighbors] of Object.entries(map)) {
    ensureNode(key);
    for (const nbr of neighbors) {
      const nbrStr = String(nbr);
      ensureNode(nbrStr);
      const uNode = nodesMap.get(key)!;
      if (!uNode.neighbors.includes(nbrStr)) uNode.neighbors.push(nbrStr);
    }
  }

  if (nodesMap.size === 0) return chalk.gray(`${name}: (empty)`);

  let isDirected: boolean;
  let rawEdgeCount = 0;
  if (typeof isDirectedOverride === "boolean") {
    isDirected = isDirectedOverride;
  } else {
    isDirected = false;
    for (const [uVal, uNode] of nodesMap) {
      for (const vVal of uNode.neighbors) {
        rawEdgeCount++;
        if (!nodesMap.get(vVal)?.neighbors.includes(uVal)) isDirected = true;
      }
    }
  }

  if (!isDirected) {
    for (const [uVal, uNode] of Array.from(nodesMap.entries())) {
      for (const vVal of uNode.neighbors) {
        const vNode = nodesMap.get(vVal);
        if (vNode && !vNode.neighbors.includes(uVal)) vNode.neighbors.push(uVal);
      }
    }
  }

  return formatStringGraph(
    {
      nodes: nodesMap,
      isDirected,
      edgeCount: isDirected ? rawEdgeCount : Math.floor(rawEdgeCount / 2),
      components: getStringGraphComponents(nodesMap),
    },
    name,
  );
}
