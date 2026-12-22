import {
  checkWorktrees,
  outbound,
  prepareRemoval,
} from "@thurstonsand/pi-wt/extensions/wt/core.ts";
import type { Request, State } from "./contract.ts";

type Exec = (argv: string[], cwd: string) => Promise<{ stdout: string; stderr: string }>;

// One round trip even on SSH. Read the recorded wt parent independently of Roam's diff base.
export async function inspect(folder: string, exec: Exec): Promise<State> {
  const { stdout } = await exec(
    [
      "sh",
      "-ec",
      `
    current=$(git branch --show-current)
    parent=$(git config --get "branch.$current.wt-parent" || test $? = 1)
    ahead=0
    if test -n "$parent" && git show-ref --verify --quiet "refs/heads/$parent"; then
      ahead=$(git rev-list --count "refs/heads/$parent..HEAD")
    fi
    upstream=$(git for-each-ref --format='%(upstream)' "refs/heads/$current")
    landed=no
    if test -n "$upstream" && ! git show-ref --verify --quiet "$upstream"; then landed=yes; fi
    root=$(git rev-parse --absolute-git-dir)
    common=$(git rev-parse --path-format=absolute --git-common-dir)
    printf '%s\\n' "$current" "$parent" "$ahead" "$landed" "$root" "$common"
    git status --porcelain -z
  `,
    ],
    folder,
  );
  const [current, parent, ahead, landed, root, common, ...files] = stdout.split("\n");
  const paths = files.join("\n").split("\0");
  let dirty = 0;
  for (let i = 0; i < paths.length - 1; i++) {
    dirty++;
    if (/^[RC]|^.[RC]/.test(paths[i])) i++;
  }
  return {
    current,
    parent,
    ahead: Number(ahead),
    landed: landed === "yes",
    root: root === common,
    dirty,
  };
}

function runner(exec: Exec) {
  // pi-env carries two streams. Append fd 3 to stdout after a NUL, impossible in a path.
  return async (args: string[], cwd: string) => {
    const script = `exec 4>&1; dest=$(wt "$@" 3>&1 1>&4) || exit $?; printf '\\0%s' "$dest"`;
    const { stdout, stderr } = await exec(["sh", "-c", script, "wt", ...args], cwd);
    const split = stdout.lastIndexOf("\0");
    if (split < 0) throw new Error("Missing wt output separator");
    return { stdout: stdout.slice(0, split), stderr, cd: stdout.slice(split + 1) };
  };
}

export function openTree(
  exec: Exec,
  folder: string,
  action: "fork" | "checkout",
  branch: string | undefined,
  clean: boolean,
) {
  if (action === "checkout" && !branch) throw new Error("Enter a branch name");
  return outbound(runner(exec), folder, action, [
    ...(action === "fork" ? [clean ? "--clean" : "--no-clean"] : []),
    "--",
    ...(branch ? [branch] : []),
  ]);
}

export async function runWt(
  request: Request,
  folder: string,
  exec: Exec,
  move: (destination: string) => Promise<void>,
  otherFolders: () => Promise<string[]>,
) {
  const { action, branch } = request;
  if (request.expected !== undefined && request.expected !== folder)
    throw new Error("Session moved. Reopen Worktrees.");
  if (action === "list") return { folder, output: (await exec(["wt", "list"], folder)).stdout };
  if (action === "inspect") return { folder, output: "", state: await inspect(folder, exec) };
  if (request.expectedBranch !== undefined) {
    const state = await inspect(folder, exec);
    if (state.current !== request.expectedBranch || state.parent !== request.expectedParent)
      throw new Error("Branch or parent changed. Reopen the action.");
  }
  if (action === "fork" || action === "checkout") {
    const { result, destination } = await openTree(exec, folder, action, branch, !!request.clean);
    if (request.move !== false) await move(destination);
    return {
      folder: request.move === false ? folder : destination,
      output: [result.stdout, result.stderr, request.move === false ? destination : ""]
        .join("\n")
        .trim(),
    };
  }
  const command = action === "remove" ? "rm" : action;
  const wt = runner(exec);
  const args: string[] = [];
  if (action === "merge") args.push(`--${request.strategy ?? "staged"}`);
  if (action === "remove" && request.preserve) args.push("--preserve-branch");
  if (action === "rebranch") {
    if (!branch) throw new Error("Enter a branch name");
    args.push("--", branch);
  }
  await checkWorktrees(command, await otherFolders(), async (argv) =>
    (await exec(argv, folder)).stdout.replace(/\n$/, ""),
  );
  if (command === "rebranch")
    return { folder, output: (await wt([command, ...args], folder)).stdout };
  const removal = await prepareRemoval(wt, folder, command, args);
  const destination = removal.destination();
  await move(destination);
  const result = await removal.finish();
  return {
    folder: destination,
    output: [
      action === "merge" ? `Merged into ${destination}` : "",
      removal.result.stderr,
      result.stdout,
      result.stderr,
    ]
      .join("\n")
      .trim(),
  };
}
