import type { ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import type { AutocompleteItem } from "@earendil-works/pi-tui";
import { parseSubcommand, tokenizeCommandArgs, type WtSubcommand } from "./args.ts";
import { runCheckout } from "./commands/checkout.ts";
import { runFork } from "./commands/fork.ts";
import { runRebranch } from "./commands/rebranch.ts";
import { errorText } from "./notifications.ts";
import { checkOpenSessions } from "./open-sessions.ts";
import { removeSourceAfterSessionHandoff } from "./source-removal.ts";

async function dispatch(
  command: WtSubcommand,
  args: string[],
  ctx: ExtensionCommandContext,
): Promise<void> {
  switch (command) {
    case "fork":
      await runFork(args, ctx);
      return;
    case "checkout":
    case "co":
      await runCheckout(command, args, ctx);
      return;
    case "rm":
    case "merge":
      await checkOpenSessions(command, args, ctx.cwd);
      await removeSourceAfterSessionHandoff(ctx, command, args);
      return;
    case "rebranch":
      await checkOpenSessions(command, args, ctx.cwd);
      await runRebranch(args, ctx);
  }
}

export function createWtCommand(
  getArgumentCompletions: (prefix: string) => Promise<AutocompleteItem[] | null>,
) {
  return {
    description: "Run a session-aware wt worktree command",
    getArgumentCompletions,
    handler: async (input: string, ctx: ExtensionCommandContext) => {
      await ctx.waitForIdle();
      try {
        const { command, args } = parseSubcommand(tokenizeCommandArgs(input));
        await dispatch(command, args, ctx);
      } catch (error) {
        ctx.ui.notify(errorText(error), "error");
      }
    },
  };
}
