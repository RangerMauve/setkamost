import { join } from "node:path";
import { tmpdir } from "node:os";

/**
 * Platform-aware test socket path.
 * Windows: named pipe in the \\.\pipe\ namespace
 * Unix: file in tmpdir
 * @param {string} suffix - Unique suffix (e.g. timestamp)
 * @returns {string}
 */
export function testSocketPath(suffix) {
  if (process.platform === "win32") {
    return `\\\\.\\pipe\\setkamost-${suffix}`;
  }
  return join(tmpdir(), `setkamost-${suffix}`);
}
