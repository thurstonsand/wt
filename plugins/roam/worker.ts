import {
  agentTool,
  bool,
  contribute,
  defineFacet,
  obj,
  opt,
  type Schema,
} from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { chord, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import {
  answered,
  defineTool,
  switchedTools,
  switchesTools,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { actions, branch, type Request, Result, strategy, Tools, Worktrees } from "./contract.ts";
import { wt } from "./plugin.ts";

export default defineFacet((host, self) => {
  switchesTools(self, Tools, {
    description: "Manage Git worktrees on this conversation's machine with wt.",
    names: actions,
    seed: "Worktree tools",
  });
  contribute(host, wt.id("agent"), (self) => {
    const session = self.registry(WorkerRuntime).value.session;
    function tool<P extends object>(
      action: Request["action"],
      description: string,
      parameters: Schema<P>,
    ) {
      return defineTool({
        name: agentTool(Tools.name, action),
        description,
        parameters,
        structuredOutputSchema: Result,
        execute: async (args, api, context) =>
          answered(
            await chord(
              async (ctx) =>
                (await ctx.get(Worktrees, { session })).run(
                  { ...args, action, conversation: conversationKey(api.conversationId) },
                  ctx,
                ),
              context,
            ),
          ),
      });
    }
    switchedTools(self, Tools, [
      tool(
        "list",
        "List worktrees, branches, parents and dirty state. * marks this worktree.",
        obj({}),
      ),
      tool(
        "fork",
        "Fork from here with local edits (clean: true skips them). Move this conversation unless move is false.",
        obj({ branch, move: opt(bool()), clean: opt(bool()) }),
      ),
      tool(
        "checkout",
        "Open an existing branch in a worktree. Move this conversation unless move is false.",
        obj({ branch, move: opt(bool()) }),
      ),
      tool(
        "merge",
        "Merge this worktree into its parent, move there and delete the source worktree and branch. Staged by default. Only when requested.",
        obj({ strategy: opt(strategy) }),
      ),
      tool(
        "remove",
        "Delete this clean worktree and its branch (preserve: true keeps the branch), returning to its parent. Only when requested.",
        obj({ preserve: opt(bool()) }),
      ),
      tool(
        "rebranch",
        "Start a fresh branch in this landed worktree, carrying local edits forward. Only when requested.",
        obj({ branch }),
      ),
    ]);
  });
});
