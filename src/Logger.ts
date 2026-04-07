import { debugNamespaces } from "@/config";

/**
 * Logs only when `namespace` is listed in `config.debugNamespaces`.
 * Prefer short messages; pass objects as extra args for detail.
 */
export function debugLog(namespace: string, ...args: unknown[]): void {
  if (!debugNamespaces.includes(namespace)) return;
  console.log(`[${namespace}]`, ...args);
}
