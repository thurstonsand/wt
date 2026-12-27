// Package shell provides shell integration scripts for wt.
package shell

import (
	"os"
	"path/filepath"
	"strings"
)

// A command that changes where you should be prints that directory alone on
// stdout. Each wrapper captures it and moves the shell; anything else it
// captured, such as --help, is printed. Other commands keep the terminal's
// stdout, which `wt prune` needs for its picker.
const posixWrapper = `
wt() {
  local out code
  case "$1" in
    cd) out="$(command SELF path "${@:2}")" ;;
    fork | checkout | co | merge | rm | rebranch) out="$(command SELF "$@")" ;;
    *)
      command SELF "$@"
      return
      ;;
  esac
  code=$?
  if [[ -d "$out" ]]; then
    cd "$out" || return
  elif [[ -n "$out" ]]; then
    printf '%s\n' "$out"
  fi
  return $code
}

`

// The function shadows a program called wt, so it calls git-wt.
const powerShellWrapper = `
function wt {
  if ($args[0] -ceq 'cd') {
    $rest = @($args | Select-Object -Skip 1)
    $out = git-wt path @rest
  } elseif ($args[0] -cin 'fork', 'checkout', 'co', 'merge', 'rm', 'rebranch') {
    $out = git-wt @args
  } else {
    git-wt @args
    return
  }
  if ($out -is [string] -and (Test-Path -LiteralPath $out -PathType Container)) {
    Set-Location -LiteralPath $out
  } else {
    $out
  }
}

`

// callSelf makes a POSIX wrapper run this program by the name it was started with.
// Windows Terminal owns wt.exe, so there that name is git-wt.
func callSelf(script string) string {
	self := strings.TrimSuffix(filepath.Base(os.Args[0]), ".exe")
	return strings.ReplaceAll(script, "SELF", self)
}

// zshCompletionMatcher adds substring matching as a fallback for wt
// completions: normal prefix matching runs first, and only when it finds
// nothing does the labeled "wt-substring" pass match a fragment from the
// middle of a name (e.g. "dry" -> "DATAPLAT-32089/dry-run-on-push"). The
// matcher and menu styles attach to that pass alone, so prefix and flag
// completion keep their defaults. menu cycles full names rather than inserting
// the matches' common substring, which can begin with "-" and stall zsh into
// flag parsing.
const zshCompletionMatcher = "zstyle ':completion:*:*:wt:*' tag-order '*' '*:-wt-substring'\n" +
	"zstyle ':completion:*wt-substring*' matcher 'l:|=* r:|=*'\n" +
	"zstyle ':completion:*wt-substring*' menu yes select\n"

// ZshWrapper returns the zsh wrapper function for wt cd support.
func ZshWrapper() string {
	return "# wt shell integration for zsh\n# Add to ~/.zshrc: eval \"$(wt shell zsh)\"\n" + zshCompletionMatcher + callSelf(posixWrapper)
}

// BashWrapper returns the bash wrapper function for wt cd support.
func BashWrapper() string {
	return "# wt shell integration for bash\n# Add to ~/.bashrc: eval \"$(wt shell bash)\"\n" + callSelf(posixWrapper)
}

// PowerShellWrapper returns the PowerShell wrapper function for wt cd support.
func PowerShellWrapper() string {
	return "# wt shell integration for PowerShell\n# Add to $PROFILE: git wt shell powershell | Out-String | Invoke-Expression\n" + powerShellWrapper
}
