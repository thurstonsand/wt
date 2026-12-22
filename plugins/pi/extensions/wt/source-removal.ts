import type { ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { prepareRemoval } from "./core.ts";
import { isPersisted, migrateSession } from "./migration.ts";
import { notifyResult, notifyStderr } from "./notifications.ts";
import { pathContains } from "./paths.ts";
import { runWt } from "./process.ts";

export async function removeSourceAfterSessionHandoff(
  ctx: ExtensionCommandContext,
  command: "merge" | "rm",
  args: string[],
): Promise<void> {
  const removal = await prepareRemoval(runWt, ctx.cwd, command, args);
  notifyStderr(ctx, removal.result);
  const sessionInSource = await pathContains(removal.sourcePath, ctx.cwd);
  if (!isPersisted(ctx) || !sessionInSource) {
    notifyResult(ctx, await removal.finish());
    if (!isPersisted(ctx) && sessionInSource) {
      ctx.ui.notify(
        "Worktree removed. This in-memory session cannot move; use `wt cd` in a terminal.",
        "warning",
      );
    }
    return;
  }

  await migrateSession(ctx, removal.destination(), {
    deletedWorktree: removal.sourcePath,
    afterSwitch: removal.finish,
  });
}
