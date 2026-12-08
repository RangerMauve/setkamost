import { createConnection } from "node:net";
import { access, mkdir, unlink } from "node:fs/promises";
import { join, dirname } from "node:path";

import xdg from "xdg-portable";

/** @type {import("xdg-portable").XDG} */
// @ts-ignore default export is callable at runtime but types differ
const xdgInstance = xdg;

/**
 * Whether the current platform is Windows.
 * @returns {boolean}
 */
export function isWindows() {
  return process.platform === "win32";
}

/**
 * Default IPC endpoint path.
 * Windows: named pipe (\\.\pipe\setkamost)
 * Unix: XDG state dir socket file.
 * @returns {string}
 */
export function defaultSocketPath() {
  if (isWindows()) {
    return "\\\\.\\pipe\\setkamost";
  }
  const baseDir = join(xdgInstance.state(), "setkamost");
  return join(baseDir, "sock");
}

/**
 * Path to the daemon PID file.
 * Windows: under LOCALAPPDATA (can't append .pid to a pipe name)
 * Unix: socketPath + ".pid"
 * @param {string} socketPath
 * @returns {string}
 */
export function pidFilePath(socketPath) {
  if (isWindows()) {
    return join(xdgInstance.state(), "setkamost", "setkamost.pid");
  }
  return socketPath + ".pid";
}

/**
 * Prepare for the daemon to listen: create directories and clean
 * stale socket files. On Windows only creates the PID file directory
 * (named pipes need no socket dir or stale cleanup).
 * @param {string} socketPath
 * @returns {Promise<void>}
 */
export async function prepareSocket(socketPath) {
  if (isWindows()) {
    await mkdir(dirname(pidFilePath(socketPath)), { recursive: true });
    return;
  }
  await mkdir(dirname(socketPath), { recursive: true });
  if (await fileExists(socketPath)) {
    await unlink(socketPath);
  }
}

/**
 * Clean up after the daemon stops: remove socket and PID files.
 * On Windows only the PID file is removed (no socket file to unlink).
 * @param {string} socketPath
 * @returns {Promise<void>}
 */
export async function cleanupSocket(socketPath) {
  try {
    const pidPath = pidFilePath(socketPath);
    if (await fileExists(pidPath)) {
      await unlink(pidPath);
    }
    if (!isWindows() && (await fileExists(socketPath))) {
      await unlink(socketPath);
    }
  } catch {
    // Best effort cleanup
  }
}

/**
 * Connect to a daemon IPC endpoint with platform-aware error handling.
 * @param {string} socketPath
 * @returns {Promise<import("node:net").Socket>}
 */
export function connectSocket(socketPath) {
  return new Promise((resolve, reject) => {
    const socket = createConnection(socketPath, () => {
      resolve(socket);
    });
    socket.once("error", (err) => {
      const nodeErr = /** @type {Error & { code?: string }} */ (err);
      if (
        nodeErr.code === "ECONNREFUSED" ||
        nodeErr.code === "ENOENT" ||
        nodeErr.code === "EPIPE"
      ) {
        reject(
          new Error(
            `Could not connect to the setkamost daemon (${socketPath}).\n` +
              `The daemon doesn't appear to be running. Start it with: setkamost daemon start`,
          ),
        );
      } else {
        reject(err);
      }
    });
  });
}

/**
 * Async existence check.
 * @param {string} path
 * @returns {Promise<boolean>}
 */
export async function fileExists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}
