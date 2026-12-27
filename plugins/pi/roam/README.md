# Worktrees

Install `wt`, Git and a POSIX shell on each machine where you run sessions. `git wt --version` has to work there, and on Windows `sh` from Git for Windows has to be on the agent's `PATH`. With [Pi Roam](https://pi.dev/roam) running, install the plugin:

```sh
pi-roam plugin install npm:@thurstonsand/pi-wt
```

It comes in the same package as the [pi extension](../README.md), from 1.19.0. Roam checks npm for updates daily and offers them on its Plugins page.

### Roam from the pi.dev installer

If you installed Roam with the pi.dev installer, that command fails with "npm isn't available to this Pi", because those builds include no npm. Install the package with your own npm, then give Roam its folder:

```sh
npm install --prefix ~/.pi/roam-plugins @thurstonsand/pi-wt
pi-roam plugin install ~/.pi/roam-plugins/node_modules/@thurstonsand/pi-wt
```

Keep the folder in place. To update, run `npm install --prefix ~/.pi/roam-plugins @thurstonsand/pi-wt@latest`, then restart Roam with `pi-roam restart`.

### From a checkout

To work on it, install the package's folder from a checkout. Run `pi-roam apply` after each edit:

```sh
npm --prefix plugins/pi ci --ignore-scripts
pi-roam plugin install "$PWD/plugins/pi"
```

`mise run check` type-checks the plugin and `mise run test` runs its Git integration tests against `bin/git-wt`.

## Start in a worktree

Choose **Start in a new worktree…** below the composer, pick the repository under **From** and optionally name the branch. **Fork and open session** copies local edits and opens an empty conversation with Changes beside it. Your draft stays on the start screen.

## Move a conversation

The row above Changes offers **Fork**, **Merge** or **Rebranch**. Open **⋯** for checkout, rebranch, removal or a refresh after editing outside Roam. The merge button names the parent recorded by `wt`. If you fork `fig-menu` from `autumn-menu`, you merge back into `autumn-menu` even when Roam shows a diff against `main`.

Roam shares its conversation picker between Changes and Files. The plugin replaces that picker, so the row appears in both panes and conflicts with other replacements for the same picker.

In a Coding session, press ⌘K (Ctrl+K on Linux) and search for `wt`, or open **Worktrees…** from the session's rail menu. You need permission to configure the session. Wait for the agent to finish before changing worktrees.

- **List worktrees** shows branches, parents and local changes. `*` marks the current worktree.
- **Fork worktree** creates a branch and copies local changes unless you select **Start clean**.
- **Check out branch** opens an existing branch in its own worktree.
- **Merge worktree** lands changes on the parent, moves the conversation there and deletes the source worktree and branch. The default applies commits without committing and preserves the staging of local edits. You can also squash or rebase a clean worktree into an unprotected parent.
- **Remove worktree** moves the conversation out before deleting the worktree and, unless you select **Keep the branch**, its branch. Unmerged commits can be lost.
- **Rebranch worktree** starts a new branch in the same directory after the old branch lands, carrying local edits forward.

Fork and checkout move the conversation by default. Changes follows the new folder, and the agent uses it on its next run. Another open session in the worktree or a subdirectory blocks merge, removal and rebranch. Merge also checks the parent worktree.

To finish a session, choose **Remove worktree** from the command palette or the rail's **Worktrees…** menu and select **Archive session after removal**. Roam's regular **Archive** leaves the worktree alone.

## Agent tools

The **Worktree tools** switches control `wt__worktrees__tools__list`, `fork`, `checkout`, `merge`, `remove` and `rebranch` (all with the same prefix). Fork and checkout accept `move: false` to leave the conversation where it is. Fork accepts `clean: true`, merge accepts `strategy` (`staged`, `squash` or `rebase`), and remove accepts `preserve: true` to keep the branch.
