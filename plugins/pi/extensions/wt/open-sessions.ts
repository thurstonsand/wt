import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { parseArgs, promisify } from "node:util";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { checkWorktrees } from "./core.ts";
import { canonicalPath } from "./paths.ts";
import { runWt } from "./process.ts";

// Pi lists saved sessions, not live ones. Register each running pi-wt process instead.
function directory() {
  return join(getAgentDir(), "wt-open");
}

export async function registerFolder(cwd: string) {
  await mkdir(directory(), { recursive: true, mode: 0o700 });
  await writeFile(join(directory(), String(process.pid)), await canonicalPath(cwd));
}

export async function unregisterFolder() {
  await rm(join(directory(), String(process.pid)), { force: true });
}

async function otherFolders() {
  const folders: string[] = [];
  for (const entry of await readdir(directory())) {
    if (!/^\d+$/.test(entry) || Number(entry) === process.pid) continue;
    const path = join(directory(), entry);
    try {
      process.kill(Number(entry), 0);
      folders.push((await readFile(path, "utf8")).replaceAll(sep, "/"));
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ESRCH") await rm(path, { force: true });
      else if (code !== "ENOENT") throw error;
    }
  }
  return folders;
}

export async function checkOpenSessions(
  command: "merge" | "rm" | "rebranch",
  args: string[],
  cwd: string,
) {
  const folders = await otherFolders();
  if (!folders.length) return;
  const { values, positionals } = parseArgs({
    args,
    strict: false,
    options: {
      base: { type: "string" },
      "for-worktree": { type: "string", short: "w" },
      onto: { type: "string" },
    },
  });
  const target = values["for-worktree"];
  if (typeof target === "boolean" || typeof values.base === "boolean") {
    throw new Error("Expected a worktree or base name");
  }
  const name = command === "rebranch" ? target?.replace(/^=/, "") : positionals[0];
  await checkWorktrees(
    command,
    folders,
    async ([binary, ...argv]) => {
      const result =
        binary === "wt" ? await runWt(argv, cwd) : await promisify(execFile)("git", argv, { cwd });
      return result.stdout.replace(/\r?\n$/, "").replaceAll(sep, "/");
    },
    name,
    values.base,
  );
}
