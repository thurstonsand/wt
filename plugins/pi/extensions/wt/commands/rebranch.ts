import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { destinationOf, injectFlag } from "../core.ts";
import { isPersisted, migrateSession } from "../migration.ts";
import { notifyStderr } from "../notifications.ts";
import { execWt, runWt, WtError, type WtResult } from "../process.ts";

export async function runRebranch(args: string[], ctx: ExtensionCommandContext): Promise<void> {
  const toplevel = await promisify(execFile)("git", ["rev-parse", "--show-toplevel"], {
    cwd: ctx.cwd,
  });
  const source = destinationOf("rebranch", toplevel);
  const main = destinationOf("path", await runWt(["path"], ctx.cwd));
  // Windows cannot rename a directory that a process works in, so neither pi nor
  // git may stand in the worktree. A later -w from the user wins over this one.
  process.chdir(main);
  let result: WtResult;
  let destination: string;
  try {
    result = await execWt(["rebranch", "-w", source, ...injectFlag(args, "--move")], main);
    if (result.code !== 0 && !result.stdout) throw new WtError(result);
    destination = destinationOf("rebranch", result);
  } catch (error) {
    process.chdir(ctx.cwd);
    throw error;
  }
  if (result.code === 0) notifyStderr(ctx, result);

  if (!isPersisted(ctx)) {
    if (result.code !== 0) ctx.ui.notify(result.stderr.trim(), "error");
    ctx.ui.notify(
      `Worktree moved to ${destination}. This in-memory session cannot move; use \`wt cd\` in a terminal.`,
      "warning",
    );
    return;
  }

  await migrateSession(ctx, destination, {
    ...(result.code !== 0
      ? { warning: result.stderr.trim() || `wt exited with code ${result.code}` }
      : {}),
  });
}
