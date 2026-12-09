# digua

[繁體中文](README.zh-TW.md) ・ [Quick start](#quick-start) ・ [What is supported](#what-is-supported)

digua reads a repository on your machine and draws how the code runs from pages and APIs down to tables and external services, as a graph you can click through in the browser. Use it to review merge requests, or to find your way around an unfamiliar project.

![Start page: remembered projects on the left; the selected project's merge requests, architecture and recent reports on the right](docs/images/start-page.png)

> [!NOTE]
> The projects, merge requests and tables in the screenshots and animations are the fictional shop in `fixtures/demo`, not a real system.

## Contents

- [What it is for](#what-it-is-for)
  - [Reviewing a merge request](#reviewing-a-merge-request)
  - [Seeing the architecture](#seeing-the-architecture)
  - [Reviewing with an AI agent](#reviewing-with-an-ai-agent)
- [What is supported](#what-is-supported)
  - [What it cannot trace](#what-it-cannot-trace)
- [Quick start](#quick-start)
  - [Prerequisites](#prerequisites)
  - [Download](#download)
  - [Start it](#start-it)
  - [First run](#first-run)
- [Advanced use](#advanced-use)
  - [Analyze from the command line](#analyze-from-the-command-line)
  - [Share a report](#share-a-report)
  - [Commands for agents](#commands-for-agents)
- [Repository layout](#repository-layout)
- [Development](#development)
  - [Releases](#releases)
- [The name](#the-name)

## What it is for

### Reviewing a merge request

A diff only shows the lines that changed. After a change to `OrderRepository.SaveAsync`, finding the pages and APIs that reach it and the tables it finally writes used to mean grepping your way back by hand.

digua reads both versions of the merge request, traces every change up to the pages, APIs and jobs that reach it, and down to the tables it reads or writes and the external services it calls.

![MR review: from the page down to the back end; clicking a changed method draws its callers and callees](docs/images/trace.gif)

### Seeing the architecture

Without comparing anything, digua reads one branch and draws the projects, folders and classes, and how each page and API reaches tables and external services. Useful when you take over an unfamiliar project, or want to know which pages pass through the service you are about to change.

![Architecture: a map of projects, folders and classes](docs/images/architecture.png)

Check an entry point on the left and the focus pane lays that route out in four columns: page, API, back end, tables:

![Checking a route lays it out as page → API → back end → tables](docs/images/route.gif)

### Reviewing with an AI agent

You look at the page; the agent queries the same data from the terminal with `digua query` and `digua context`, and pins its conclusions back onto the page as notes. See [Commands for agents](#commands-for-agents).

## What is supported

| Language | How it is analyzed | Entry points it recognizes |
|---|---|---|
| C# (.NET) | Roslyn; the repository must `dotnet restore` | ASP.NET controllers, Minimal APIs, GraphQL resolvers, `Main`, `BackgroundService` |
| TypeScript/JavaScript (React) | TypeScript Compiler API; the repository's `node_modules` is not needed | react-router pages |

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
| Run digua | Linux x64, git |
| Analyze C# | .NET SDK 8.0.100 or later; `dotnet restore` must reach the NuGet feeds the repository uses |
| Analyze TypeScript/JavaScript | Node 20 or later; the repository's `node_modules` is not needed |
| List merge requests (optional) | `glab` or `gh`, logged in |

dotnet does not have to be on PATH: digua also looks in `$DOTNET_ROOT`, `~/.dotnet` (where the official install script puts it), `/usr/share/dotnet`, `/usr/lib/dotnet` and `/usr/local/share/dotnet`.

### Download

Download `digua-linux-x64.tar.gz` from [Releases](https://github.com/coco40725/digua/releases/latest). It unpacks to the `digua` binary and an `extractor/` folder with both extractors.

```bash
mkdir -p ~/tools/digua
tar -xzf digua-linux-x64.tar.gz -C ~/tools/digua
```

You do not have to pass the extractors: digua looks in the `extractor/` folder next to the binary.

<details>
<summary>Or build from source</summary>

You need Rust (`rust-toolchain.toml` pins the version), .NET SDK 10.0.100 or later and Node 22.18 or later.

```bash
cargo build --release
dotnet build extractors/csharp/Digua.Extractor.CSharp.sln -c Release
npm ci --prefix extractors/typescript && npm run build --prefix extractors/typescript
```

The binary is `./target/release/digua`; digua finds the extractors in this repository's build outputs.

</details>

### Start it

```bash
~/tools/digua/digua serve        # built from source: ./target/release/digua serve
```

The first line printed is the URL, `http://127.0.0.1:5310/` by default; open it in a browser. digua listens on the local machine only; if the port is taken, add `--port <number>`.

### First run

1. **Add a project**: press 「從資料夾加入專案」 on the left, click through folders to a repository marked `git`, and press 「選這個」. On WSL, the C: and D: drives are shortcuts at the top. The left column remembers projects after that.
2. **Choose what to look at**:
   - **Review a merge request**: paste its link at the top right (GitLab `…/-/merge_requests/12` or GitHub `…/pull/12`), merged ones included; or pick from the merge request list, or fill in two branches yourself.
   - **See the architecture**: switch to 「系統架構」, pick a branch and press 「打開架構」.
3. **Wait for it**: the page shows the current step. C# projects are built first, so the first run can take a few minutes. When it finishes the page turns into the graph; finished reports are listed under 「最近開過的報告」 and reopen with one click, without running again.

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

### Share a report

`report.html` in the report folder opens on its own in a browser, offline; the other person does not need digua.

> [!CAUTION]
> `report.html` contains code excerpts and SQL from the repository, so only send it to people who can already see that repository.

### Commands for agents

| Command | Purpose |
|---|---|
| `digua context --report <dir>` | What you are looking at on the page and what you selected |
| `digua query symbol\|impact\|table\|route <name> --report <dir>` | A method, the impact of changing it, who reads or writes a table, the route of a page or API |
| `digua note add --report <dir> --target <target> --text "…"` | Pin a note onto the page |

The full guide is [`docs/agent-guide.md`](docs/agent-guide.md).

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
| `docs` | Architecture documentation, the agent guide, design plans |

## Development

Before sending changes, run:

```bash
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo xtask lint
cargo test --workspace
cargo deny check
```

After changing `viewer/`, run `npm run check`, `npm run lint`, `npm test` and `npm run build` in `viewer/`, and commit the rebuilt `crates/cli/assets/report-template.html` with it; CI checks that the two match.

The code has no comments; the reasons behind it are in [`docs/arc42/`](docs/arc42/README.md), with each decision's reasons and costs in chapter 9.

### Releases

Version numbers and releases are handled by [release-please](https://github.com/googleapis/release-please), based on the Conventional Commits prefixes:

| Commit | Version (before 1.0) |
|---|---|
| `fix:` | `0.1.0` → `0.1.1` |
| `feat:` | `0.1.0` → `0.2.0` |
| `feat!:` or `BREAKING CHANGE` in the body | `0.1.0` → `0.2.0` |
| `docs:`, `chore:`, `build:`, `test:` | no release |

1. On every push to main, release-please opens a "chore(main): release x.y.z" pull request, or updates the open one. It holds the new version (`Cargo.toml`, `Cargo.lock`) and `CHANGELOG.md`.
2. To release, merge that pull request.
3. The merge tags `vx.y.z`, creates the GitHub release, then builds `digua-linux-x64.tar.gz` and attaches it.

You never tag by hand. The setup is in `release-please-config.json` and `.github/workflows/release.yml`.

## The name

digua means sweet potato. The vine grows above ground and the tubers are buried; pull the vine and a whole string comes up with it. A merge request's diff is the vine you can see; the affected call chains, entry points and tables are the sweet potatoes underneath.
