# Contributing

Tests are the first gate for every pull request. CI runs all of the checks below; a pull request that changes behaviour without a test that fails before the change is not ready.

## Before you open a pull request

Rust (`crates/`, `xtask/`):

```bash
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo xtask lint
cargo test --workspace
cargo deny check
```

Viewer (`viewer/`):

```bash
cd viewer
pnpm install --frozen-lockfile
pnpm run check
pnpm run lint
pnpm run lint:deps
pnpm test
pnpm run build
```

`pnpm run build` rewrites `crates/cli/assets/report-template.html`; commit it with your change. CI fails when the two differ.

C# extractor (`extractors/csharp/`):

```bash
dotnet build extractors/csharp/Digua.Extractor.CSharp.sln
dotnet test extractors/csharp/Digua.Extractor.CSharp.sln --no-build
```

TypeScript extractor (`extractors/typescript/`):

```bash
cd extractors/typescript
pnpm install --frozen-lockfile
pnpm run check
pnpm test
```

## End-to-end tests

The browser tests in `viewer/e2e/` start the real `digua serve`, click through the pages the way a user does, and check what is on screen. They use the fictional shop in `fixtures/demo` and a fake extractor that replays recorded snapshots, so they need neither .NET nor a real repository.

```bash
cargo build --package digua-cli
cd viewer
pnpm exec playwright install chromium
pnpm run e2e
```

Set `DIGUA_BIN` to test another `digua` binary, and `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use a Chromium you already have. On failure, CI uploads the Playwright report and traces as the `playwright-report` artifact.

| Spec | Covers |
|---|---|
| `start.e2e.ts` | Adding a project (folder picker, typed path, trust prompt, non-repository folder), project search, branch analysis and its failure message, pasted and merged merge request links, architecture only, recent reports |
| `review.e2e.ts` | MR review: changed cards and the tables they reach, changes-only versus all cards, selecting a method, upstream/downstream/hidden lines, Escape, method and table details, file tree, switching pages, help dialog |
| `architecture.e2e.ts` | Entry catalog grouping and search, checking a route into the focus pane (side by side and tabbed), implements/overrides labels, hovering a relation in the database graph |
| `agent.e2e.ts` | `digua context` reading the selection, `digua focus` navigating to a focused subgraph |
| `standalone.e2e.ts` | `digua analyze` output opened as a plain file |
| `english.e2e.ts` | The English interface: no Chinese left on screen, the language switch, server messages following the chosen language |

Specs other than `english.e2e.ts` run with a Traditional Chinese browser. Add a scenario here when you add a user-facing flow. Unit tests stay next to the code (`viewer/src/**/*.test.ts`, `crates/*/tests/`).

## Writing tests

- Name the bug a test guards against before writing it. Break the code that way, watch the test fail, then restore it.
- A rejecting test needs a control case that passes, so it guards the condition and not everything.
- Put each rule at one level: comparison and tracing rules in `crates/core` tests, CLI wiring in `crates/cli/tests`, screen behaviour in `viewer/e2e`.
- Snapshot changes (`insta`) need someone to read the diff before accepting them.

## Code and docs

- The interface is in English and Traditional Chinese. Never hard-code UI text: add it to `viewer/src/i18n/en/<area>.ts` (the source of truth) and the same key to `viewer/src/i18n/zh-TW/<area>.ts`. Components use `useI18n().t`; code in the pure folders (`viewer/src/view-data/`, `filter/`, `layout/`, `start/`) uses `translate` and `translatePlural`. Tests fail when a key is missing, placeholders differ, or Chinese text appears outside the zh-TW catalog. Messages `digua serve` sends to the page go through `UiLanguage::select` in `crates/cli`.
- The code has no comments. The reasons behind it live in [`docs/arc42/`](docs/arc42/README.md); each decision, its reasons and its costs are in chapter 9.
- Rust rules: [`.claude/skills/rust-coding/SKILL.md`](.claude/skills/rust-coding/SKILL.md). C# extractor rules: [`.claude/skills/csharp-extractor-coding/SKILL.md`](.claude/skills/csharp-extractor-coding/SKILL.md).
- Commit messages are in English with a [Conventional Commits](https://www.conventionalcommits.org/) prefix. The prefix decides the next version.

## Releases

Versions and releases are handled by [release-please](https://github.com/googleapis/release-please):

| Commit | Version (before 1.0) |
|---|---|
| `fix:` | `0.1.0` → `0.1.1` |
| `feat:` | `0.1.0` → `0.2.0` |
| `feat!:` or `BREAKING CHANGE` in the body | `0.1.0` → `0.2.0` |
| `docs:`, `chore:`, `build:`, `test:`, `ci:` | no release |

1. On every push to main, release-please opens a "chore(main): release x.y.z" pull request, or updates the open one, with the new version (`Cargo.toml`, `Cargo.lock`) and `CHANGELOG.md`.
2. To release, merge that pull request.
3. The merge tags `vx.y.z`, creates the GitHub release, then builds `digua-linux-x64.tar.gz` and attaches it.

Nobody tags by hand. The setup is in `release-please-config.json` and `.github/workflows/release.yml`.
