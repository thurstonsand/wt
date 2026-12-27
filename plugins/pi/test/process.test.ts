import { chmod, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkWorktrees } from "../extensions/wt/core.ts";
import { execWt, isWtInstalled } from "../extensions/wt/process.ts";

const originalPath = process.env.PATH;

afterEach(() => {
  process.env.PATH = originalPath;
});

async function onlyGitOnPath(script: string): Promise<string> {
  const bin = await mkdtemp(join(tmpdir(), "pi-wt-bin-"));
  const git = join(bin, "git");
  await writeFile(git, `#!/bin/sh\n${script}\n`);
  await chmod(git, 0o755);
  process.env.PATH = bin;
  return bin;
}

describe("wt process", () => {
  it("runs wt through git and keeps its streams apart", async () => {
    const bin = await onlyGitOnPath(
      'printf "/destination/%s-%s\\n" "$1" "$2"\nprintf "message\\n" >&2\nexit 7',
    );

    await expect(execWt(["fork"], bin)).resolves.toEqual({
      stdout: "/destination/wt-fork\n",
      stderr: "message\n",
      code: 7,
    });
  });

  it("detects whether git has a wt command", async () => {
    await onlyGitOnPath("exit 0");
    await expect(isWtInstalled()).resolves.toBe(true);
    await onlyGitOnPath("exit 1");
    await expect(isWtInstalled()).resolves.toBe(false);
  });
});

describe("open sessions", () => {
  it("matches Windows folders however each tool spells them", async () => {
    const remove = (folder: string) =>
      checkWorktrees("rm", [folder], async () => ({
        stdout: "C:/Users/me/.wt/worktrees/app/plum\n",
        stderr: "",
      }));

    await expect(remove("c:\\Users\\me\\.wt\\worktrees\\app\\plum\\src")).rejects.toThrow(
      "Another open session",
    );
    await expect(remove("C:\\Users\\me\\.wt\\worktrees\\app\\plum-other")).resolves.toBeUndefined();
  });
});
