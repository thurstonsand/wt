# Changelog

## [Unreleased]

## [2.0.1] - 2026-12-28

### Fixed

- `go install` can install 2.x again, from a new path: `go install github.com/thurstonsand/wt/v2@latest`. The old path stays on 1.19.0

## [2.0.0] - 2026-12-28

### Added

- `wt` works on Windows. Add `git wt shell powershell | Out-String | Invoke-Expression` to your PowerShell `$PROFILE`, or use the bash integration in Git Bash
- Commands that take a worktree name also accept its path

### Changed

- **Breaking:** `fork`, `checkout`, `merge`, `rm` and `rebranch` print only the directory to work in next on stdout, and their messages on stderr, so `cd "$(git wt fork my-feature)"` works in any shell. File descriptor 3 is gone. Restart open shells after updating
- **Breaking:** The Pi, Pi Roam and Claude Code plugins run `git wt`. Update them together with `wt`. After `go install`, also link or copy `wt` as `git-wt`
- `@thurstonsand/pi-wt` now appears in npm searches for `pi-roam-plugin`

### Fixed

- On Windows, `wt merge` and `wt rm` work from inside the worktree they delete, and `/wt rebranch` in Pi can rename the one it runs in

## [1.19.0] - 2026-12-22

### Added

- The Pi Roam plugin now ships in the npm package. Install it with `pi-roam plugin install npm:@thurstonsand/pi-wt`. If you ran it from a checkout, remove that folder source from Roam: the plugin moved from `plugins/roam` to `plugins/pi`.

## [1.18.0] - 2026-12-22

### Added

- The Pi Roam plugin lets you start a session in a new worktree and merge it back from the Changes pane. You and your agent can list, fork, check out, merge, remove and rebranch worktrees. You can archive the session when you remove its worktree.
- The pi extension refuses to remove, merge or rebranch a worktree another running pi-wt session uses. Merge checks the destination too.

## [1.17.0] - 2026-11-22

### Changed

- Building wt from source, including `go install github.com/thurstonsand/wt@latest`, now needs Go 1.26 or newer, up from Go 1.25.12. Older Go downloads 1.26 on its own unless `GOTOOLCHAIN=local` is set. This lets wt take the current Bubble Tea, Lip Gloss, `golang.org/x/sync`, and `golang.org/x/sys` releases. Homebrew and release-archive installs are unaffected.

## [1.16.1] - 2026-11-02

### Added

- The `@thurstonsand/pi-wt` package now ships this changelog, so Pi 1.5 and later show what changed under "Extension Updates" on the first launch after an update.

### Changed

- `@thurstonsand/pi-wt` now installs on Node 24 and anything newer without an engine warning. It used to warn from Node 26 on.

## [1.16.0] - 2026-10-16

### Added

- Every release archive and the Homebrew cask now also install the binary as `git-wt`, so `git wt <command>` works wherever `wt <command>` does. Use `git wt -h` for help, since git claims `--help`.

### Fixed

- On Windows, the `@thurstonsand/pi-wt` extension now calls `git-wt` instead of `wt`, so loading it no longer pops Windows Terminal's blocking help dialog when Windows Terminal's `wt.exe` alias is first on `PATH`. Windows remains unsupported and untested; see the README.

## [1.15.3] - 2026-10-16

### Fixed

- The "Switched session to …" notice from the `@thurstonsand/pi-wt` extension now follows pi's `outputPad` setting, so it lines up with the rest of the transcript instead of sitting at the left edge.

## [1.15.2] - 2026-10-13

### Fixed

- `/wt rebranch` with the `@thurstonsand/pi-wt` extension no longer leaves pi unable to start subprocesses on Bun-based installs, which showed up as `ENOENT: no such file or directory, posix_spawn` errors from other extensions after the worktree was renamed.
- Moving a live session out of a directory that was renamed or deleted now loads the destination's shell environment instead of warning that it could not be loaded. Applies to `/mv` and every relocating `/wt` command.

## [1.15.1] - 2026-10-06

### Changed

- The `@thurstonsand/pi-wt` extension now accepts whichever pi is hosting it instead of requiring pi 0.80.6 or later, so installing it next to a pi prerelease or an older pi no longer reports an unmet peer dependency. It is verified against pi 1.0.

## [1.15.0] - 2026-08-10

### Added

- The `@thurstonsand/pi-wt` extension now ships a `wt` skill, so the agent knows the worktree workflows and hands operations that relocate the session back to you as `/wt` or `/mv` commands instead of running them in a shell. Turn it off from `pi config` if you only want `/mv`.

## [1.14.1] - 2026-08-05

### Fixed

- Moving a live session with the `@thurstonsand/pi-wt` extension no longer suspends pi in the background with `zsh: suspended (tty input)`. The environment probe now runs without a controlling terminal, so it cannot take the terminal away from pi.

## [1.14.0] - 2026-08-04

### Added

- Moving a live session with the `@thurstonsand/pi-wt` extension now reconciles its environment with the destination, so direnv variables, mise tools, and `PATH` match the new directory instead of staying stale until pi is relaunched. Applies to `/mv` and every relocating `/wt` command.

## [1.13.2] - 2026-07-24

### Fixed

- `wt merge --staged` now preserves staged, unstaged, and untracked source changes before removing the worktree.
- Squash and rebase refuse dirty sources unless forced, while preserving dirty target state automatically.

## [1.13.1] - 2026-07-21

### Fixed

- `@thurstonsand/pi-wt` extension no longer crashes pi while typing a `/wt` command on Bun-based installs.

## [1.13.0] - 2026-07-18

### Added

- The `@thurstonsand/pi-wt` extension can move a live session to any directory with `/mv`, preserving its conversation and ID without requiring `wt`; `/wt` commands remain available when `wt` is installed.

## [1.12.0] - 2026-07-17

### Added

- The `@thurstonsand/pi-wt` extension now moves live pi sessions with worktrees through `/wt fork`, `checkout`/`co`, `rm`, `merge`, and `rebranch`.
- Signed and notarized release binaries are available through GitHub Releases and Homebrew.
- `wt rebranch --move` renames a re-seated worktree directory to match its new branch.

### Changed

- `wt checkout` now returns an existing worktree for the requested branch, allowing session migration to recover after a worktree was created successfully but its session copy failed.

## [1.11.0] - 2026-07-15

### Changed

- `wt prune` now flags landed branches — pushed, merged, and deleted on
  the remote — as prunable, not only branches carrying parent metadata.
  `wt checkout` now records a parent branch, so branches you check out
  become visible to prune later.
- Shell completion offers branch names instead of sanitized folder
  names, so candidates match the branch you actually work with (slash
  branches, or a worktree re-seated by `wt rebranch`).

### Fixed

- Forking or checking out from inside a worktree now places the new
  worktree under the correct repository folder, instead of re-nesting it
  under the current worktree's name.
