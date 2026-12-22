import type { ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { outbound } from "../core.ts";
import { isPersisted, migrateSession } from "../migration.ts";
import { notifyStderr } from "../notifications.ts";
import { runWt } from "../process.ts";

export async function runOutbound(
  command: "fork" | "checkout" | "co",
  args: string[],
  ctx: ExtensionCommandContext,
): Promise<void> {
  const { result, destination } = await outbound(runWt, ctx.cwd, command, args);
  notifyStderr(ctx, result);

  if (!isPersisted(ctx)) {
    ctx.ui.notify(
      `Worktree ready at ${destination}. This in-memory session cannot move; use \`wt cd\` in a terminal.`,
      "warning",
    );
    return;
  }
  await migrateSession(ctx, destination);
}
