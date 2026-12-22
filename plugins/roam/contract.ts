import {
  bool,
  int,
  method,
  obj,
  oneOf,
  opt,
  Server,
  SessionId,
  type Static,
  str,
  WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey, Location, toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { AgentThingId } from "@earendil-works/pi-roam/v1/sessions";
import { wt } from "./plugin.ts";

export const actions = ["list", "fork", "checkout", "merge", "remove", "rebranch"] as const;
export const Tools = wt.thing("tools", toolSwitches(actions, "Worktree tools"));
export const branch = str({ min: 1, max: 255 });
export const strategy = oneOf("staged", "squash", "rebase");
const Request = obj({
  action: oneOf(...actions, "inspect"),
  conversation: opt(ConversationKey),
  branch: opt(branch),
  move: opt(bool()),
  clean: opt(bool()),
  strategy: opt(strategy),
  preserve: opt(bool()),
  expected: opt(str()),
  expectedBranch: opt(str()),
  expectedParent: opt(str()),
});
export type Request = Static<typeof Request>;
export const State = obj({
  current: str(),
  parent: str(),
  ahead: int(),
  dirty: int(),
  landed: bool(),
  root: bool(),
});
export type State = Static<typeof State>;
export const Result = obj({ folder: str(), output: str(), state: opt(State) });
export const Start = wt.remote("start", {
  version: 1,
  params: { workspace: WorkspaceId },
  hostAddress: () => Server(),
  admission: obj({}),
  state: {},
  methods: {
    fork: method(obj({ location: Location, branch: opt(branch) }), Location),
    inspect: method(Location, State),
  },
});
export const Worktrees = wt.remote("worktrees", {
  version: 1,
  params: { session: SessionId },
  hostAddress: () => Server(),
  admission: obj({ thing: AgentThingId }),
  state: {},
  methods: { run: method(Request, Result) },
});
