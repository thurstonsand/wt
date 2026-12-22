import type { Context, SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { CallSplitIcon, useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect, useState } from "react";
import { type Request, type State, Worktrees } from "./contract.ts";
import styles from "./worktrees.module.css";

type Action = Exclude<Request["action"], "inspect" | "list">;
function summary({ current, parent, dirty, ahead, landed }: State) {
  if (landed) return `${current} · upstream gone`;
  const counts = [
    ahead && `${ahead} commit${ahead === 1 ? "" : "s"}`,
    dirty && `${dirty} uncommitted change${dirty === 1 ? "" : "s"}`,
  ]
    .filter(Boolean)
    .join(", ");
  return `${counts || current || "Detached HEAD"}${parent ? ` → ${parent}` : ""}`;
}

export function WorktreeRow({
  session,
  conversation,
  folder,
}: {
  session: SessionId;
  conversation: ConversationKey;
  folder: string;
}) {
  const held = useHeld(Worktrees, { session }, []);
  const service = held.kind === "ready" ? held.held.plain : undefined;
  const agent = useSessionAgent(session, ["conversations"]);
  const busy =
    agent.kind === "ready" &&
    agent.held.data.conversations.rows.some((row) => row.run.kind === "busy");
  const [state, setState] = useState<State>();
  const [menu, setMenu] = useState(false);
  const [action, setAction] = useState<Action>();
  const [revision, refresh] = useState(0);
  const { run: read } = useAction();
  useEffect(() => {
    if (!service || busy || action) return;
    let active = true;
    const load = () => {
      void read((ctx) =>
        service.run({ action: "inspect", conversation, expected: folder }, ctx),
      ).then((result) => {
        if (active) setState(result.kind === "done" ? result.value.state : undefined);
      });
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
    };
  }, [service, read, conversation, folder, busy, action, revision]);
  if (!service || !state) return null;
  const { current, parent, landed, root, dirty, ahead } = state;
  const merge = !root && parent && !landed && (dirty > 0 || ahead > 0);
  function choose(next?: Action) {
    setMenu(false);
    setAction(next);
  }
  return (
    <div className={styles.row}>
      {action ? (
        <Question
          action={action}
          state={state}
          close={() => choose()}
          submit={(request, ctx) =>
            service.run(
              {
                ...request,
                conversation,
                expected: folder,
                expectedBranch: current,
                expectedParent: parent,
              },
              ctx,
            )
          }
        />
      ) : (
        <>
          <div className={styles.line}>
            <CallSplitIcon />
            <span className={styles.summary}>{summary(state)}</span>
            {merge && (
              <button
                type="button"
                disabled={busy}
                className={styles.primary}
                onClick={() => choose("merge")}
              >
                Merge into {parent}…
              </button>
            )}
            {landed && !root && (
              <button
                type="button"
                disabled={busy}
                className={styles.primary}
                onClick={() => choose("rebranch")}
              >
                Rebranch…
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              className={merge || landed ? styles.quiet : styles.primary}
              onClick={() => choose("fork")}
            >
              Fork…
            </button>
            <button
              type="button"
              disabled={busy}
              className={styles.more}
              aria-label="Worktree actions"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              ⋯
            </button>
          </div>
          {menu && (
            <div className={styles.menu}>
              <button type="button" onClick={() => choose("checkout")}>
                Check out branch…
              </button>
              {!root && (
                <button type="button" onClick={() => choose("rebranch")}>
                  Rebranch…
                </button>
              )}
              {!root && (
                <button type="button" className={styles.negative} onClick={() => choose("remove")}>
                  Remove worktree…
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  refresh((n) => n + 1);
                  setMenu(false);
                }}
              >
                Refresh worktree
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Question({
  action,
  state,
  submit,
  close,
}: {
  action: Action;
  state: State;
  submit: (request: Request, ctx: Context) => Promise<unknown>;
  close: () => void;
}) {
  const { current, parent, dirty } = state;
  const [branch, setBranch] = useState("");
  const [clean, setClean] = useState(false);
  const [preserve, setPreserve] = useState(false);
  const [strategy, setStrategy] = useState<NonNullable<Request["strategy"]>>("staged");
  const { run, pending, error } = useAction();
  const title = {
    merge: `Merge ${current} into ${parent}`,
    fork: `Fork from ${current}`,
    checkout: "Check out branch",
    remove: `Remove ${current}`,
    rebranch: `Rebranch ${current}`,
  };
  const label = {
    merge: "Merge and remove worktree",
    fork: "Fork and move",
    checkout: "Check out and move",
    remove: "Remove worktree",
    rebranch: "Rebranch",
  };
  const mode = {
    staged: "Apply without committing. Keep local edits staged or unstaged as they are.",
    squash: "Combine commits into one commit.",
    rebase: "Rebase commits and fast-forward the parent.",
  };
  const note = {
    merge: `${mode[strategy]} Delete the worktree and branch ${current}. Move this conversation to ${parent}.`,
    fork: `${clean || !dirty ? "Start clean." : "Copy local edits."} Move this conversation to the new worktree.`,
    checkout: "Move this conversation to the selected branch’s worktree.",
    remove: `Move this conversation out and delete this worktree${preserve ? "." : " and its branch. Unmerged commits may be lost."}`,
    rebranch: "Replace the landed branch in this folder. Local edits follow the new branch.",
  };
  const name =
    action === "checkout"
      ? "Existing branch"
      : action === "fork"
        ? "New branch (optional)"
        : "New branch";
  return (
    <form
      className={styles.question}
      onSubmit={async (e) => {
        e.preventDefault();
        const result = await run((ctx) =>
          submit({ action, branch: branch.trim() || undefined, clean, preserve, strategy }, ctx),
        );
        if (result.kind === "done") close();
      }}
    >
      <div className={styles.line}>
        <strong>{title[action]}</strong>
        {action === "merge" && (
          <div className={styles.segment}>
            {(["staged", "squash", "rebase"] as const).map((value) => (
              <button
                key={value}
                type="button"
                disabled={pending || (!!dirty && value !== "staged")}
                aria-pressed={strategy === value}
                onClick={() => setStrategy(value)}
              >
                {value[0].toUpperCase() + value.slice(1)}
              </button>
            ))}
          </div>
        )}
      </div>
      {action !== "remove" && action !== "merge" && (
        <input
          disabled={pending}
          className={styles.field}
          placeholder={name}
          aria-label={name}
          value={branch}
          onChange={(e) => setBranch(e.target.value)}
        />
      )}
      {action === "fork" && (
        <label>
          <input
            type="checkbox"
            disabled={pending}
            checked={clean}
            onChange={(e) => setClean(e.target.checked)}
          />{" "}
          Start clean
        </label>
      )}
      {action === "remove" && (
        <label>
          <input
            type="checkbox"
            disabled={pending}
            checked={preserve}
            onChange={(e) => setPreserve(e.target.checked)}
          />{" "}
          Keep the branch
        </label>
      )}
      <div>{note[action]}</div>
      {error && <div role="alert">{error}</div>}
      <div className={styles.line}>
        <button
          type="submit"
          disabled={pending || ((action === "rebranch" || action === "checkout") && !branch.trim())}
          className={action === "remove" ? styles.danger : styles.primary}
        >
          {pending ? "Working…" : label[action]}
        </button>
        <button type="button" className={styles.quiet} disabled={pending} onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}
