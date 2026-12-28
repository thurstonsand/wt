//go:build integration

package cmd

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"

	"github.com/thurstonsand/wt/v2/internal/testutil"
)

// Shell wrappers, plugins and agents all take stdout as the directory to move
// to, so nothing else may appear there.
func TestDestinationIsAloneOnStdout(t *testing.T) {
	r := testutil.InitGitRepo(t)
	r.Run("branch", "existing")
	stdout := func(args ...string) string {
		t.Helper()
		cmd := NewRootCmd()
		var out, msg bytes.Buffer
		cmd.SetOut(&out)
		cmd.SetErr(&msg)
		cmd.SetArgs(args)
		_ = cmd.Execute()
		return out.String()
	}
	enter := func(dir string) {
		t.Helper()
		if err := os.Chdir(dir); err != nil {
			t.Fatal(err)
		}
	}
	// The temp directory can be a symlink on macOS or a short name on Windows; wt prints the real path.
	wtHome, err := filepath.EvalSymlinks(os.Getenv("WT_HOME"))
	if err != nil {
		t.Fatal(err)
	}
	trees := filepath.ToSlash(filepath.Join(wtHome, "worktrees", filepath.Base(r.Dir)))
	main := stdout("path")

	if got, want := stdout("fork", "feature"), trees+"/feature\n"; got != want {
		t.Errorf("fork: stdout = %q, want %q", got, want)
	}
	if got, want := stdout("checkout", "existing"), trees+"/existing\n"; got != want {
		t.Errorf("checkout: stdout = %q, want %q", got, want)
	}

	enter(trees + "/existing")
	if got, want := stdout("rm", "--validate-only"), trees+"/existing\n"+main; got != want {
		t.Errorf("rm --validate-only: stdout = %q, want %q", got, want)
	}
	enter(trees + "/existing")
	if got := stdout("rm"); got != main {
		t.Errorf("rm: stdout = %q, want %q", got, main)
	}
	enter(r.Dir)
	stdout("fork", "elsewhere")
	if got := stdout("rm", "elsewhere"); got != "" {
		t.Errorf("rm from outside: stdout = %q, want nothing", got)
	}

	r.AtWorktree(trees+"/feature").CommitFile(t, "shared.txt", "theirs")
	r.CommitFile(t, "shared.txt", "ours")
	enter(trees + "/feature")
	if got := stdout("merge", "--squash", "-f"); got != main {
		t.Errorf("conflicted merge: stdout = %q, want %q", got, main)
	}
	r.Run("reset", "--hard", "HEAD~1")
	enter(trees + "/feature")
	if got := stdout("merge", "--squash", "-f"); got != main {
		t.Errorf("merge: stdout = %q, want %q", got, main)
	}
}
