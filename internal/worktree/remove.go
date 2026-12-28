package worktree

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"

	"github.com/thurstonsand/wt/v2/internal/config"
	"github.com/thurstonsand/wt/v2/internal/git"
)

// RemoveOptions configures worktree removal.
type RemoveOptions struct {
	Name           string
	Force          bool
	PreserveBranch bool
	ValidateOnly   bool
}

// RemoveResult contains information about a successful removal.
type RemoveResult struct {
	WorktreeName string
	WorktreePath string
	TargetPath   string
}

// Remove removes a worktree.
func (m *Manager) Remove(opts RemoveOptions) (*RemoveResult, error) {
	wt, err := m.resolveWorktree(opts.Name)
	if err != nil {
		return nil, err
	}

	mainWt, err := m.git.MainWorktree()
	if err != nil {
		return nil, fmt.Errorf("failed to find main worktree: %w", err)
	}
	mainGit := git.New(mainWt.Path)

	current, cwErr := m.CurrentWorktree()
	if cwErr != nil && !errors.Is(cwErr, ErrNotInWorktree) {
		_, _ = fmt.Fprintf(os.Stderr, "warning: failed to detect current worktree: %v\n", cwErr)
	}
	insideCurrent := current != nil && current.Name == wt.Name
	result := &RemoveResult{WorktreeName: wt.Name, WorktreePath: wt.WorktreePath}
	if insideCurrent {
		result.TargetPath = mainWt.Path
		if wt.Parent != "" {
			if parentWt, found, err := mainGit.FindWorktreeByBranch(wt.Parent); err == nil && found {
				result.TargetPath = parentWt.Path
			}
		}
	}

	if !opts.Force {
		dirty, err := wt.IsDirty()
		if err != nil {
			return nil, fmt.Errorf("failed to check dirty state: %w", err)
		}
		if dirty {
			return nil, fmt.Errorf("%w: %s (use -f to force)", ErrWorktreeDirty, wt.Name)
		}
	}

	if opts.ValidateOnly {
		return result, nil
	}

	if err := removeWorktree(mainGit, wt.WorktreePath, opts.Force); err != nil {
		return nil, fmt.Errorf("failed to remove worktree: %w", err)
	}

	if err := removeDirAndCleanup(m.globalStore, wt.WorktreePath); err != nil {
		_, _ = fmt.Fprintf(os.Stderr, "warning: failed to remove worktree directory: %v\n", err)
	}

	if !opts.PreserveBranch && !isProtectedBranch(wt.Branch) {
		if err := mainGit.DeleteBranch(wt.Branch, true); err != nil {
			_, _ = fmt.Fprintf(os.Stderr, "warning: failed to delete branch %q: %v\n", wt.Branch, err)
		}
	}

	return result, nil
}

// removeWorktree succeeds once git no longer lists the worktree. On Windows git
// reports an error when a caller's shell still works in the directory, because
// an empty one stays behind; clearLeftover or prune deletes it later.
func removeWorktree(g *git.Git, path string, force bool) error {
	removeErr := g.WorktreeRemove(path, force)
	if removeErr == nil {
		return nil
	}
	worktrees, err := g.LinkedWorktrees()
	if err != nil {
		return errors.Join(removeErr, err)
	}
	if slices.ContainsFunc(worktrees, func(wt git.WorktreeInfo) bool { return wt.Path == path }) {
		return removeErr
	}
	return nil
}

// clearLeftover makes room for a new worktree where removeWorktree left an
// empty directory.
func clearLeftover(path string) {
	if onlyFolders(path) {
		_ = os.RemoveAll(path)
	}
}

func onlyFolders(dir string) bool {
	return filepath.WalkDir(dir, func(_ string, d os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if !d.IsDir() {
			return os.ErrExist
		}
		return nil
	}) == nil
}

func removeDirAndCleanup(store *config.GlobalStore, dir string) error {
	if err := os.RemoveAll(dir); err != nil && !onlyFolders(dir) {
		return err
	}
	parent := filepath.Dir(dir)
	if !store.IsManagedPath(parent) {
		return nil
	}
	entries, err := os.ReadDir(parent)
	if err != nil || len(entries) > 0 {
		return nil //nolint:nilerr // non-empty or unreadable parent dir is fine to leave
	}
	_ = os.Remove(parent)
	return nil
}
