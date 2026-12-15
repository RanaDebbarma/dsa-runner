import { GraphNode } from "#ds/graph.js";

export interface NormalizedGraphEdge {
  target: number;
  weight?: number;
}

export interface NormalizedGraphNode {
  val: number;
  neighbors: NormalizedGraphEdge[];
}

export interface NormalizedGraph {
  nodes: Map<number, NormalizedGraphNode>;
  isDirected: boolean;
  isWeighted: boolean;
  edgeCount: number;
  components: number[][];
}

export interface NormalizedStringGraphNode {
  val: string;
  neighbors: string[];
}

export interface NormalizedStringGraph {
  nodes: Map<string, NormalizedStringGraphNode>;
  isDirected: boolean;
  edgeCount: number;
  components: string[][];
}

export function getGraphComponents(nodesMap: Map<number, NormalizedGraphNode>): number[][] {
  const visited = new Set<number>();
  const components: number[][] = [];
  const sortedVals = Array.from(nodesMap.keys()).sort((a, b) => a - b);

  const undirectedAdj = new Map<number, Set<number>>();
  for (const [val, node] of nodesMap) {
    if (!undirectedAdj.has(val)) undirectedAdj.set(val, new Set());
    for (const edge of node.neighbors) {
      undirectedAdj.get(val)!.add(edge.target);
      if (!undirectedAdj.has(edge.target)) undirectedAdj.set(edge.target, new Set());
      undirectedAdj.get(edge.target)!.add(val);
    }
  }

  for (const val of sortedVals) {
    if (visited.has(val)) continue;
    const comp: number[] = [];
    const queue = [val];
    visited.add(val);

    while (queue.length > 0) {
      const curr = queue.shift()!;
      comp.push(curr);
      for (const target of undirectedAdj.get(curr) ?? []) {
        if (!visited.has(target)) {
          visited.add(target);
          queue.push(target);
        }
      }
    }
    comp.sort((a, b) => a - b);
    components.push(comp);
  }

  return components;
}

export function getStringGraphComponents(nodesMap: Map<string, NormalizedStringGraphNode>): string[][] {
  const visited = new Set<string>();
  const components: string[][] = [];
  const sortedKeys = Array.from(nodesMap.keys()).sort();

  const undirectedAdj = new Map<string, Set<string>>();
  for (const [val, node] of nodesMap) {
    if (!undirectedAdj.has(val)) undirectedAdj.set(val, new Set());
    for (const nbr of node.neighbors) {
      undirectedAdj.get(val)!.add(nbr);
      if (!undirectedAdj.has(nbr)) undirectedAdj.set(nbr, new Set());
      undirectedAdj.get(nbr)!.add(val);
    }
  }

  for (const start of sortedKeys) {
    if (visited.has(start)) continue;
    const comp: string[] = [];
    const queue = [start];
    visited.add(start);
    while (queue.length) {
      const curr = queue.shift()!;
      comp.push(curr);
      for (const nbr of undirectedAdj.get(curr) ?? []) {
        if (!visited.has(nbr)) {
          visited.add(nbr);
          queue.push(nbr);
        }
      }
    }
    comp.sort();
    components.push(comp);
  }

  return components;
}

export function graphToNormalized(node: GraphNode | null, isDirectedOverride?: boolean): NormalizedGraph | null {
  if (!node) return null;

  const visited = new Set<GraphNode>();
  const nodesMap = new Map<number, NormalizedGraphNode>();
  const seedNodes: GraphNode[] = node._allNodes ? Array.from(node._allNodes.values()) : [node];

  const queue: GraphNode[] = [];
  for (const seed of seedNodes) {
    if (!visited.has(seed)) {
      visited.add(seed);
      queue.push(seed);
    }
  }

  let rawEdgeCount = 0;
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const neighbors: NormalizedGraphEdge[] = [];

    for (const nbr of curr.neighbors) {
      neighbors.push({ target: nbr.val });
      rawEdgeCount++;
      if (!visited.has(nbr)) {
        visited.add(nbr);
        queue.push(nbr);
      }
    }

    nodesMap.set(curr.val, { val: curr.val, neighbors });
  }

  let isDirected = false;
  if (typeof isDirectedOverride === "boolean") {
    isDirected = isDirectedOverride;
  } else {
    for (const [uVal, uNode] of nodesMap) {
      for (const edge of uNode.neighbors) {
        const vNode = nodesMap.get(edge.target);
        if (!vNode?.neighbors.some(e => e.target === uVal)) {
          isDirected = true;
          break;
        }
      }
      if (isDirected) break;
    }
  }

  return {
    nodes: nodesMap,
    isDirected,
    isWeighted: false,
    edgeCount: isDirected ? rawEdgeCount : Math.floor(rawEdgeCount / 2),
    components: getGraphComponents(nodesMap),
  };
}

export function edgeListToNormalizedGraph(
  edges: number[][],
  numNodes?: number,
  isDirectedOverride?: boolean,
  reverseEdges?: boolean,
): NormalizedGraph | null {
  if (!Array.isArray(edges)) return null;

  const nodesMap = new Map<number, NormalizedGraphNode>();
  let isWeighted = false;
  let rawEdgeCount = 0;

  const ensureNode = (val: number) => {
    if (!nodesMap.has(val)) nodesMap.set(val, { val, neighbors: [] });
    return nodesMap.get(val)!;
  };

  const isDirected = typeof isDirectedOverride === "boolean" ? isDirectedOverride : false;

  for (const row of edges) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const rawU = Number(row[0]);
    const rawV = Number(row[1]);
    if (isNaN(rawU) || isNaN(rawV)) return null;
    const u = reverseEdges ? rawV : rawU;
    const v = reverseEdges ? rawU : rawV;

    const w = row.length >= 3 && typeof row[2] === "number" ? row[2] : undefined;
    if (w !== undefined) isWeighted = true;

    ensureNode(u);
    ensureNode(v);

    const uNode = nodesMap.get(u)!;
    if (!uNode.neighbors.some(e => e.target === v)) {
      uNode.neighbors.push({ target: v, weight: w });
    }

    if (!isDirected) {
      const vNode = nodesMap.get(v)!;
      if (!vNode.neighbors.some(e => e.target === u)) {
        vNode.neighbors.push({ target: u, weight: w });
      }
    }
    rawEdgeCount++;
  }

  if (numNodes !== undefined && typeof numNodes === "number") {
    for (let i = 0; i < numNodes; i++) ensureNode(i);
  }

  if (nodesMap.size === 0) return null;

  return {
    nodes: nodesMap,
    isDirected,
    isWeighted,
    edgeCount: rawEdgeCount,
    components: getGraphComponents(nodesMap),
  };
}

export function edgeListStringToNormalizedGraph(edges: string[][], isDirectedOverride?: boolean): NormalizedStringGraph | null {
  if (!Array.isArray(edges) || edges.length === 0) return null;

  const nodesMap = new Map<string, NormalizedStringGraphNode>();
  let rawEdgeCount = 0;

  const ensureNode = (val: string) => {
    if (!nodesMap.has(val)) nodesMap.set(val, { val, neighbors: [] });
    return nodesMap.get(val)!;
  };

  const isDirected = typeof isDirectedOverride === "boolean" ? isDirectedOverride : false;

  for (const row of edges) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const u = String(row[0]);
    const v = String(row[1]);
    ensureNode(u);
    ensureNode(v);

    const uNode = nodesMap.get(u)!;
    if (!uNode.neighbors.includes(v)) uNode.neighbors.push(v);

    if (!isDirected) {
      const vNode = nodesMap.get(v)!;
      if (!vNode.neighbors.includes(u)) vNode.neighbors.push(u);
    }
    rawEdgeCount++;
  }

  if (nodesMap.size === 0) return null;

  return {
    nodes: nodesMap,
    isDirected,
    edgeCount: rawEdgeCount,
    components: getStringGraphComponents(nodesMap),
  };
}

export function isStringEdgeList(value: unknown): value is string[][] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      row =>
        Array.isArray(row) &&
        (row.length === 2 || row.length === 3) &&
        typeof row[0] === "string" &&
        typeof row[1] === "string",
    )
  );
}

export function isAdjacencyMap(value: unknown): value is Record<string, (string | number)[]> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  if (Object.getPrototypeOf(value) !== Object.prototype) return false;
  const vals = Object.values(value as object);
  if (vals.length === 0) return false;
  return vals.every(v => Array.isArray(v));
}

export function isEdgeListParam(pName: string, matrix: any[][]): boolean {
  if (!Array.isArray(matrix) || matrix.length === 0) return false;

  const edgeParamRegex = /edge|prereq|flight|time|connection|adj/i;
  const nonEdgeParamRegex = /grid|board|matrix|table|interval|point|range|pair|coord|land|island|image|maze|ocean|height/i;

  if (nonEdgeParamRegex.test(pName)) return false;
  if (edgeParamRegex.test(pName)) return true;

  return matrix.every(
    row =>
      Array.isArray(row) &&
      (row.length === 2 || row.length === 3) &&
      ((typeof row[0] === "number" && typeof row[1] === "number") ||
       (typeof row[0] === "string" && typeof row[1] === "string")),
  );
}
