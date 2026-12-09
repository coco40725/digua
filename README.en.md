# digua

[繁體中文](README.md)

digua reads the two revisions of one merge request in a C# backend plus TypeScript/React frontend repository. It follows each change upward to the API entrypoints, scheduled jobs and frontend pages that reach it, and downward to the database tables and external services it touches, then draws the result as an interactive impact graph in the browser. An AI agent can query the same data through digua's CLI. A diff only shows which lines changed; finding out which pages and APIs reach `OrderRepository.SaveAsync` and which table it finally writes usually means grepping by hand. digua leaves that to the compilers (Roslyn and the TypeScript Compiler API), so the same revision always gives the same answer.

The report lists facts only. It never says "safe" or "low risk"; the judgement stays with the reviewer.

The CLI messages and the viewer are in Traditional Chinese; code names, routes and table names stay as they are in the source.

## What it shows

- **Affected pages and APIs**: react-router pages, plus backend entrypoints such as ASP.NET controller actions, Minimal API, GraphQL resolvers, `Main` and `BackgroundService`. When frontend and backend live in the same repository, frontend requests are linked to backend entrypoints, so a change in a backend service is traced up to the pages that use it.
- **Changes and the call chains between them**: each change is added, modified or removed. Formatting-only or comment-only edits do not count.
- **Tables read and written**: every table is marked with `SELECT`, `INSERT`, `UPDATE` or `DELETE`. SQL is recovered from Dapper, `*Command` objects and EF Core.
- **External services**: `HttpClient`, `fetch` and `axios` calls to hard-coded hosts, gRPC clients, and the known SDKs for GCS, Azure Blob, Redis, Kafka, Sentry, Stripe.js and Firebase Storage. Elasticsearch/OpenSearch indexes are shown next to the tables.

Static analysis cannot follow reflection, events, cross-service calls or dynamically registered DI, so those do not appear in the graph. "No entrypoint found" only means digua did not find one, not that nothing is affected.

## How to use it

### 1. Prerequisites and the digua binary

| To | You need |
|---|---|
| Run `digua` | git; releases are built for Linux x64 only |
| Analyze C# | .NET SDK 8.0.100 or later, and `dotnet restore` must reach the NuGet feeds the analyzed repository uses |
| Analyze TypeScript/JavaScript | Node 20 or later; the analyzed repository's `node_modules` is not needed |
| Build from source | Rust 1.100.1 (pinned by `rust-toolchain.toml`), .NET SDK 10.0.100 or later, Node 22.18 or later |

**Download a release**: pushing a `v*` tag makes GitHub Actions attach `digua-linux-x64.tar.gz` to the release. It contains a statically linked `digua` binary and an `extractor/` folder with both extractors:

```bash
mkdir -p ~/tools/digua
tar -xzf digua-linux-x64.tar.gz -C ~/tools/digua
# ~/tools/digua/digua
# ~/tools/digua/extractor/digua-extractor-csharp.dll
# ~/tools/digua/extractor/digua-extractor-typescript.cjs
```

**Build from source** (when there is no release yet, or you want the latest `main`):

```bash
cargo build --release
dotnet build extractors/csharp/Digua.Extractor.CSharp.sln -c Release
npm ci --prefix extractors/typescript && npm run build --prefix extractors/typescript
# ./target/release/digua
# extractors/csharp/src/Digua.Extractor.CSharp/bin/Release/net8.0/digua-extractor-csharp.dll
# extractors/typescript/dist/digua-extractor-typescript.cjs
```

### 2. The easy way: pick a merge request on the start page

Run `digua serve` without `--report` and it opens a start page first. Pick a project and a merge request in the browser; digua fetches the branches, runs the analysis and opens the impact graph, so you do not need to remember the `analyze` flags:

```bash
~/tools/digua/digua serve
```

The first line printed is the URL (default `http://127.0.0.1:5310/`); open it in a browser.

1. **Pick a project** (「選專案」): the left column of the start page lists repositories you used before, most recent first, and selects the top one when the page opens; with many projects, filter them with 「找專案」. The bottom of that column shows the analysis environment: whether the C# and TypeScript extractors and dotnet and node were found. repositories you used before are listed, most recent first. The first time, click down from your home folder; folders marked git are repositories, and 「選這個」 adds one. You can also open 「直接貼路徑」 and paste a full path; the folder must be inside a git repository. Used repositories are remembered in `~/.config/digua/projects.json` (under `XDG_CONFIG_HOME` if it is set).
2. **Choose what to look at** (「要看什麼」): the right side belongs to the selected project. Its 「最近開過的報告」 column lists reports already made for this project; merge request reports show how many symbols were added, modified and removed, and clicking one opens it without running the analysis again. 「專案概況」 at the bottom left draws the latest architecture report as front end, back end, databases and external services with their counts. Switch between 「MR 審核」 and 「系統架構」 at the top right; the page remembers your choice. To just see what the project looks like, switch to 系統架構, pick a branch (the repository's default branch to start with) and press 「打開架構」: digua reads that branch once without comparing anything and opens the report in architecture mode. To review a merge request, the quickest way is to paste the merge request link (GitLab `…/-/merge_requests/12` or GitHub `…/pull/12`). digua finds the remembered project whose origin matches and fetches head from origin's `refs/merge-requests/12/head` (`refs/pull/12/head` on GitHub), so a deleted source branch or a fork still works; a merge request that is already merged is compared against its base from before the merge. With `glab` or `gh` installed it also looks up the title and target branch; without them base starts as the default branch and you can change it. Without a link: when origin is on GitHub, digua lists open pull requests with `gh`; on GitLab it lists merge requests with `glab`. If the tool is missing, not logged in or the listing fails, the page says why and you pick branches instead. With or without a list you can always pick the head and base branches yourself; base defaults to the branch `origin/HEAD` points to.
3. **Wait for the analysis**: after you press analyze (「分析」), digua runs `git fetch origin` for the two branches and analyzes in the background while the page shows the current step. Reports are stored under `~/.cache/digua/reports/` (under `XDG_CACHE_HOME` if it is set). Picking the same merge request again reopens the previous report when neither base nor head has new commits.
4. **Read the impact**: when the analysis finishes the page turns into the impact graph; section 4 explains how to read it. The 「回起始頁」 link at the left of the top bar goes back to the start page.

Before you start:

- To see a merge request list, install `gh` or `glab` and log in (`gh auth login`, `glab auth login`). digua only calls these tools and never stores a token itself. Without them you can still pick branches.
- You do not have to pass the extractors. digua looks for them in this order: the environment variables `DIGUA_CSHARP_EXTRACTOR` and `DIGUA_TYPESCRIPT_EXTRACTOR`, the `extractor/` folder next to the `digua` binary (where the release archive puts them), then the build outputs in the digua repository. The start page lists which ones it found; with none it cannot analyze.
- Like `analyze`, this runs the C# extractor, which executes the repository's MSBuild configuration, so only use it on repositories you trust (see the next section).

Current limits: pull requests from forks cannot be fetched by branch name and fail to analyze; only one analysis runs at a time; while `gh` or `glab` lists merge requests the server answers no other request; cached reports are never cleaned up, so delete folders under `~/.cache/digua/reports/` yourself.

### 3. Analyze one merge request with `analyze`

Use `analyze` directly when you want to set the flags yourself, keep the report somewhere else, or let an agent run it. Fetch both branches, then point `--repo` at the repository. You can run it from any directory:

```bash
git -C ~/work/shop fetch origin

~/tools/digua/digua analyze \
  --repo ~/work/shop \
  --base origin/main \
  --head origin/feature/xyz \
  --csharp-extractor ~/tools/digua/extractor/digua-extractor-csharp.dll \
  --typescript-extractor ~/tools/digua/extractor/digua-extractor-typescript.cjs \
  --out ~/digua-reports/feature-xyz
```

- `--base` can be the target branch. digua compares the merge-base of `--base` and `--head`, so the result matches the diff on the merge request page.
- Give at least one extractor. A backend-only repository needs only `--csharp-extractor`; a frontend-only one needs only `--typescript-extractor`. The C# extractor runs with `dotnet` and the TypeScript extractor with `node`. dotnet does not have to be on PATH: digua also looks in `$DOTNET_ROOT`, `~/.dotnet` (where the official install script puts it), `/usr/share/dotnet`, `/usr/lib/dotnet` and `/usr/local/share/dotnet`. If it is somewhere else, set `DIGUA_DOTNET` or `DIGUA_NODE` to the executable. The start page shows which ones it found.
- Both revisions are extracted with `git archive` into a temporary directory. Your working tree is not touched.
- Optional flags: `--schema-dump <file>` passes an exported table schema, which takes priority over SQL migrations and EF Core; `--source-url <template>` makes source links in the viewer point to your GitLab or GitHub, for example `https://host/group/repo/-/blob/{revision}/{path}#L{line}`.

The C# extractor runs `dotnet build` once per project (only far enough to get the compiler arguments, without compiling). That executes the repository's MSBuild configuration, so only analyze repositories you trust. The TypeScript extractor only reads files and does not run the repository's code.

The `--out` folder contains:

| File | Content |
|---|---|
| `summary.md` | Text summary: changed methods, affected entrypoints, tables touched |
| `report.html` | The interactive impact graph, with the data embedded in the file |
| `impact.json` | The same content for programs |
| `base-snapshot.json`, `head-snapshot.json` | Full snapshots of both revisions, read by `digua query` and `digua note` |

### 4. Open the viewer

When you already have a report from `analyze`, point `--report` at its folder and the start page is skipped:

```bash
~/tools/digua/digua serve --report ~/digua-reports/feature-xyz
```

The first line printed is the URL (default `http://127.0.0.1:5310/`); open it in a browser. digua does not open the browser itself and only listens on `127.0.0.1`. If the port is taken, pass `--port <number>`; `--port 0` lets the system pick a free one.

In the viewer (labels are in Chinese, given here in brackets):

1. **Pick a page or API**: in the top bar choose MR review (「MR 審核」). The left panel lists the pages or APIs this merge request affects, each with the number of changes it reaches. Click one and the canvas draws it from the page through frontend components and the backend down to the tables.
2. **Choose which paths to draw**: every API a page calls is one path, listed under the selected row. Only the first path (the one reaching the most changes) is checked by default; check others to draw them too. Hovering a path highlights only that path.
3. **Click cards to trace upstream and downstream**: a card is one class or file, and rows tagged modified, added or removed (「修改」「新增」「刪除」) are the changed methods. Clicking a method or card draws one level of callers and callees; the canvas tab (「畫布」) on the left lets you switch each selection between downstream, upstream and both (「下游」「上游」「全部」). A collapsed card says how many items are below it (「底下還有 N 個」); click to open them. The canvas starts in changes-only mode (「只看改動」); the title bar switches to all cards (「全部卡片」). `Esc` clears the selection.
4. **Read details**: the ⓘ next to a card title or method opens details: diff, SQL and columns touched for a method, columns for a table. Clicking the database heading (「資料庫」) shows the full schema. The files tab (「檔案」) is a folder tree; clicking a file moves the canvas to its card.
5. **See the whole system**: switch the top bar to architecture (「系統架構」). It maps the whole codebase's pages, APIs and tables, independent of this merge request. Check an entrypoint on the left to draw its path; selecting a card slides in a focus view with only that card and the classes directly connected to it.

`/` searches, `F` hides both side panels, and the help button (「說明」) in the top bar explains every control.

### 5. Share the report with people who install nothing

Send the single `report.html` file. It opens directly in a browser, with no network access and nothing to install. Opened this way it does not show the agent's notes and has no notes tab.

The report contains method names, diffs and SQL from the analyzed repository, so only share it with people who may already read that repository.

### 6. Review together with an AI agent

Let the agent run `analyze` and `serve` (keep `serve` in the background). You look at the viewer and ask the agent questions in the terminal. The agent answers with these commands and pins conclusions back onto the viewer as notes:

| Command | Purpose |
|---|---|
| `digua context --report <dir>` | Which page or API you are looking at in the viewer and which methods you selected |
| `digua query symbol\|impact\|table\|route <name> --report <dir>` | A method's description and neighbours, the entrypoints and tables a change reaches, who reads or writes a table, the paths of a page or API |
| `digua note add --report <dir> --target <target> --text "…"` | Attach a note to a method, `table:<name>`, `card:<card id>`, or a page or API route; the viewer reads notes every 2 seconds |
| `digua note list --report <dir>`, `digua note remove --report <dir> <id>` | List or delete notes |

`query`, `context` and `note list` print JSON by default; `--format text` prints a human-readable form. The full guide for agents is [`docs/agent-guide.md`](docs/agent-guide.md) (in Chinese); ask the agent to read it first.

## Repository layout

| Path | Content |
|---|---|
| `crates/core` | Comparison, upward tracing, SQL parsing, queries; no IO |
| `crates/cli` | The `digua` command and the local server behind `serve`; `assets/report-template.html` is the bundled viewer |
| `xtask` | `cargo xtask lint` and the module layer table |
| `extractors/csharp` | C# extractor (Roslyn) |
| `extractors/typescript` | TypeScript extractor (TypeScript Compiler API) |
| `viewer` | The impact graph UI (Vue 3, Vite), bundled into a single HTML file |
| `schemas` | JSON Schemas for snapshots, extractor requests, notes and the viewer selection |
| `fixtures` | Small projects for tests and demos; `demo` is a fictional shop |
| `docs` | Architecture docs, the agent guide, design plans |

## Development checks

Run before submitting:

```bash
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo xtask lint
cargo test --workspace
cargo deny check
```

Extractors:

```bash
dotnet build extractors/csharp/Digua.Extractor.CSharp.sln
dotnet test extractors/csharp/Digua.Extractor.CSharp.sln --no-build

cd extractors/typescript
npm ci
npm run check
npm test
npm run build
```

After changing `viewer/`, rebuild it and commit `crates/cli/assets/report-template.html` with the change (CI checks that the two match):

```bash
cd viewer
npm ci
npm run check
npm run lint
npm run lint:deps
npm test
npm run build
```

The end-to-end test for a repository with both frontend and backend needs both extractors built first:

```bash
DIGUA_E2E_CSHARP_EXTRACTOR=$PWD/extractors/csharp/src/Digua.Extractor.CSharp/bin/Debug/net8.0/digua-extractor-csharp.dll \
DIGUA_E2E_TYPESCRIPT_EXTRACTOR=$PWD/extractors/typescript/dist/digua-extractor-typescript.cjs \
cargo test --package digua-cli --test monorepo -- --ignored
```

`cargo xtask lint` enforces this repository's own rules: no comments, function names start with a verb, at most two levels of nested calls, modules only import downward, and so on. The rules are described in `.claude/skills/rust-coding/SKILL.md`.

## Where design decisions live

The code has no comments; the reasons behind it are in [`docs/arc42/`](docs/arc42/README.md) (in Chinese). Pick the chapters you need from the "when to read" column of its index. Chapter 9 records each decision with its reasons and cost, chapter 11 the known technical debt, and chapter 10 the measured results. `docs/plans/` holds the original design reasoning and implementation plans, and `CLAUDE.md` is the routing table for AI agents writing code in this repository.

## The name

digua is the pinyin of 地瓜, sweet potato. The vine grows above ground and the sweet potatoes are buried below; pull the vine and a whole string of them comes up. The diff is the vine you can see; the affected call chains, entrypoints and tables are the sweet potatoes underneath.
