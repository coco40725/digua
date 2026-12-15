# digua

[繁體中文](README.zh-TW.md) ・ [Quick start](#quick-start) ・ [What is supported](#what-is-supported)

digua maps a codebase from pages and APIs down to database tables and external services, as a graph you can click through in the browser. Explore the whole architecture, or open a merge request to see what its changes reach. It runs on your machine and supports C# and TypeScript/React.

![Start page: remembered projects on the left; the selected project's merge requests, architecture and recent reports on the right](docs/images/start-page.png)

> [!NOTE]
> The projects, merge requests and tables in the screenshots and animations are the fictional shop in `fixtures/demo`, not a real system.

## Contents

- [What it is for](#what-it-is-for)
  - [Reviewing a merge request](#reviewing-a-merge-request)
  - [Seeing the architecture](#seeing-the-architecture)
  - [Reviewing with an AI agent](#reviewing-with-an-ai-agent) (coming soon)
- [What is supported](#what-is-supported)
  - [What it cannot trace](#what-it-cannot-trace)
- [Quick start](#quick-start)
  - [Prerequisites](#prerequisites)
  - [Install](#install)
  - [Start it](#start-it)
  - [Check and update](#check-and-update)
  - [First run](#first-run)
- [Advanced use](#advanced-use)
  - [Analyze from the command line](#analyze-from-the-command-line)
  - [Share a report](#share-a-report)
  - [Commands for agents](#commands-for-agents) (coming soon)
- [Repository layout](#repository-layout)

## What it is for

### Reviewing a merge request

A diff only shows the lines that changed. After a change to `OrderRepository.SaveAsync`, finding the pages and APIs that reach it and the tables it finally writes used to mean grepping your way back by hand.

digua reads both versions of the merge request, traces every change up to the pages, APIs and jobs that reach it, and down to the tables it reads or writes and the external services it calls.

![MR review: from the page down to the back end; clicking a changed method draws its callers and callees](docs/images/trace.gif)

### Seeing the architecture

Without comparing anything, digua reads one branch and draws a layered dependency map: click from projects and folders down to classes, then open the focus pane to see what a class connects to. You also see how each page and API reaches tables and external services, and searching for a class jumps to the level that lists it. Useful when you take over an unfamiliar project, or want to know which pages pass through the service you are about to change.

![Architecture: the layered dependency map](docs/images/architecture.png)

Check an entry point on the left and the focus pane lays that route out in four columns: page, API, back end, tables:

![Checking a route lays it out as page → API → back end → tables](docs/images/route.gif)

### Reviewing with an AI agent

> [!NOTE]
> **Coming soon.** This is still being built; the commands and how notes show up may change.

You look at the page; the agent queries the same data from the terminal with `digua query` and `digua context`, and pins its conclusions back onto the page as notes. See [Commands for agents](#commands-for-agents).

## What is supported

| Language | How it is analyzed | Entry points it recognizes |
|---|---|---|
| C# (.NET) | Roslyn; the repository must `dotnet restore` | ASP.NET controllers, Minimal APIs, GraphQL resolvers, `Main`, `BackgroundService` |
| TypeScript/JavaScript (React) | TypeScript Compiler API; the repository's `node_modules` is not needed | react-router pages |

The interface is in English and Traditional Chinese. It follows your browser language, and the button at the top right switches it.

When the front end and back end live in one repository, front-end requests are joined to back-end entry points, so a change to a back-end service is traced to the pages that use it.

| On the graph | How it is recognized |
|---|---|
| Changes | Added, modified or removed; formatting-only and comment-only edits are not changes |
| Tables | SQL is recovered from C# Dapper, `*Command` and EF Core code, and each table is marked `SELECT`, `INSERT`, `UPDATE` or `DELETE`; Elasticsearch/OpenSearch indexes are shown here too |
| External services | URLs on fixed hosts called through `HttpClient`, `fetch` and `axios`, gRPC clients, and known SDKs such as GCS, Azure Blob, Redis, Kafka, Sentry, Stripe.js and Firebase Storage |

### What it cannot trace

Tracing is done by the compilers (Roslyn and the TypeScript Compiler API), so the same version always gives the same result. Reports state facts and never conclude "safe" or "low risk".

Static analysis cannot follow reflection, events, calls between services or DI registered at run time, so those do not appear on the graph. When a change lists no entry points, digua found none; that does not mean nothing is affected.

## Quick start

### Prerequisites

| To | You need |
|---|---|
| Run digua | Linux (x64, arm64), macOS (Apple Silicon, Intel) or Windows x64, plus git |
| Analyze C# | .NET SDK 8.0.100 or later; `dotnet restore` must reach the NuGet feeds the repository uses |
| Analyze TypeScript/JavaScript | Node 20 or later; the repository's `node_modules` is not needed |
| List merge requests (optional) | `glab` or `gh`, logged in |

You don't have to check this table by hand: after installing, run `digua doctor` (see [Check and update](#check-and-update)). dotnet does not have to be on PATH: digua also looks in `$DOTNET_ROOT`, `~/.dotnet` (where the official install script puts it), `/usr/share/dotnet`, `/usr/lib/dotnet` and `/usr/local/share/dotnet`, and `C:\Program Files\dotnet` on Windows.

### Install

On macOS or Linux, paste this into a terminal:

```bash
curl -fsSL https://raw.githubusercontent.com/coco40725/digua/main/install.sh | sh
```

It installs into `~/.local/share/digua/` and links `~/.local/bin/digua` to it; if `~/.local/bin` is not on your PATH, the script ends with the line to add to your shell profile.

On Windows, paste this into PowerShell:

```powershell
irm https://raw.githubusercontent.com/coco40725/digua/main/install.ps1 | iex
```

It installs into `%LOCALAPPDATA%\digua\` and adds that folder to your PATH; open a new terminal and `digua` works.

Both scripts check `SHA256SUMS` before replacing anything. If you'd rather not run a script, download your platform's archive from [Releases](https://github.com/coco40725/digua/releases/latest) (`digua-windows-x64.zip` on Windows, `digua-<os>-<arch>.tar.gz` elsewhere) and unpack it yourself. It holds the `digua` binary, an `extractor/` folder with both extractors and a double-click launcher. You do not have to pass the extractors: digua looks in the `extractor/` folder next to the binary.

> [!NOTE]
> macOS blocks unsigned archives downloaded with a browser. Run `xattr -dr com.apple.quarantine <unpacked folder>` first, or use the install command above (files fetched by `curl` are not blocked).

<details>
<summary>Or build from source</summary>

You need Rust (`rust-toolchain.toml` pins the version), .NET SDK 10.0.100 or later, Node 22.18 or later and pnpm. Run these in the repository root:

```bash
cargo build --release
dotnet build extractors/csharp/Digua.Extractor.CSharp.sln -c Release
pnpm --dir extractors/typescript install --frozen-lockfile
pnpm --dir extractors/typescript run build
```

The binary is `./target/release/digua`; digua finds the extractors in this repository's build outputs. The page is already built into `crates/cli/assets/report-template.html`, so you don't need to build `viewer` to run digua. Check that both extractors are found, then start it:

```bash
./target/release/digua doctor    # "C# extractor" and "TypeScript extractor" should show paths under extractors/
./target/release/digua serve
```

The binary and the two extractors are built separately: after pulling new commits, run all four build commands again.

</details>

### Start it

**Double-click**: open the install folder and double-click the launcher.

| System | Launcher | The first time |
|---|---|---|
| macOS | `digua.command` (in `~/.local/share/digua/`; in Finder use Go > Go to Folder) | If it is blocked, right-click it and choose Open |
| Windows | `digua.bat` (in `%LOCALAPPDATA%\digua\`) | If SmartScreen warns, choose More info > Run anyway |
| Linux | `digua.desktop` | Your file manager may ask you to right-click and Allow Launching; to put it in the applications menu, run the line the install script printed |

A terminal window opens; its first line says closing the window stops digua, and the browser opens by itself. Close the window when you are done.

**From a terminal**:

```bash
digua serve        # built from source: ./target/release/digua serve
```

It opens the browser too, and the first line printed is the URL, `http://127.0.0.1:5310/` by default. Add `--no-open` (or set `DIGUA_NO_OPEN=1`) to keep the browser closed; it also stays closed in the background, in CI and without a desktop. digua listens on the local machine only; if the port is taken, add `--port <number>`.

### Check and update

```bash
digua doctor             # git, .NET SDK, Node, gh, glab, the cache folder, the port and the extractors: what was found, what each is for, how to install what is missing
digua self-update        # replace digua with the latest release; --check only reports
```

`digua doctor` only lists; it doesn't judge, and exits with 0. The start page shows the same list, folded into one line at the top that names anything not found. When a repo needs a tool that isn't there (it has a `.csproj` but no .NET SDK, or a `package.json`, `tsconfig.json` or `jsconfig.json` but no Node.js), `digua analyze` and the start page stop before any extraction and say which tool is missing, which file needs it and how to install it. A tool the repo doesn't need can be missing: its extractor is skipped. `digua self-update` checks `SHA256SUMS` first and puts the old version back if any step fails; restart `digua serve` afterwards to use the new version.

### First run

1. **Add a project**: press 「從資料夾加入專案」 on the left, click through folders to a repository marked `git`, and press 「選這個」. On WSL, the C: and D: drives are shortcuts at the top. The left column remembers projects after that.
2. **Choose what to look at**:
   - **Review a merge request**: paste its link at the top right (GitLab `…/-/merge_requests/12` or GitHub `…/pull/12`), merged ones included; or pick from the merge request list, or fill in two branches yourself.
   - **See the architecture**: switch to 「系統架構」, pick a branch and press 「打開架構」.
3. **Wait for it**: the page shows the current step. C# projects are built first, so the first run can take a few minutes. When it finishes the page turns into the graph; finished reports are listed under 「最近開過的報告」 and reopen with one click, without running again.

While a report is open, digua runs `git fetch` in the background every 5 minutes (and when you come back to the window). If the merge request or branch has new commits on origin, the status bar says so, for example "origin/develop has 3 new commits"; press "Analyze again" next to it to rebuild the report from the latest commits. Use the same button, or the one at the right of each row under 「最近開過的報告」, to rebuild a report after upgrading digua; reports made by an older digua are marked and rerun automatically the next time you analyze them. The fetch only updates `origin/` refs and leaves your working tree and local branches alone. Change the interval with `--freshness-interval <seconds>`; `0` turns the check off.

For how to read the graph, press the 「?」 at the top right of the page.

> [!WARNING]
> C# analysis runs the repository's MSBuild configuration, so only use it on repositories you trust.

## Advanced use

### Analyze from the command line

To choose the options yourself, or let an agent run it, make a report with `analyze` and open it with `serve --report`, skipping the start page.

```bash
git -C ~/work/shop fetch origin

~/tools/digua/digua analyze \
  --repo ~/work/shop \
  --base origin/main \
  --head origin/feature/xyz \
  --csharp-extractor ~/tools/digua/extractor/digua-extractor-csharp.dll \
  --typescript-extractor ~/tools/digua/extractor/digua-extractor-typescript.cjs \
  --out ~/digua-reports/feature-xyz

~/tools/digua/digua serve --report ~/digua-reports/feature-xyz
```

Give the target branch as `--base`; digua compares its merge-base with `--head`, so the result matches the diff on the merge request page. Give at least one extractor; when built from source, the paths are `extractors/csharp/src/Digua.Extractor.CSharp/bin/Release/net8.0/digua-extractor-csharp.dll` and `extractors/typescript/dist/digua-extractor-typescript.cjs`.

### The terminal in the page

When you open the page with `digua serve`, a terminal panel on the right runs your own `claude`, so your skills, CLAUDE.md and settings apply as usual; if `claude` is not on `PATH`, it opens `$SHELL`. To run another command, use `--terminal-command` (or the `DIGUA_TERMINAL_COMMAND` environment variable):

```bash
~/tools/digua/digua serve --terminal-command "claude --model opus"
```

The command is split on spaces and quotes are not supported; wrap arguments that contain spaces in a script. It runs in the analyzed repository (in `--report` mode, the directory you started `digua serve` in), starts the first time the panel opens, and reloading the page reattaches to the same session.

`claude` in the panel already knows digua: `digua serve` loads a digua skill for that session only with `--plugin-dir`, without touching your `~/.claude` or the project's settings. Ask it something like "show me the reporting architecture" and it reads the agent guide and runs the commands itself. The `digua` commands in the panel also need no `--report`: they read the report the page has open, and follow it when you open another one on the start page.

The buttons in the panel header dock it on the right or at the bottom and hide it, and restart the command after it exits; the button at the bottom of the icon rail on the left, or `` Ctrl+` ``, shows it again. Position, size and whether it is hidden are remembered. After `digua serve` restarts, reload old pages to reconnect. A `report.html` opened directly has no terminal.

### Share a report

`report.html` in the report folder opens on its own in a browser, offline; the other person does not need digua.

> [!CAUTION]
> `report.html` contains code excerpts and SQL from the repository, so only send it to people who can already see that repository.

### Commands for agents

> [!NOTE]
> **Coming soon.** Still being built; the commands may change.

| Command | Purpose |
|---|---|
| `digua context` | What you are looking at on the page and what you selected |
| `digua query symbol\|impact\|table\|route <name>` | A method, the impact of changing it, who reads or writes a table, the route of a page or API |
| `digua query search <keyword>` | Starting points for a focus: symbols, routes, tables and classes matching a keyword |
| `digua query deps [<unit>]` | One level of the layered dependency map: units, ranks per region, every edge, cycles, and edges that break the project's own boundary rules (dependency-cruiser) |
| `digua query mechanism "<seeds>"` | Grow a front-end mechanism from seeds: the storage and events it uses, what runs after a trigger, who writes it, and what static analysis cannot tell |
| `digua focus --seed <target> [--show card:<key>] [--expand …] [--select …] [--name <name>]` | Focus the architecture map: digua expands each seed down to tables and up to pages and APIs, and you can list cards, members and selections directly |
| `digua focus --clear` | Back to the full map |
| `digua note add --target <target> --text "…"` | Pin a note onto the page |

`--report <dir>` is optional: inside the terminal panel these commands read the report the page has open; elsewhere they use the report of the only running `digua serve`, and ask for `--report` when there are none or several. `digua context` prints the folder it read.

To give `claude` in your own terminal the same skill, run `digua skill install` once (it writes `~/.claude/skills/digua/SKILL.md`; `--dir .claude/skills` installs it for one project instead).

The full guide is [`docs/agent-guide.md`](docs/agent-guide.md), and `digua guide` prints it.

## Repository layout

| Path | Contents |
|---|---|
| `crates/core` | Comparison, tracing, SQL parsing and queries, with no IO |
| `crates/cli` | The `digua` command and the local `serve` server; `assets/report-template.html` is the bundled viewer |
| `extractors/csharp` | C# extractor (Roslyn) |
| `extractors/typescript` | TypeScript extractor (TypeScript Compiler API) |
| `viewer` | The page (Vue 3, Vite), bundled into one HTML file |
| `xtask` | `cargo xtask lint` and the module layer table |
| `schemas` | JSON Schemas for snapshots, notes and page selection |
| `fixtures` | Small projects for tests and the demo |
| `skills/digua` | The Claude Code skill `digua serve` loads into the terminal panel and `digua skill install` writes |
| `docs` | Architecture documentation, the agent guide, design plans |
