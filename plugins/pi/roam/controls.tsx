import { type SessionId, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
  CallSplitIcon,
  useAction,
  useHeld,
  useLinks,
  useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import {
  type ConversationPickerProps,
  LocationPicker,
  useConversationLocation,
  useNearestDefaults,
  usePaneConversations,
} from "@earendil-works/pi-roam/v1/web/sessions";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { ChangesPaneToken } from "@earendil-works/pi-roam/v1/web/vcs";
import { useEffect, useState } from "react";
import { Start, type State } from "./contract.ts";
import { WorktreeRow } from "./row.tsx";
import styles from "./worktrees.module.css";

const opening = new Set<SessionId>();
export function OpenChanges({ session }: { session: SessionId }) {
  const side = useSessionSide();
  useEffect(() => {
    if (side && opening.delete(session)) side.open(ChangesPaneToken, undefined, { focus: false });
  }, [side, session]);
  return null;
}

export function StartWorktree({ workspace }: { workspace: WorkspaceId }) {
  const [open, setOpen] = useState(false);
  const [branch, setBranch] = useState("");
  const [picked, setPicked] = useState<Location>();
  const nearest = useNearestDefaults(workspace);
  const preset = nearest.kind === "ready" ? nearest.defaults?.location : null;
  const from = picked ?? (preset?.kind === "folder" ? preset.location : null);
  const held = useHeld(Start, { workspace }, []);
  const place = useWorkspace(workspace, []);
  const make = place.kind === "ready" ? place.held.can.make : undefined;
  const links = useLinks();
  const { run, pending, error } = useAction();
  const service = held.kind === "ready" ? held.held.plain : undefined;
  const [state, setState] = useState<State>();
  const [created, setCreated] = useState<Location>();
  const { run: read, error: readError } = useAction();
  useEffect(() => {
    setState(undefined);
    if (!service || !from || !open) return;
    let active = true;
    void read((ctx) => service.inspect(from, ctx)).then((result) => {
      if (active && result.kind === "done") setState(result.value);
    });
    return () => {
      active = false;
    };
  }, [from, open, service, read]);
  if (!make || !service) return null;
  async function submit() {
    if (!make || !service || !from || pending || !state) return;
    const result = await run(async (ctx) => {
      const location =
        created ??
        (await service.fork({ location: from, branch: branch.trim() || undefined }, ctx));
      setCreated(location);
      return make.makeWorkspace(
        {
          kind: SessionWorkspace.name,
          name: branch.trim() || "New session",
          input: { location: { kind: "folder", location }, nameFromFirstMessage: true },
        },
        ctx,
      );
    });
    if (result.kind === "done") {
      const session = sessionOf(result.value.workspace);
      opening.add(session);
      links.open({ kind: "workspace", workspace: session });
    }
  }
  return (
    <div className={styles.start}>
      <button
        type="button"
        disabled={pending}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={styles.chip}
      >
        <CallSplitIcon />
        Start in a new worktree…
      </button>
      {open && (
        <div className={styles.card}>
          <strong>New session in a new worktree</strong>
          <div className={styles.line}>
            From{" "}
            <LocationPicker
              workspace={workspace}
              value={from}
              onChange={pending || created ? undefined : setPicked}
              look="pill"
            />
            <code>{state?.current}</code>
          </div>
          <input
            className={styles.field}
            disabled={pending || !!created}
            aria-label="New branch"
            placeholder="Branch name (optional)"
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void submit();
              }
            }}
          />
          <div>
            {created
              ? `Forked to ${created.folder}`
              : !from
                ? "Choose a Git repository above."
                : (readError ??
                  (!state
                    ? "Reading repository…"
                    : `${branch.trim() || "An automatic branch name"} from ${state.current}. ${state.dirty ? "Includes local edits." : "Starts clean."}`))}
          </div>
          <div>Opens an empty session. Your draft stays here.</div>
          {error && <div role="alert">{error}</div>}
          <div className={styles.line}>
            <button
              type="button"
              className={styles.primary}
              disabled={!state || pending}
              onClick={submit}
            >
              {pending ? "Opening…" : created ? "Open session" : "Fork and open session"}
            </button>
            <button
              type="button"
              className={styles.quiet}
              disabled={pending}
              onClick={() => {
                setCreated(undefined);
                setOpen(false);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function PanePicker({ session, value, onPick }: ConversationPickerProps) {
  const listed = usePaneConversations(session);
  const where = useConversationLocation(session, value);
  const rows =
    listed.kind === "ready"
      ? listed.conversations.map((row) => ({
          key: row.conversation,
          label: row.kind === "main" ? "Main conversation" : row.name,
        }))
      : [];
  if (rows.length && !rows.some((row) => row.key === value))
    rows.push({ key: value, label: value });
  const at = where.kind === "ready" ? where.chosen : null;
  return (
    <>
      {at && (
        <WorktreeRow
          key={`${session}:${value}:${at.machine}:${at.folder}`}
          session={session}
          conversation={value}
          folder={at.folder}
        />
      )}
      {rows.length > 1 && (
        <select
          aria-label="Conversation"
          value={value}
          onChange={(e) => onPick(e.target.value as typeof value)}
        >
          {rows.map((row) => (
            <option key={row.key} value={row.key}>
              {row.label}
            </option>
          ))}
        </select>
      )}
    </>
  );
}
