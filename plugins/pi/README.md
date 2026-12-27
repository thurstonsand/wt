# pi-wt

Session mobility for [pi](https://github.com/earendil-works/pi-mono), with built-in support for additionally managing [`wt`](https://github.com/thurstonsand/wt) worktrees.

## Install

```bash
pi install npm:@thurstonsand/pi-wt
```

Use the `/mv` command out of the box, and install [wt](../../README.md) to gain access to the additional `/wt` command. The extension runs it as `git wt`.

## Usage

Move the live session to any existing directory:

```text
/mv <dir>
```

The session continues immediately in the new folder with any env vars pre-loaded.

Move the session as part of a `wt` worktree operation:

```text
/wt fork [name] [flags]
/wt checkout <branch> [flags]
/wt co <branch> [flags]
/wt rm [-f] [name]
/wt merge [name] [flags]
/wt rebranch <branch> [flags]
```

`/wt rm`, `/wt merge` and `/wt rebranch` refuse to change a worktree another live pi-wt process uses, including from a subdirectory. Merge checks the parent too. On Windows, `/wt rebranch` can't rename the directory while another program, such as an editor's terminal or a dev server, works in it. It then switches to the new branch and reports the error. Each process records its folder under `wt-open` in the Pi agent directory until the session closes. Saved sessions don't block cleanup.

## Skill

The package ships the `wt` skill teaching the agent the worktree workflows and when to hand an operation back to you as a `/wt` or `/mv` command. Disable it from `pi config` if you only want `/mv`.

## Development

```bash
npm run check
pi -e ./extensions/wt.ts
```
