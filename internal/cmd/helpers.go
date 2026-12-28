package cmd

import (
	"fmt"
	"os"
	"path/filepath"

	"github.com/spf13/cobra"

	"github.com/thurstonsand/wt/v2/internal/worktree"
)

// printDestination puts the directory the caller should move to alone on
// stdout. PowerShell and Git Bash both take forward slashes unquoted.
func printDestination(cmd *cobra.Command, dir string) {
	_, _ = fmt.Fprintln(cmd.OutOrStdout(), filepath.ToSlash(dir))
}

func defaultManager() (*worktree.Manager, error) {
	wd, err := os.Getwd()
	if err != nil {
		return nil, fmt.Errorf("failed to get working directory: %w", err)
	}
	return worktree.NewManager(wd)
}

// managerFromMain also moves this process to the main worktree, because Windows
// cannot delete or rename a directory that a process works in.
func managerFromMain() (*worktree.Manager, error) {
	mgr, err := defaultManager()
	if err != nil {
		return nil, err
	}
	mainWt, err := mgr.Git().MainWorktree()
	if err != nil {
		return nil, fmt.Errorf("failed to find main worktree: %w", err)
	}
	return mgr, os.Chdir(mainWt.Path)
}
