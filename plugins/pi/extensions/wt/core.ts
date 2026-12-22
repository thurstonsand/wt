type Result = { stdout: string; stderr: string; cd?: string };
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

export async function checkWorktrees(
  command: "merge" | "rebranch" | "rm",
  folders: string[],
  exec: (argv: string[]) => Promise<string>,
  name?: string,
  base?: string,
) {
  if (!folders.length) return;
  function check(path: string) {
    if (!path) throw new Error("Worktree path unavailable");
    if (folders.some((folder) => folder === path || folder.startsWith(`${path}/`)))
      throw new Error(`Another open session uses ${path}. Move or close it first.`);
  }
  const source = await exec(
    name ? ["wt", "path", "--", name] : ["git", "rev-parse", "--show-toplevel"],
  );
  check(source);
  if (command !== "merge") return;
  if (!base) {
    const current = await exec(["git", "-C", source, "branch", "--show-current"]);
    base = await exec(["git", "config", "--get", `branch.${current}.wt-parent`]);
  }
  check(await exec(["git", "for-each-ref", "--format=%(worktreepath)", `refs/heads/${base}`]));
}

export async function outbound<T extends Result>(
  run: Run<T>,
  cwd: string,
  command: "fork" | "checkout" | "co",
  args: string[],
) {
  const result = await run([command, ...args], cwd);
  if (!result.cd) throw new Error(`wt ${command} did not report a destination`);
  return { result, destination: result.cd };
}

export async function prepareRemoval<T extends Result>(
  run: Run<T>,
  cwd: string,
  command: "merge" | "rm",
  args: string[],
) {
  const flag = command === "merge" ? "--defer-removal" : "--validate-only";
  const result = await run([command, ...injectFlag(args, flag)], cwd);
  const sourcePath = result.stdout.replace(/\r?\n$/, "");
  if (!sourcePath) throw new Error(`wt ${command} did not report the source worktree`);
  // A staged merge copies dirty state to the parent but leaves it in the source too.
  const cleanup =
    command === "rm"
      ? args
      : args.includes("--rebase") || args.includes("--squash")
        ? []
        : ["--force"];
  return {
    result,
    sourcePath,
    destination() {
      if (!result.cd) throw new Error("wt did not report a landing worktree");
      return result.cd;
    },
    finish: () => run(["rm", ...cleanup], sourcePath),
  };
}
