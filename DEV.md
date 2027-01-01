# DEV.md

## Setup

```sh
mise trust && mise bootstrap
```

## Commands

Use these tasks instead of the tools they wrap; most do more than the plain command. If `mise` is unavailable, tell the user.

```bash
mise run build     # go build for both binaries: bin/wt and bin/git-wt, which the plugins run
mise run test      # Go unit tests, then build, then the Pi and Roam plugin tests
mise run test:int  # Same, plus the Go tests tagged `integration`, which plain `go test` skips
mise run check     # golangci-lint, go.mod tidiness, Go version, workflows, Markdown, changelog, Renovate config, Pi lint + types + lockfile
mise run fix       # Auto-fix Go, go.mod, workflows, Pi, and Markdown
mise run wt -- ls  # Run wt from this checkout's source, not the installed one
mise run install   # Build, then copy both binaries to $(go env GOPATH)/bin; `go install` omits git-wt
```

Run a single test, including integration tests:

```bash
go test -tags=integration -v -run TestRootCommand ./internal/cmd/...
```

## Data locations

- Global config: `~/.wt/config.yaml`
- Worktree directories: `~/.wt/worktrees/<repo-name>/<wt-name>/`
- Branch metadata: `git config branch.<name>.wt-parent`

## Code style

- Prefer deterministic int comparisons (e.g., exit codes) over string parsing where possible
- Use functional options (`WithX()`) for dependency injection (e.g., `NewManager` options)
- Use plain structs for "data bag" parameters (e.g., `ForkOptions`)

## Testing

Integration tests (`//go:build integration`) should use helpers from `internal/testutil`.

## Changelog

A user-facing change adds its entry under `## [Unreleased]` in `CHANGELOG.md`. Released sections are `## [X.Y.Z] - YYYY-MM-DD`, newest first. `mise run check` includes `lint:changelog`, which checks that the latest release matches `plugins/pi/package.json` and the Claude Code `plugin.json`, and that Pi's reader recognizes every release. `@thurstonsand/pi-wt` ships this file, so Pi shows the entries after an update.
