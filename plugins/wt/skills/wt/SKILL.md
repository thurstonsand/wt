---
name: wt
description: Use when the user mentions worktrees or when switching between parallel tasks. Manages git worktrees for isolated development.
user-invocable: true
argument-hint: [fork|checkout|merge|list|prune]
---

# Git Worktree Helper (`wt`)

Use `wt` to manage isolated workspaces for parallel feature development.

Run it as `git wt`, which is the same on every system. A bare `wt` on Windows opens Windows Terminal. `fork`, `checkout`, `merge`, `rm` and `rebranch` print the directory to work in next, alone on stdout, and everything else on stderr. They don't move your shell, so `cd` there yourself. They print nothing when you should stay where you are.

## When to Use

- **Starting new feature work** that should be isolated from current changes
- **User mentions** worktrees, isolation, parallel work, or `wt` commands
- **Preserving dirty state** while switching to urgent work
- **Merging completed work** back to parent branch

## Core Workflows

### 1. Fork Current Work to New Worktree

When you need to isolate current work or start a new feature:

```bash
# Fork with current dirty state (staged/unstaged/untracked preserved)
git wt fork <name>

# Fork clean from HEAD
git wt fork --clean <name>

# Fork from different branch (always clean)
git wt fork -b <branch> <name>

# Copy an extra include pattern this run (repeatable)
git wt fork --with <pattern> <name>
```

To fork and move there in one step, run `cd "$(git wt fork <name>)"`.

`fork` only creates new branches. If there's a preexisting local or remote branch, it errors and tells you to use `git wt checkout <name>` instead.

### 2. Check Out an Existing Branch

When a branch already exists and you want to work on it in a managed worktree:

```bash
# Check out existing branch into a worktree
git wt checkout <branch>

# Alias
git wt co <branch>

# Set parent for merge/rebase tracking
git wt checkout -p <parent> <branch>

# Copy an extra include pattern this run (repeatable)
git wt checkout --with <pattern> <branch>
```

### 3. Navigate Between Worktrees

```bash
# List all worktrees (shows root worktree, branch, parent, state, active marker)
git wt list

# List worktrees across all repos
git wt list --all

# Get path to worktree (for cd or scripts)
git wt path <name>

# Get path to main repository
git wt path

# Change directory to worktree
cd "$(git wt path <name>)"

# Change directory to main repository
cd "$(git wt path)"
```

### 4. Merge Work Back

When feature work is complete:

```bash
# Rebase and fast-forward - preserves commit history (default)
git wt merge <name>

# Squash all commits into one
git wt merge --squash <name>

# Apply without committing, preserving staged/unstaged/untracked state
git wt merge --staged <name>

# Merge external worktree (not created by wt fork) to specified branch
git wt merge --base <parent-branch> <name>
```

Squash and rebase refuse dirty source worktrees. Use `-f` to discard that state. Dirty target state is stashed and restored automatically. **Protected branches** (main/master) default to `--staged` mode; `-f` also permits an alternate mode.

On success, worktree and branch are automatically deleted. If you were inside it, `cd` to the printed directory before you run anything else.

### 5. Update Worktree with Parent Changes

When parent branch has new commits you want to incorporate:

```bash
# Rebase worktree onto updated parent
git wt rebase <name>

# Rebase current worktree (when inside one)
git wt rebase

# Move worktree to different parent branch
git wt rebase --onto <new-parent> <name>
```

Uncommitted changes are auto-stashed and restored.

### 6. Continue After a Landed PR (Rebranch)

When a worktree's branch was pushed, merged via PR/MR, and deleted on the remote — but you still have uncommitted work to continue — the worktree is **landed**. `git wt list` shows `landed` in its STATE column.

```bash
# Re-seat the current worktree onto fresh origin/<default> under a new branch
git wt rebranch <new-branch>

# Target another worktree by name
git wt rebranch <new-branch> -w <worktree>

# Rebranch onto a different baseline
git wt rebranch <new-branch> --onto <branch>
```

The directory name is preserved (so the pre-existing agent session keeps working from the same path); only the branch changes. Uncommitted changes (staged, unstaged, untracked) are carried forward. The spent branch is left behind — drop it later with `git wt prune --all`. Committed work is never destroyed.

If restoring changes conflicts, the worktree is preserved on the new branch with conflict markers for manual resolution; the old branch stays intact.

### 7. Remove Worktree

```bash
# Remove worktree and delete branch
git wt rm <name>

# Force remove dirty worktree (also force-deletes unmerged branch)
git wt rm -f <name>

# Remove worktree but keep the branch
git wt rm --preserve-branch <name>
```

### 8. Prune Stale Worktrees

When a source repo is deleted, its worktree directories under `~/.wt/worktrees/` become orphaned. Prune scans globally and removes them:

```bash
# Scan and pick items to remove (stale dirs pre-selected)
git wt prune

# Pre-select wt-managed branches across all tracked repos too
git wt prune --all

# Report only (no deletion)
git wt prune --dry-run

# Remove without prompting (--all to also delete branches)
git wt prune --force
git wt prune --all --force
```

## Configuration

View/modify settings:

```bash
git wt config --help  # Show options
```

**Include files**: gitignored files needed in every worktree (e.g. `.env`) are copied via `.gitignore`-style patterns in `.worktreeinclude` (repo root) and `~/.wt/worktreeinclude` (user). Copied on every fork/checkout, even with `--clean`.

## Decision Guide

| Situation                            | Command                                            |
| ------------------------------------ | -------------------------------------------------- |
| Start isolated feature work          | `git wt fork feature-name`                         |
| Work on existing branch              | `git wt checkout branch-name`                      |
| Urgent fix, preserve current changes | `git wt fork urgent-fix` then work in new worktree |
| See all active worktrees             | `git wt list` (or `git wt list -a` for all repos)  |
| Incorporate upstream changes         | `git wt rebase feature-name`                       |
| Feature complete, merge back         | `git wt merge feature-name`                        |
| PR landed, continue with new work    | `git wt rebranch next-feature`                     |
| Abandoned work, clean up             | `git wt rm -f old-feature`                         |
| Orphaned worktrees after repo delete | `git wt prune`                                     |
| Orphaned branches from old worktrees | `git wt prune --all`                               |

## Shell Integration Setup

At their own prompt, the user can type `wt` on every system, and `wt cd`, `wt fork`, `wt checkout`, `wt merge` and `wt rm` move their shell. That needs shell integration:

```bash
# ~/.zshrc or ~/.bashrc
eval "$(wt shell zsh)"  # or bash

# PowerShell's $PROFILE
git wt shell powershell | Out-String | Invoke-Expression
```
