import { spawn } from "node:child_process";
import { homedir } from "node:os";

export interface WtResult {
  stdout: string;
  stderr: string;
  code: number;
}

export class WtError extends Error {
  readonly result: WtResult;

  constructor(result: WtResult) {
    const message = result.stderr.trim() || `wt exited with code ${result.code}`;
    super(message);
    this.name = "WtError";
    this.result = result;
  }
}

// `git wt` reaches the same program on every system. A bare `wt` on Windows is
// Windows Terminal, which answers unknown arguments with a blocking message box.
export function execWt(args: string[], cwd: string): Promise<WtResult> {
  return new Promise((resolve) => {
    const child = spawn("git", ["wt", ...args], {
      cwd,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let spawnError: Error | undefined;

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      spawnError = error;
    });
    child.on("close", (code) => {
      if (spawnError) resolve({ stdout, stderr: stderr || spawnError.message, code: 127 });
      else resolve({ stdout, stderr, code: code ?? 1 });
    });
  });
}

export async function isWtInstalled(): Promise<boolean> {
  return (await execWt(["--version"], homedir())).code === 0;
}

export async function runWt(args: string[], cwd: string): Promise<WtResult> {
  const result = await execWt(args, cwd);
  if (result.code !== 0) throw new WtError(result);
  return result;
}
