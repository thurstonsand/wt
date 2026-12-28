//go:build integration

package shell_test

import (
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"

	"github.com/thurstonsand/wt/v2/internal/testutil"
)

// Every shell runs this same text, so a command that needs different spelling
// or behaves differently on one system fails here.
const session = `
wt fork feature
echo "at $PWD"
wt cd
echo "at $PWD"
wt cd feature
echo "at $PWD"
echo work > work.txt
git add .
git commit -q -m work
wt merge --squash -f
echo "at $PWD"
wt checkout missing
echo "at $PWD"
wt fork --help
cd "$(git wt fork again)"
echo "at $PWD"
cd "$(git wt rm)"
echo "at $PWD"
cd "$(git wt fork again)"
echo "at $PWD"
`

func TestShellFollowsWorktree(t *testing.T) {
	shells := map[string][]string{
		"bash": {"bash", "--norc", "-c", `eval "$(wt shell bash)"`},
		"zsh":  {"zsh", "-f", "-c", `eval "$(wt shell zsh)"`},
	}
	if runtime.GOOS == "windows" {
		shells = map[string][]string{
			"Git Bash":   {gitBash(t), "--norc", "-c", `eval "$(git wt shell bash)"`},
			"PowerShell": {"powershell", "-NoProfile", "-Command", "git wt shell powershell | Out-String | Invoke-Expression"},
		}
	}

	bin := t.TempDir()
	for _, name := range []string{"wt", "git-wt"} {
		if runtime.GOOS == "windows" {
			name += ".exe"
		}
		build := exec.Command("go", "build", "-o", filepath.Join(bin, name), "../..")
		if out, err := build.CombinedOutput(); err != nil {
			t.Fatalf("build: %v\n%s", err, out)
		}
	}

	for name, args := range shells {
		t.Run(name, func(t *testing.T) {
			if _, err := exec.LookPath(args[0]); err != nil {
				t.Skipf("%s is not installed", args[0])
			}
			repo := testutil.InitGitRepo(t).Dir
			t.Setenv("PATH", bin+string(os.PathListSeparator)+os.Getenv("PATH"))

			var stderr strings.Builder
			cmd := exec.Command(args[0], append(slices.Clone(args[1:len(args)-1]), args[len(args)-1]+session)...)
			cmd.Dir = repo
			cmd.Stderr = &stderr
			out, _ := cmd.Output()

			var folders []string
			for line := range strings.Lines(strings.ReplaceAll(string(out), "\\", "/")) {
				if dir, ok := strings.CutPrefix(strings.TrimSpace(line), "at "); ok {
					folders = append(folders, dir[strings.LastIndex(dir, "/")+1:])
				}
			}
			home := filepath.Base(repo)
			want := []string{"feature", home, "feature", home, home, "again", home, "again"}
			if !slices.Equal(folders, want) {
				t.Errorf("folders = %v, want %v\nstdout: %s\nstderr: %s", folders, want, out, stderr.String())
			}
			if !strings.Contains(string(out), "Fork current work to a new worktree.") {
				t.Errorf("wrapper hid the --help text:\n%s", out)
			}
			if !strings.Contains(stderr.String(), `Merged "feature" into "main"`) {
				t.Errorf("stderr misses the merge message:\n%s", stderr.String())
			}
		})
	}
}

// gitBash finds the bash beside git, since the one on PATH can be WSL's.
func gitBash(t *testing.T) string {
	t.Helper()
	out, err := exec.Command("git", "--exec-path").Output()
	if err != nil {
		t.Fatal(err)
	}
	return filepath.Join(strings.TrimSpace(string(out)), "../../../bin/bash.exe")
}
