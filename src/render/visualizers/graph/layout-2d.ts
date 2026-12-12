import chalk from "chalk";
import type { NormalizedGraph } from "./normalize.js";

function hasEdge(graph: NormalizedGraph, from: number, to: number): boolean {
  return graph.nodes.get(from)?.neighbors.some(e => e.target === to) ?? false;
}

function tryRenderLinearPath(graph: NormalizedGraph): string | null {
  const n = graph.nodes.size;
  if (n < 3 || n > 8) return null;

  const undirectedNeighbors = new Map<number, Set<number>>();
  for (const [val, node] of graph.nodes) {
    if (!undirectedNeighbors.has(val)) undirectedNeighbors.set(val, new Set());
    for (const edge of node.neighbors) {
      undirectedNeighbors.get(val)!.add(edge.target);
      if (!undirectedNeighbors.has(edge.target)) undirectedNeighbors.set(edge.target, new Set());
      undirectedNeighbors.get(edge.target)!.add(val);
    }
  }

  let totalDegree = 0;
  const endpoints: number[] = [];
  for (const [val, nbrs] of undirectedNeighbors) {
    const deg = nbrs.size;
    totalDegree += deg;
    if (deg === 1) endpoints.push(val);
    else if (deg !== 2) return null;
  }

  if (totalDegree !== 2 * (n - 1) || endpoints.length !== 2) return null;

  const path: number[] = [endpoints[0]];
  const visited = new Set<number>([endpoints[0]]);
  while (path.length < n) {
    const curr = path[path.length - 1];
    const nextNbrs = Array.from(undirectedNeighbors.get(curr) || []).filter(v => !visited.has(v));
    if (nextNbrs.length !== 1) return null;
    visited.add(nextNbrs[0]);
    path.push(nextNbrs[0]);
  }

  let finalPath = path;
  if (graph.isDirected) {
    let fwdCount = 0;
    let revCount = 0;
    for (let i = 0; i < path.length - 1; i++) {
      if (hasEdge(graph, path[i], path[i + 1])) fwdCount++;
      if (hasEdge(graph, path[i + 1], path[i])) revCount++;
    }
    if (revCount > fwdCount) finalPath = [...path].reverse();
  }

  const valStr = (v: number) => chalk.cyan(`(${v})`);
  const getHConn = (u: number, v: number) => {
    const fwd = hasEdge(graph, u, v);
    const rev = hasEdge(graph, v, u);
    if (graph.isDirected) {
      if (fwd && rev) return " ◄────► ";
      if (fwd) return " ─────► ";
      if (rev) return " ◄───── ";
      return " ────── ";
    }
    return " ────── ";
  };

  let res = valStr(finalPath[0]);
  for (let i = 0; i < finalPath.length - 1; i++) {
    res += chalk.gray(getHConn(finalPath[i], finalPath[i + 1])) + valStr(finalPath[i + 1]);
  }
  return res;
}

function tryRenderStar5(graph: NormalizedGraph, nodeVals: number[]): string | null {
  const valStr = (v: number) => chalk.cyan(`(${v})`);
  const center = nodeVals.find(v => {
    const others = nodeVals.filter(o => o !== v);
    return others.every(o => hasEdge(graph, v, o) || hasEdge(graph, o, v));
  });
  if (center === undefined) return null;

  const leaves = nodeVals.filter(v => v !== center);
  for (let i = 0; i < leaves.length; i++) {
    for (let j = i + 1; j < leaves.length; j++) {
      if (hasEdge(graph, leaves[i], leaves[j]) || hasEdge(graph, leaves[j], leaves[i])) return null;
    }
  }

  const [topLeaf, leftLeaf, rightLeaf, botLeaf] = leaves;

  let topV1 = "│", topV2 = "│";
  if (graph.isDirected) {
    const down = hasEdge(graph, topLeaf, center);
    const up = hasEdge(graph, center, topLeaf);
    if (down && up) { topV1 = "▲"; topV2 = "▼"; }
    else if (up)    { topV1 = "▲"; topV2 = "│"; }
    else if (down)  { topV1 = "│"; topV2 = "▼"; }
  }

  let botV1 = "│", botV2 = "│";
  if (graph.isDirected) {
    const down = hasEdge(graph, center, botLeaf);
    const up = hasEdge(graph, botLeaf, center);
    if (down && up) { botV1 = "▲"; botV2 = "▼"; }
    else if (down)  { botV1 = "│"; botV2 = "▼"; }
    else if (up)    { botV1 = "▲"; botV2 = "│"; }
  }

  let leftConn = "───";
  if (graph.isDirected) {
    const right = hasEdge(graph, leftLeaf, center);
    const left = hasEdge(graph, center, leftLeaf);
    if (right && left) leftConn = "◄─►";
    else if (right) leftConn = "──►";
    else if (left) leftConn = "◄──";
  }

  let rightConn = "───";
  if (graph.isDirected) {
    const right = hasEdge(graph, center, rightLeaf);
    const left = hasEdge(graph, rightLeaf, center);
    if (right && left) rightConn = "◄─►";
    else if (right) rightConn = "──►";
    else if (left) rightConn = "◄──";
  }

  const leftWidth = String(leftLeaf).length + 2;
  const prefixLen = leftWidth + 5;
  const centerCol = prefixLen + Math.floor((String(center).length + 2) / 2);
  const topMid = Math.floor((String(topLeaf).length + 2) / 2);
  const botMid = Math.floor((String(botLeaf).length + 2) / 2);

  const topPad = " ".repeat(Math.max(0, centerCol - topMid));
  const botPad = " ".repeat(Math.max(0, centerCol - botMid));
  const padV = " ".repeat(centerCol);

  return (
    `${topPad}${valStr(topLeaf)}\n` +
    `${padV}${chalk.gray(topV1)}\n` +
    `${padV}${chalk.gray(topV2)}\n` +
    `${valStr(leftLeaf)} ${chalk.gray(leftConn)} ${valStr(center)} ${chalk.gray(rightConn)} ${valStr(rightLeaf)}\n` +
    `${padV}${chalk.gray(botV1)}\n` +
    `${padV}${chalk.gray(botV2)}\n` +
    `${botPad}${valStr(botLeaf)}`
  );
}

const GRID_2X3_ADJ_PAIRS = new Set([
  "0,1", "1,2",
  "3,4", "4,5",
  "0,3", "1,4", "2,5",
]);

function render2x3Grid(graph: NormalizedGraph, slots: (number | null)[]): string {
  const valStr = (v: number) => chalk.cyan(`(${v})`);
  const T = [slots[0], slots[1], slots[2]];
  const B = [slots[3], slots[4], slots[5]];

  const getH6 = (left: number | null, right: number | null) => {
    if (left === null || right === null) return "      ";
    const fwd = hasEdge(graph, left, right);
    const rev = hasEdge(graph, right, left);
    if (graph.isDirected) {
      if (fwd && rev) return "◄────►";
      if (fwd) return "─────►";
      if (rev) return "◄─────";
      return "      ";
    }
    return fwd || rev ? "──────" : "      ";
  };

  const getV = (top: number | null, bot: number | null): [string, string] => {
    if (top === null || bot === null) return [" ", " "];
    const fwd = hasEdge(graph, top, bot);
    const rev = hasEdge(graph, bot, top);
    if (graph.isDirected) {
      if (fwd && rev) return ["▲", "▼"];
      if (fwd) return ["│", "▼"];
      if (rev) return ["▲", "│"];
      return [" ", " "];
    }
    return fwd || rev ? ["│", "│"] : [" ", " "];
  };

  const colWidths = [0, 1, 2].map(c => {
    const tLen = T[c] !== null ? String(T[c]).length + 2 : 0;
    const bLen = B[c] !== null ? String(B[c]).length + 2 : 0;
    return Math.max(tLen, bLen, 3);
  });

  const padNode = (node: number | null, colWidth: number) => {
    if (node === null) return " ".repeat(colWidth);
    const totalPad = colWidth - (String(node).length + 2);
    const leftPad = Math.floor(totalPad / 2);
    return " ".repeat(leftPad) + valStr(node) + " ".repeat(totalPad - leftPad);
  };

  const rowTop = `${padNode(T[0], colWidths[0])} ${chalk.gray(getH6(T[0], T[1]))} ${padNode(T[1], colWidths[1])} ${chalk.gray(getH6(T[1], T[2]))} ${padNode(T[2], colWidths[2])}`;
  const rowBot = `${padNode(B[0], colWidths[0])} ${chalk.gray(getH6(B[0], B[1]))} ${padNode(B[1], colWidths[1])} ${chalk.gray(getH6(B[1], B[2]))} ${padNode(B[2], colWidths[2])}`;

  const [v0_1, v0_2] = getV(T[0], B[0]);
  const [v1_1, v1_2] = getV(T[1], B[1]);
  const [v2_1, v2_2] = getV(T[2], B[2]);

  const c0Center = Math.floor(colWidths[0] / 2);
  const c1Center = colWidths[0] + 8 + Math.floor(colWidths[1] / 2);
  const c2Center = colWidths[0] + 8 + colWidths[1] + 8 + Math.floor(colWidths[2] / 2);

  const pad0 = " ".repeat(c0Center);
  const pad01 = " ".repeat(Math.max(1, c1Center - c0Center - 1));
  const pad12 = " ".repeat(Math.max(1, c2Center - c1Center - 1));

  const rowV1 = `${pad0}${chalk.gray(v0_1)}${pad01}${chalk.gray(v1_1)}${pad12}${chalk.gray(v2_1)}`;
  const rowV2 = `${pad0}${chalk.gray(v0_2)}${pad01}${chalk.gray(v1_2)}${pad12}${chalk.gray(v2_2)}`;

  return `${rowTop.trimEnd()}\n${rowV1.trimEnd()}\n${rowV2.trimEnd()}\n${rowBot.trimEnd()}`;
}

function tryRender2x3Grid(graph: NormalizedGraph, nodeVals: number[], n: 5 | 6): string | null {
  let totalEdges = 0;
  for (const [, node] of graph.nodes) totalEdges += node.neighbors.length;

  let bestSlots: (number | null)[] | null = null;
  let bestScore = -Infinity;

  const evaluateAssignment = (slots: (number | null)[]) => {
    const nodeToSlot = new Map<number, number>();
    for (let s = 0; s < 6; s++) {
      if (slots[s] !== null) nodeToSlot.set(slots[s]!, s);
    }

    let covered = 0;
    for (const [u, node] of graph.nodes) {
      const su = nodeToSlot.get(u);
      if (su === undefined) return;
      for (const edge of node.neighbors) {
        const sv = nodeToSlot.get(edge.target);
        if (sv === undefined) return;
        const key = Math.min(su, sv) + "," + Math.max(su, sv);
        if (!GRID_2X3_ADJ_PAIRS.has(key)) return;
        covered++;
      }
    }
    if (covered !== totalEdges) return;

    let score = 0;
    if (graph.isDirected) {
      const checkFlow = (fromSlot: number, toSlot: number) => {
        const u = slots[fromSlot];
        const v = slots[toSlot];
        if (u !== null && v !== null) {
          if (hasEdge(graph, u, v)) score += 2;
          if (hasEdge(graph, v, u)) score -= 2;
        }
      };
      checkFlow(0, 1); checkFlow(1, 2);
      checkFlow(3, 4); checkFlow(4, 5);
      checkFlow(0, 3); checkFlow(1, 4); checkFlow(2, 5);
    }

    for (let s = 0; s < 6; s++) {
      const val = slots[s] !== null ? slots[s]! : 999;
      score -= val * Math.pow(10, 5 - s) * 0.000001;
    }

    if (score > bestScore) {
      bestScore = score;
      bestSlots = [...slots];
    }
  };

  if (n === 6) {
    const permute6 = (arr: number[], current: number[] = []) => {
      if (current.length === 6) { evaluateAssignment(current); return; }
      for (let i = 0; i < arr.length; i++) {
        permute6([...arr.slice(0, i), ...arr.slice(i + 1)], [...current, arr[i]]);
      }
    };
    permute6(nodeVals);
  } else {
    for (let emptySlot = 0; emptySlot < 6; emptySlot++) {
      const permute5 = (arr: number[], current: (number | null)[] = []) => {
        if (current.length === 6) { evaluateAssignment(current); return; }
        if (current.length === emptySlot) { permute5(arr, [...current, null]); return; }
        for (let i = 0; i < arr.length; i++) {
          permute5([...arr.slice(0, i), ...arr.slice(i + 1)], [...current, arr[i]]);
        }
      };
      permute5(nodeVals);
    }
  }

  return bestSlots ? render2x3Grid(graph, bestSlots) : null;
}

export function render2DGraphLayout(graph: NormalizedGraph): string | null {
  const nodeVals = Array.from(graph.nodes.keys()).sort((a, b) => a - b);
  const n = nodeVals.length;

  if (n < 2 || n > 8 || graph.isWeighted || graph.components.length > 1) return null;

  if (n >= 3) {
    const linearPath = tryRenderLinearPath(graph);
    if (linearPath) return linearPath;
  }

  const valStr = (v: number) => chalk.cyan(`(${v})`);

  if (n === 2) {
    const [v0, v1] = nodeVals;
    const has0to1 = hasEdge(graph, v0, v1);
    const has1to0 = hasEdge(graph, v1, v0);
    let conn: string;
    if (graph.isDirected) {
      if (has0to1 && has1to0) conn = chalk.gray(" ◄─────► ");
      else if (has0to1) conn = chalk.gray(" ──────► ");
      else if (has1to0) conn = chalk.gray(" ◄────── ");
      else return null;
    } else {
      if (has0to1 || has1to0) conn = chalk.gray(" ────── ");
      else return null;
    }
    return `${valStr(v0)}${conn}${valStr(v1)}`;
  }

  if (n === 3) {
    const [v0, v1, v2] = nodeVals;
    const pair01 = hasEdge(graph, v0, v1) || hasEdge(graph, v1, v0);
    const pair02 = hasEdge(graph, v0, v2) || hasEdge(graph, v2, v0);
    const pair12 = hasEdge(graph, v1, v2) || hasEdge(graph, v2, v1);

    if (pair01 && pair02 && pair12) {
      let diagL = "╱", diagR = "╲", botConn = "──";
      if (graph.isDirected) {
        const e01 = hasEdge(graph, v0, v1), e10 = hasEdge(graph, v1, v0);
        if (e01 && !e10) diagL = "↙"; else if (!e01 && e10) diagL = "↗";

        const e02 = hasEdge(graph, v0, v2), e20 = hasEdge(graph, v2, v0);
        if (e02 && !e20) diagR = "↘"; else if (!e02 && e20) diagR = "↖";

        const e12 = hasEdge(graph, v1, v2), e21 = hasEdge(graph, v2, v1);
        if (e12 && e21) botConn = "◄─►";
        else if (e12) botConn = "──►";
        else if (e21) botConn = "◄──";
      }
      return (
        `    ${valStr(v0)}\n` +
        `   ${chalk.gray(diagL)}   ${chalk.gray(diagR)}\n` +
        `${valStr(v1)} ${chalk.gray(botConn)} ${valStr(v2)}`
      );
    }
  }

  if (n === 4) {
    const center = nodeVals.find(v => {
      const others = nodeVals.filter(o => o !== v);
      return others.every(o => hasEdge(graph, v, o) || hasEdge(graph, o, v));
    });

    if (center !== undefined) {
      const leaves = nodeVals.filter(v => v !== center);
      const leafEdges =
        (hasEdge(graph, leaves[0], leaves[1]) || hasEdge(graph, leaves[1], leaves[0]) ? 1 : 0) +
        (hasEdge(graph, leaves[0], leaves[2]) || hasEdge(graph, leaves[2], leaves[0]) ? 1 : 0) +
        (hasEdge(graph, leaves[1], leaves[2]) || hasEdge(graph, leaves[2], leaves[1]) ? 1 : 0);

      if (leafEdges === 0) {
        const [topLeaf, leftLeaf, rightLeaf] = leaves;
        let topV1 = "│", topV2 = "│";
        if (graph.isDirected) {
          const down = hasEdge(graph, topLeaf, center), up = hasEdge(graph, center, topLeaf);
          if (down && up) { topV1 = "▲"; topV2 = "▼"; }
          else if (up)    { topV1 = "▲"; topV2 = "│"; }
          else if (down)  { topV1 = "│"; topV2 = "▼"; }
        }

        let leftConn = "───";
        if (graph.isDirected) {
          const right = hasEdge(graph, leftLeaf, center), left = hasEdge(graph, center, leftLeaf);
          if (right && left) leftConn = "◄─►";
          else if (right) leftConn = "──►";
          else if (left) leftConn = "◄──";
        }

        let rightConn = "───";
        if (graph.isDirected) {
          const right = hasEdge(graph, center, rightLeaf), left = hasEdge(graph, rightLeaf, center);
          if (right && left) rightConn = "◄─►";
          else if (right) rightConn = "──►";
          else if (left) rightConn = "◄──";
        }

        const centerCol = String(leftLeaf).length + 2 + 5 + Math.floor((String(center).length + 2) / 2);
        const topMid = Math.floor((String(topLeaf).length + 2) / 2);
        const topPad = " ".repeat(Math.max(0, centerCol - topMid));
        const padV = " ".repeat(centerCol);

        return (
          `${topPad}${valStr(topLeaf)}\n` +
          `${padV}${chalk.gray(topV1)}\n` +
          `${padV}${chalk.gray(topV2)}\n` +
          `${valStr(leftLeaf)} ${chalk.gray(leftConn)} ${valStr(center)} ${chalk.gray(rightConn)} ${valStr(rightLeaf)}`
        );
      }
    }

    const perms: [number, number, number, number][] = [];
    const p = (arr: number[], current: number[] = []) => {
      if (current.length === 4) { perms.push(current as [number, number, number, number]); return; }
      for (let i = 0; i < arr.length; i++) p([...arr.slice(0, i), ...arr.slice(i + 1)], [...current, arr[i]]);
    };
    p(nodeVals);

    let bestPerm: [number, number, number, number] | null = null;
    let bestScore = -Infinity;

    for (const [TL, TR, BL, BR] of perms) {
      if (hasEdge(graph, TL, BR) || hasEdge(graph, BR, TL)) continue;
      if (hasEdge(graph, TR, BL) || hasEdge(graph, BL, TR)) continue;

      const perimeterCount =
        (hasEdge(graph, TL, TR) || hasEdge(graph, TR, TL) ? 1 : 0) +
        (hasEdge(graph, TR, BR) || hasEdge(graph, BR, TR) ? 1 : 0) +
        (hasEdge(graph, BL, BR) || hasEdge(graph, BR, BL) ? 1 : 0) +
        (hasEdge(graph, TL, BL) || hasEdge(graph, BL, TL) ? 1 : 0);
      if (perimeterCount < 3) continue;

      let totalGraphEdges = 0;
      for (const [, node] of graph.nodes) totalGraphEdges += node.neighbors.length;
      let coveredEdges = 0;
      for (const [u, v] of [[TL, TR], [TR, TL], [TR, BR], [BR, TR], [BL, BR], [BR, BL], [TL, BL], [BL, TL]]) {
        if (hasEdge(graph, u, v)) coveredEdges++;
      }
      if (coveredEdges !== totalGraphEdges) continue;

      let score = 0;
      if (graph.isDirected) {
        if (hasEdge(graph, TL, TR)) score += 2; if (hasEdge(graph, TR, TL)) score -= 2;
        if (hasEdge(graph, BL, BR)) score += 2; if (hasEdge(graph, BR, BL)) score -= 2;
        if (hasEdge(graph, TL, BL)) score += 2; if (hasEdge(graph, BL, TL)) score -= 2;
        if (hasEdge(graph, TR, BR)) score += 2; if (hasEdge(graph, BR, TR)) score -= 2;
      }
      score -= (TL * 1000 + TR * 100 + BL * 10 + BR) * 0.0001;

      if (score > bestScore) { bestScore = score; bestPerm = [TL, TR, BL, BR]; }
    }

    if (bestPerm) {
      const [TL, TR, BL, BR] = bestPerm;
      const getH6 = (left: number, right: number) => {
        const fwd = hasEdge(graph, left, right), rev = hasEdge(graph, right, left);
        if (graph.isDirected) {
          if (fwd && rev) return "◄────►";
          if (fwd) return "─────►";
          if (rev) return "◄─────";
          return "      ";
        }
        return fwd || rev ? "──────" : "      ";
      };
      const getV = (top: number, bot: number): [string, string] => {
        const fwd = hasEdge(graph, top, bot), rev = hasEdge(graph, bot, top);
        if (graph.isDirected) {
          if (fwd && rev) return ["▲", "▼"];
          if (fwd) return ["│", "▼"];
          if (rev) return ["▲", "│"];
          return [" ", " "];
        }
        return fwd || rev ? ["│", "│"] : [" ", " "];
      };

      const [leftV1, leftV2] = getV(TL, BL);
      const [rightV1, rightV2] = getV(TR, BR);
      const tlLen = String(TL).length + 2;
      const blLen = String(BL).length + 2;
      const trLen = String(TR).length + 2;

      const leftCol = Math.max(Math.floor(tlLen / 2), Math.floor(blLen / 2));
      const rightCol = tlLen + 1 + 6 + 1 + Math.floor(trLen / 2);
      const padLeft = " ".repeat(leftCol);
      const padBetween = " ".repeat(Math.max(1, rightCol - leftCol - 1));

      return (
        `${valStr(TL)} ${chalk.gray(getH6(TL, TR))} ${valStr(TR)}\n` +
        `${padLeft}${chalk.gray(leftV1)}${padBetween}${chalk.gray(rightV1)}\n` +
        `${padLeft}${chalk.gray(leftV2)}${padBetween}${chalk.gray(rightV2)}\n` +
        `${valStr(BL)} ${chalk.gray(getH6(BL, BR))} ${valStr(BR)}`
      );
    }
  }

  if (n === 5) {
    return tryRenderStar5(graph, nodeVals) ?? tryRender2x3Grid(graph, nodeVals, 5);
  }
  if (n === 6) {
    return tryRender2x3Grid(graph, nodeVals, 6);
  }

  return null;
}
