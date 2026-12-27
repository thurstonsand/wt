type Result = { stdout: string; stderr: string };
type Run<T extends Result> = (args: string[], cwd: string) => Promise<T>;

export function injectFlag(args: string[], flag: string): string[] {
  const separator = args.indexOf("--");
  const options = separator < 0 ? args : args.slice(0, separator);
  const positionals = separator < 0 ? [] : args.slice(separator);
  const filtered = options.filter(
    (argument) => argument !== flag && !argument.startsWith(`${flag}=`),
  );
  return [...filtered, flag, ...positionals];
}

// Drop only the newline a command adds, since a path can end in a space.
function withoutNewline({ stdout }: Result): string {
  return stdout.replace(/\n$/, "");
}

// wt prints the directory to work in alone on stdout.
export function destinationOf(command: string, result: Result): string {
  const path = withoutNewline(result);
  if (!path || path.includes("\n")) throw new Error(`wt ${command} did not report a destination`);
  return path;
}

// Git, wt and Roam spell one Windows path differently, and a Roam server compares
// another machine's paths, so go by the path and not by this platform.
function comparable(path: string): string {
  return /^[a-z]:[\\/]/i.test(path) ? path.replaceAll("\\", "/").toLowerCase() : path;
}

export async function checkWorktrees(
  command: "merge" | "rebranch" | "rm",
  folders: string[],
  exec: (argv: string[]) => Promise<Result>,
  name?: string,
  base?: string,
) {
  if (!folders.length) return;
  function check(path: string) {
    if (!path) throw new Error("Worktree path unavailable");
    const tree = comparable(path);
    if (folders.map(comparable).some((folder) => folder === tree || folder.startsWith(`${tree}/`)))
      throw new Error(`Another open session uses ${path}. Move or close it first.`);
  }
  const read = async (argv: string[]) => withoutNewline(await exec(argv));
  const source = await read(
    name ? ["git", "wt", "path", "--", name] : ["git", "rev-parse", "--show-toplevel"],
  );
  check(source);
  if (command !== "merge") return;
  if (!base) {
    const current = await read(["git", "-C", source, "branch", "--show-current"]);
    base = await read(["git", "config", "--get", `branch.${current}.wt-parent`]);
  }
  check(await read(["git", "for-each-ref", "--format=%(worktreepath)", `refs/heads/${base}`]));
}

export async function outbound<T extends Result>(
  run: Run<T>,
  cwd: string,
  command: "fork" | "checkout" | "co",
  args: string[],
) {
  const result = await run([command, ...args], cwd);
  return { result, destination: destinationOf(command, result) };
}

export async function prepareRemoval<T extends Result>(
  run: Run<T>,
  cwd: string,
  command: "merge" | "rm",
  args: string[],
) {
  const flag = command === "merge" ? "--defer-removal" : "--validate-only";
  const result = await run([command, ...injectFlag(args, flag)], cwd);
  const [sourcePath, destination] = withoutNewline(result).split("\n");
  if (!sourcePath) throw new Error(`wt ${command} did not report the source worktree`);
  // A staged merge copies dirty state to the parent but leaves it in the source too.
  const cleanup =
    command === "rm"
      ? args.filter((argument) => argument.startsWith("-") && argument !== "--")
      : args.includes("--rebase") || args.includes("--squash")
        ? []
        : ["--force"];
  return {
    result,
    sourcePath,
    destination() {
      if (!destination) throw new Error("wt did not report a landing worktree");
      return destination;
    },
    // Windows cannot delete a directory that a process works in.
    finish: () => run(["rm", ...cleanup, "--", sourcePath], destination ?? cwd),
  };
}
