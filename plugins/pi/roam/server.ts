import {
  allow,
  type Ctx,
  defineFacet,
  deny,
  forbidden,
  invalid,
  PI_WORKSPACE,
  type PiRoamPrincipal,
  SelectionList,
  type SessionId,
  until,
  type WorkspaceId,
  withTicks,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import {
  callerKey,
  callerOfPrincipal,
  type ExecutionEnv,
  givesTo,
  placedFolder,
  ServerRuntime,
  SessionAccess,
  serveSelections,
  Things,
} from "@earendil-works/pi-roam/v1/server";
import {
  checkMachine,
  MachineConnections,
  machineAnswer,
  reachMachine,
} from "@earendil-works/pi-roam/v1/server/environments";
import { PlaceFoldersOf } from "@earendil-works/pi-roam/v1/server/files";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import {
  AgentKind,
  type AgentThingId,
  SessionWorkspace,
} from "@earendil-works/pi-roam/v1/sessions";
import { actions, Start, Tools, Worktrees } from "./contract.ts";
import { wt } from "./plugin.ts";
import { inspect, openTree, runWt } from "./worktree.ts";

const switches = wt.thingValue(Tools, "switches", switchesValue(actions));
const sessions = wt.selection("sessions", {
  kinds: [SessionWorkspace],
  depth: "below",
  sort: [{ by: "touchedAt", dir: "desc" }],
});

export default defineFacet((host) => {
  serveToolSwitches(host, Tools, actions, switches);
  serveSelections(host, [sessions]);
  host.serve(
    Start,
    ({ workspace }, principal, _, self) => {
      const things = self.get(Things, {});
      const machines = self.registry(MachineConnections);
      const runtime = self.registry(ServerRuntime);
      const caller = callerOfPrincipal(principal);
      async function connect(machine: MachineId, ctx: Ctx<PiRoamPrincipal>) {
        checkMachine(machine, caller, await machineAnswer(things, workspace, machine, caller, ctx));
        const on = await reachMachine(things, machines.value, workspace, machine, ctx);
        if (!on) throw invalid("args", "Machine unavailable");
        return on.env;
      }
      return {
        inspect: ({ machine, folder }, context) =>
          runtime.value.host.root(async (ctx) => {
            const env = await connect(machine, ctx);
            return inspect(folder, (argv, cwd) => execute(env, cwd, argv, ctx));
          }, context),
        fork: ({ location: { machine, folder }, branch }, context) =>
          runtime.value.host.root(async (ctx) => {
            const env = await connect(machine, ctx);
            const { destination } = await openTree(
              (argv, cwd) => execute(env, cwd, argv, ctx),
              folder,
              "fork",
              branch,
              false,
            );
            const placed = await placedFolder(env, destination, ctx);
            if (!placed.ok)
              throw invalid(
                "args",
                `Forked to ${destination}, but the folder could not be opened.`,
              );
            return { machine, folder: placed.value };
          }, context),
      };
    },
    {
      admit: ({ workspace }, principal, self) => {
        const caller = callerOfPrincipal(principal);
        return self.derive([givesTo(self, workspace, caller)], ([given]) =>
          caller.kind === "person" && given[workspace]?.ticks.includes("make")
            ? allow({})
            : deny("You cannot create sessions here."),
        );
      },
    },
  );
  host.serve(
    Worktrees,
    ({ session }, principal, { thing }, self) => {
      const things = self.get(Things, {});
      const machines = self.registry(MachineConnections);
      const runtime = self.registry(ServerRuntime);
      return {
        run: (request, context) =>
          runtime.value.host.root(async (ctx) => {
            const agent = await ctx.get(AgentKind.contract, { workspace: session, thing });
            const configure = withTicks(agent, "configure");
            if (!configure) throw forbidden("Worktrees require session Configure access");
            const main = await until(agent.main, (key) => key !== null, ctx);
            const conversation = request.conversation ?? main;
            if (!conversation) throw invalid("args", "No active conversation");
            const settings = (await until(agent.settings, () => true, ctx)).rows;
            const own = settings.find((row) => row.conversation === conversation);
            const primary =
              settings.find((row) => row.conversation === main)?.location ?? agent.location.value;
            const at = own?.location ?? primary;
            if (!at) throw invalid("args", "Choose a session folder first");
            const { machine, folder } = at;
            const caller = callerOfPrincipal(principal);
            checkMachine(
              machine,
              caller,
              await machineAnswer(things, session, machine, caller, ctx),
            );
            if (caller.kind === "person") {
              const agents = { kind: "agent", session } as const;
              checkMachine(
                machine,
                agents,
                await machineAnswer(things, session, machine, agents, ctx),
              );
              if (
                request.action !== "list" &&
                request.action !== "inspect" &&
                (await until(agent.conversations, () => true, ctx)).rows.some(
                  (row) => row.run.kind === "busy",
                )
              )
                throw forbidden("Wait for the session to finish before changing worktrees.");
            }
            const on = await reachMachine(things, machines.value, session, machine, ctx);
            if (!on) throw invalid("args", "Machine unavailable");
            return runWt(
              request,
              folder,
              (argv, cwd) => execute(on.env, cwd, argv, ctx),
              async (destination) => {
                await configure.moveLocation(
                  { conversation, location: { machine, folder: destination } },
                  ctx,
                );
              },
              async () => {
                const folders = await otherFolders(session, machine, ctx);
                if (conversation !== main && primary?.machine === machine)
                  folders.push(primary.folder);
                const subs = (await until(agent.subagents, () => true, ctx)).rows;
                for (const sub of subs) {
                  const location = settings.find(
                    (row) => row.conversation === sub.conversation,
                  )?.location;
                  if (sub.conversation !== conversation && location?.machine === machine)
                    folders.push(location.folder);
                }
                return folders;
              },
            );
          }, context),
      };
    },
    {
      admit: ({ session }, principal, self) => {
        const access = self.get(SessionAccess, { session, callerKey: callerKey(principal) }).answer;
        return self.derive([access], ([given]) => {
          return given?.ticks.includes("configure")
            ? allow({ thing: given.agentThing as AgentThingId })
            : deny("Worktrees require session Configure access");
        });
      },
    },
  );
});

async function execute(env: ExecutionEnv, cwd: string, argv: string[], ctx: Ctx) {
  let stdout = "";
  let stderr = "";
  const result = await env.exec(
    argv,
    {
      cwd,
      timeout: 120000,
      env: { GIT_TERMINAL_PROMPT: "0" },
      onOutput: (text, _, info) => {
        if (info.stream === "stderr") stderr += text;
        else stdout += text;
      },
    },
    ctx,
  );
  if (!result.ok) throw invalid("args", `Could not run ${argv[0]}: ${result.error.code}`);
  if (result.value.exitCode !== 0)
    throw invalid("args", stderr.trim() || `${argv[0]} exited ${result.value.exitCode}`);
  return { stdout, stderr };
}

async function otherFolders(session: SessionId, machine: MachineId, ctx: Ctx<PiRoamPrincipal>) {
  const list = await ctx.get(SelectionList, {
    workspace: PI_WORKSPACE,
    selection: sessions.name,
    screen: wt.id("guard"),
  });
  const watching = await list.list.watch(ctx);
  try {
    while (list.list.value.moreAfter) await list.more(ctx);
    const folders: string[] = [];
    for (const row of list.list.value.rows) {
      if (row.row === session) continue;
      const place = await ctx.get(PlaceFoldersOf, { workspace: row.row as WorkspaceId, machine });
      folders.push(...(await until(place.folders, () => true, ctx)));
    }
    return folders;
  } finally {
    await watching.stop();
  }
}
