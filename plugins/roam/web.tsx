import {
  defineFacet,
  type SessionId,
  type Static,
  sessionOf,
  Translations,
} from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
  ActionRow,
  CallSplitIcon,
  CheckRow,
  Components,
  command,
  componentOf,
  InputRow,
  PickRow,
  pageHold,
  RowList,
  RowNote,
  SheetFrame,
  useAction,
  useCommand,
  useHeld,
  useSheet,
  useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { CodingRailActions } from "@earendil-works/pi-roam/v1/web/coding";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import { ConversationPicker, useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { composerPart, type SessionPartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useState } from "react";
import { actions, type Request, type Result, Tools, Worktrees } from "./contract.ts";
import { OpenChanges, PanePicker, StartWorktree } from "./controls.tsx";
import { wt } from "./plugin.ts";

const titles = {
  list: "List worktrees",
  fork: "Fork worktree",
  checkout: "Check out branch",
  merge: "Merge worktree",
  remove: "Remove worktree",
  rebranch: "Rebranch worktree",
};
const messages = wt.messages({
  en: {
    ...titles,
    keyword: "wt",
    menu: "Worktrees…",
    tools: "Worktree tools",
    note: "Run wt on the conversation’s machine.",
    hidden: "Worktree tools are hidden here.",
  },
});
type Target = {
  session: SessionId;
  conversation?: Request["conversation"];
  action: keyof typeof titles;
};
const commands = actions.map((action) => ({
  action,
  id: wt.id(action),
  title: messages.message(action),
  icon: CallSplitIcon,
  searchTerms: [messages.message("keyword"), messages.message("menu")],
}));

export default defineFacet((_host, self) => {
  self.contribute(Components, [componentOf(ConversationPicker, PanePicker, { replaces: true })]);
  self.contribute(Translations, messages.translations);
  switchesPage(self, Tools, {
    title: messages.message("tools"),
    icon: CallSplitIcon,
    note: messages.message("note"),
    hiddenLine: messages.message("hidden"),
    switches: actions,
    makeRow: CheckRow,
    labels: {
      list: { label: messages.message("list") },
      fork: { label: messages.message("fork") },
      checkout: { label: messages.message("checkout") },
      merge: { label: messages.message("merge") },
      remove: { label: messages.message("remove") },
      rebranch: { label: messages.message("rebranch") },
    },
  });
  const events = new EventTarget();
  function show(target: Target) {
    events.dispatchEvent(new CustomEvent("open", { detail: target }));
  }
  pageHold(self, function WorktreeSheet() {
    const [target, setTarget] = useState<Target>();
    const { open, isOpen, close } = useSheet();
    useEffect(() => {
      function select(event: Event) {
        setTarget((event as CustomEvent<Target>).detail);
        open("wt", { ended: () => setTarget(undefined) });
      }
      events.addEventListener("open", select);
      return () => events.removeEventListener("open", select);
    }, [open]);
    return target && isOpen("wt") ? <Panel target={target} close={close} /> : null;
  });
  self.contribute(CodingRailActions, [
    {
      id: wt.id("menu"),
      title: messages.message("menu"),
      icon: CallSplitIcon,
      order: 45,
      appliesTo: (row) => row.kind === "workspace" && row.workspaceKind === SessionWorkspace.name,
      run: async (row) => show({ session: sessionOf(row.workspace), action: "list" }),
    },
  ]);
  for (const item of commands) command(self, item);
  function Handler({
    item,
    session,
    conversation,
  }: { item: (typeof commands)[number] } & SessionPartProps) {
    useCommand(item, () => show({ session, conversation, action: item.action }));
    return null;
  }
  function Commands(props: SessionPartProps) {
    const agent = useSessionAgent(props.session, []);
    return agent.kind === "ready" && agent.held.can.configure
      ? commands.map((item) => <Handler key={item.id} item={item} {...props} />)
      : null;
  }
  composerPart(self, {
    slot: "below",
    part: wt.id("commands"),
    component: ({ where }) =>
      where.session && where.conversation ? (
        <>
          <Commands session={where.session} conversation={where.conversation} />
          <OpenChanges session={where.session} />
        </>
      ) : where.session ? null : (
        <StartWorktree key={where.workspace} workspace={where.workspace} />
      ),
  });
});

function Panel({ target, close }: { target: Target; close: () => void }) {
  const { session, conversation } = target;
  const [action, setAction] = useState(target.action);
  const [branch, setBranch] = useState("");
  const [clean, setClean] = useState(false);
  const [preserve, setPreserve] = useState(false);
  const [archive, setArchive] = useState(false);
  const [strategy, setStrategy] = useState<NonNullable<Request["strategy"]>>("staged");
  const [listing, setListing] = useState<Static<typeof Result>>();
  const [done, setDone] = useState<Static<typeof Result>>();
  const held = useHeld(Worktrees, { session }, []);
  const service = held.kind === "ready" ? held.held.plain : undefined;
  const place = useWorkspace(session, ["info"]);
  const info = place.kind === "ready" ? place.held.data.info : undefined;
  const parent = useWorkspace(info?.parent ?? undefined, []);
  const move = parent.kind === "ready" ? parent.held.can.move : undefined;
  const { run, pending, error } = useAction();
  useEffect(() => {
    if (!service) return;
    void run((ctx) => service.run({ action: "list", conversation }, ctx)).then((result) => {
      if (result.kind === "done") setListing(result.value);
    });
  }, [service, run, conversation]);
  const needsBranch = action === "fork" || action === "checkout" || action === "rebranch";
  const finish = action === "remove" && archive;
  async function submit() {
    if (!service || !listing || pending || (finish && !move)) return;
    const result = await run((ctx) =>
      service.run(
        {
          action,
          conversation,
          expected: listing.folder,
          ...(needsBranch ? { branch: branch.trim() } : {}),
          clean,
          preserve,
          strategy,
        },
        ctx,
      ),
    );
    if (result.kind !== "done") return;
    setDone(result.value);
    if (finish && move) {
      const archived = await run((ctx) =>
        move.archiveWorkspace({ workspace: session, archived: true }, ctx),
      );
      if (archived.kind === "done") close();
    }
  }
  const problem =
    error ??
    (held.kind === "failed"
      ? held.error
      : held.kind === "unavailable" && !done
        ? "You need Configure access to this session."
        : undefined);
  return (
    <SheetFrame title={action === "list" ? "Worktrees" : titles[action]} onClose={close}>
      <div style={{ display: "grid", gap: 16, padding: 20, minWidth: 0, overflowWrap: "anywhere" }}>
        <RowNote Icon={CallSplitIcon}>
          {info?.name} · {done?.folder ?? listing?.folder ?? "Reading worktrees…"}
        </RowNote>
        {problem && <div role="alert">{problem}</div>}
        {(listing || done) && (
          <pre style={{ margin: 0, overflowX: "auto", fontSize: 13, lineHeight: 1.6 }}>
            {(done ?? listing)?.output.trim()}
          </pre>
        )}
        {done ? (
          <RowList>
            <ActionRow label="Done" onChoose={close} />
          </RowList>
        ) : (
          listing &&
          (action === "list" ? (
            <RowList>
              {actions.slice(1).map((key) => (
                <ActionRow
                  key={key}
                  label={`${titles[key]}…`}
                  onChoose={() => setAction(key)}
                  danger={key === "remove"}
                />
              ))}
            </RowList>
          ) : (
            <>
              <RowList>
                {needsBranch && (
                  <InputRow
                    autoFocus
                    label={action === "checkout" ? "Existing branch" : "New branch"}
                    value={branch}
                    onChange={setBranch}
                    onSubmit={action === "rebranch" ? undefined : submit}
                  />
                )}
                {action === "fork" && (
                  <CheckRow
                    label="Start clean"
                    description="Skip local changes when forking."
                    checked={clean}
                    onChange={setClean}
                  />
                )}
                {action === "merge" && (
                  <PickRow
                    label="Merge into parent"
                    options={[
                      { value: "staged", label: "Staged" },
                      { value: "squash", label: "Squash" },
                      { value: "rebase", label: "Rebase" },
                    ]}
                    value={strategy}
                    onPick={setStrategy}
                  />
                )}
                {action === "remove" && (
                  <CheckRow label="Keep the branch" checked={preserve} onChange={setPreserve} />
                )}
                {action === "remove" && move && (
                  <CheckRow
                    label="Archive session after removal"
                    checked={archive}
                    onChange={setArchive}
                  />
                )}
              </RowList>
              <RowNote>
                {action === "remove"
                  ? `Delete this worktree${preserve ? "" : " and its branch"}. Unmerged commits may be lost.`
                  : action === "merge"
                    ? "Move to the parent and delete this worktree and branch after merging."
                    : action === "rebranch"
                      ? "Replace the landed branch in this folder. Local edits follow the new branch."
                      : "This conversation will move to the worktree."}
              </RowNote>
              <RowList>
                <ActionRow
                  label={
                    pending
                      ? "Working…"
                      : finish
                        ? "Remove worktree and archive session"
                        : titles[action]
                  }
                  disabled={pending || (needsBranch && !branch.trim()) || (finish && !move)}
                  danger={action === "remove"}
                  onChoose={submit}
                />
              </RowList>
            </>
          ))
        )}
      </div>
    </SheetFrame>
  );
}
