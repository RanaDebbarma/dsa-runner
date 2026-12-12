import {
  ListNode,
  Node,
  cloneLinkedList,
  cloneRandomList,
} from "#ds/linked-list.js";
import { TreeNode, cloneBinaryTree } from "#ds/tree.js";
import { GraphNode, cloneGraph } from "#ds/graph.js";

/**
 * Deep clones any value recursively.
 * Special-cases ListNodes, random-list Nodes, TreeNodes, and GraphNodes.
 */
export function cloneValue(
  value: unknown,
  visited = new WeakMap<object, unknown>(),
): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === "object" && visited.has(value)) {
    return visited.get(value);
  }

  if (value instanceof ListNode) {
    return cloneLinkedList(value, visited);
  }

  if (value instanceof Node) {
    return cloneRandomList(value);
  }

  if (value instanceof TreeNode) {
    return cloneBinaryTree(value, visited);
  }

  if (value instanceof GraphNode) {
    const copy = cloneGraph(value);
    if (copy) visited.set(value, copy);
    return copy;
  }

  if (Array.isArray(value)) {
    const arr: unknown[] = [];
    visited.set(value, arr);
    for (let i = 0; i < value.length; i++) {
      arr.push(cloneValue(value[i], visited));
    }
    return arr;
  }

  if (typeof value === "object") {
    try {
      return structuredClone(value);
    } catch {
      return value; // fallback
    }
  }

  return value;
}
