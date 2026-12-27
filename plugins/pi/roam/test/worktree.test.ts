import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve, sep } from "node:path";
import { type TestContext, test } from "node:test";
import type { Request } from "../contract.ts";
import { runWt } from "../worktree.ts";

function repository(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "roam wt "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = {
    ...process.env,
    WT_HOME: join(root, "wt"),
    PATH: `${resolve(import.meta.dirname, "../../../../bin")}${delimiter}${process.env.PATH}`,
  };
  const repo = join(root, "orchard").replaceAll(sep, "/");
  function git(...args: string[]) {
    return execFileSync("git", args, { cwd: repo, env, encoding: "utf8" }).trim();
  }
  execFileSync("git", ["init", "-q", "-b", "main", repo]);
  git("config", "user.name", "Test");
  git("config", "user.email", "test@example.org");
  git("config", "commit.gpgsign", "false");
  git("commit", "-q", "--allow-empty", "-m", "seed");
  let folder = repo;
  function run(
    request: Request,
    others: string[] = [],
    move = async (path: string) => {
      folder = path;
    },
  ) {
    return runWt(
      request,
      folder,
      async ([binary, ...args], cwd) => ({
        stdout: execFileSync(binary, args, { cwd, env, encoding: "utf8", stdio: "pipe" }),
        stderr: "",
      }),
      move,
      async () => others,
    );
  }
  return { repo, git, run, here: () => folder };
}

test("fork, stay, then check out and merge staged and unstaged changes", async (t) => {
  const { repo, git, run, here } = repository(t);
  await run({ action: "fork", branch: "plum", move: false });
  assert.equal(here(), repo);
  assert.match((await run({ action: "list" })).output, /plum/);
  await run({ action: "checkout", branch: "plum" });
  const tree = here();
  assert.notEqual(tree, repo);
  writeFileSync(join(tree, "fruit"), "apple");
  git("-C", tree, "add", "fruit");
  writeFileSync(join(tree, "fruit"), "pear");
  await assert.rejects(run({ action: "merge" }, [repo]), /Another open session/);
  assert.equal(git("status", "--short"), "");
  await run({ action: "merge" }, [`${tree}-other`]);
  assert.equal(here(), repo);
  assert.equal(git("show", ":fruit"), "apple");
  assert.equal(readFileSync(join(repo, "fruit"), "utf8"), "pear");
  assert.equal(existsSync(tree), false);
});

test("a nested session or a failed location change leaves the source intact", async (t) => {
  const { run, here, git, repo } = repository(t);
  await run({ action: "fork", branch: "pear" });
  const tree = here();
  for (const request of [
    { action: "remove" },
    { action: "merge" },
    { action: "rebranch", branch: "next" },
  ] as const) {
    await assert.rejects(run(request, [join(tree, "src")]), /Another open session/);
  }
  await assert.rejects(
    run({ action: "remove" }, [], async () => {
      throw new Error("move refused");
    }),
    /move refused/,
  );
  assert.equal(git("-C", tree, "branch", "--show-current"), "pear");
  await run({ action: "remove", preserve: true });
  assert.equal(here(), repo);
  assert.equal(existsSync(tree), false);
  assert.equal(git("branch", "--list", "pear"), "pear");
});

test("an automatic nested fork merges into its actual parent, never a stale target", async (t) => {
  const { run, here, git } = repository(t);
  await run({ action: "fork", branch: "menu" });
  const parent = here();
  await run({ action: "fork" });
  const branch = git("-C", here(), "branch", "--show-current");
  writeFileSync(join(here(), "menu"), "fig");
  const info = await run({ action: "inspect" });
  assert.deepEqual(info.state, {
    current: branch,
    parent: "menu",
    ahead: 0,
    dirty: 1,
    landed: false,
    root: false,
  });
  await assert.rejects(
    run({ action: "merge", expectedBranch: branch, expectedParent: "main" }),
    /parent changed/,
  );
  await run({ action: "merge", expectedBranch: branch, expectedParent: "menu" });
  assert.equal(here(), parent);
  assert.equal(readFileSync(join(parent, "menu"), "utf8"), "fig");
  assert.equal(git("status", "--short"), "");
});

test("rebranch keeps the landed directory and carries local edits", async (t) => {
  const { repo, git, run, here } = repository(t);
  const origin = join(repo, "..", "origin.git");
  git("clone", "-q", "--bare", repo, origin);
  git("remote", "add", "origin", origin);
  git("fetch", "-q", "origin");
  git("remote", "set-head", "origin", "main");
  await run({ action: "fork", branch: "landed" });
  const tree = here();
  git("push", "-qu", "origin", "landed");
  git("--git-dir", origin, "update-ref", "-d", "refs/heads/landed");
  writeFileSync(join(tree, "fruit"), "plum");
  await run({ action: "rebranch", branch: "next" });
  assert.equal(here(), tree);
  assert.equal(git("-C", tree, "branch", "--show-current"), "next");
  assert.equal(readFileSync(join(tree, "fruit"), "utf8"), "plum");
});
