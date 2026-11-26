# Developer Knowledge Engine — Documentation Plan and Reference

What documentation this project needs, when each piece gets written, and the reference material that can be fixed now (glossary, data dictionary, command reference, templates).

Companion documents: [PLAN.md](PLAN.md), [ARCHITECTURE.md](ARCHITECTURE.md), [IMPLEMENTATION.md](IMPLEMENTATION.md), [TESTING.md](TESTING.md).

**Status of everything below:** the project described is planned, not built. Reference sections describe the intended behaviour after the relevant phase. Do not copy any of it into the README until the code exists.

---

## 1. The rule that governs all documentation here

**The documentation never says anything the code does not do.**

This project's subject is the gap between what documentation claims and what a repository contains. Its own README currently has that gap twice over: the GitHub version describes a wiki with folders that do not exist, and the older local version lists commands for files that do not exist ([PLAN.md](PLAN.md) §1.2). A reviewer will notice, and for this particular project it is disqualifying.

Three mechanisms enforce the rule:

1. **Quickstart commands are executed in CI** ([TESTING.md](TESTING.md) §9).
2. **Numbers in the README are generated** from `eval/results/` by a script, never typed.
3. **The tool is run on itself.** `dke drift Justinvcj/Developer-Knowledge-Engine` runs in CI from Phase 12, and an `unsupported` or `contradicted` verdict on its own README fails the build.

The third one is also the best single line in the project's pitch.

---

## 2. Documentation set

| Document | Audience | Purpose | Written in phase |
|---|---|---|---|
| `README.md` | Anyone, 60 seconds | What it is, proof it works, how to run it | 1 (honest stub), revised every phase, final in 20 |
| `docs/PLAN.md` | You, reviewers curious about process | Roadmap and honest status | Exists now |
| `docs/ARCHITECTURE.md` | Engineers | Design, data model, security architecture | Exists now; update when design changes |
| `docs/IMPLEMENTATION.md` | You | Build guide | Exists now; becomes historical |
| `docs/TESTING.md` | Engineers | How quality is checked | Exists now |
| `docs/DOCUMENTATION.md` | You | This file | Exists now |
| `docs/adr/NNNN-*.md` | Engineers | Why each significant decision was made | As decisions are made |
| `docs/THREAT_MODEL.md` | Security-minded reviewers | Threats, controls, tests | 19 (draft table already in ARCHITECTURE §8) |
| `docs/LIMITATIONS.md` | Everyone | What it cannot do and where it is wrong | Started in 10, final in 20 |
| `docs/BENCHMARK.md` | Engineers, ML reviewers | Method, results, error analysis | 13 |
| `docs/BENCHMARK_ENV.md` | Anyone reproducing | Hardware, model digests, timings | 9 |
| `docs/DATA_DICTIONARY.md` | Engineers | Every table and column | 3, extended per migration |
| `docs/CLI.md` | Users | Command reference | Generated from Typer in 6 onward |
| `docs/API.md` + `openapi.json` | Integrators | Endpoint reference | Generated in 17 |
| `docs/MCP.md` | Agent users | Tool list and client configuration | 17 |
| `docs/RELATED_WORK.md` | Reviewers | Similar tools and how this differs | 13, rechecked in 20 |
| `SECURITY.md` | Reporters | How to report a vulnerability | 19 |
| `CONTRIBUTING.md` | Contributors | Setup, tests, PR expectations | 20 |
| `CHANGELOG.md` | Users | What changed per version | From first tag |
| Docstrings | Engineers | Contract of each public function | With the code |

**What is deliberately absent:** a hosted docs site. Markdown rendered by GitHub is enough for a project of this size. A docs generator is another dependency and another thing to keep in sync.

---

## 3. README

### 3.1 README for Phase 1 (true today, after the restructure)

A stub this short is correct for the current state:

```markdown
# Developer Knowledge Engine

Early prototype. Collects README files from GitHub repositories, extracts technology
entities and relationships with an LLM, and stores them in SQLite.

**Status:** three pipeline stages work when run individually. There is no orchestrator,
no user interface, and no automated test suite yet. The roadmap is in docs/PLAN.md.

## Run

    uv sync
    cp .env.example .env        # add a GitHub token (optional) and an OpenAI key
    uv run python -m dke.db.init
    uv run python scripts/smoke_collect.py
    uv run python scripts/smoke_parse.py
    uv run python scripts/smoke_extract.py   # calls a paid API

## Licence

MIT
```

Adjust module paths to whatever Phase 1 actually produces, and run every line before committing.

### 3.2 README structure for Phase 20

Order matters. A reviewer decides in the first screen.

1. **Name and one sentence.**
   Suggested: *"Builds a technology graph from GitHub repositories in which every edge is either a parsed fact or a documentation claim with a verbatim quote — and reports where the two disagree."*
2. **One screenshot** of the explorer showing a claim, its quote, and its verdict.
3. **The result table**, generated: models × relations → precision, recall, F1, quote-rejection rate, with the corpus size and date in the caption.
4. **A drift report example** — the one for this repository's own old README.
5. **Quickstart** — five commands or fewer, CI-executed, working without any API key.
6. **How it works** — the two-layer diagram and three sentences. Link to ARCHITECTURE.
7. **Limitations** — the top five, inline, not hidden behind a link.
8. **Security** — two sentences and links to the threat model and CI checks. No superlatives.
9. **Related work** — one paragraph naming similar tools and the difference.
10. **Development** — how to run tests.
11. **Licence.**

### 3.3 Words to keep out of the README

| Do not write | Because | Write instead |
|---|---|---|
| "zero hallucinations" | Unprovable and false for any LLM system | "Every stored claim quotes its source verbatim; quote-rejection rate was N% on the benchmark" |
| "zero vulnerabilities", "100% secure" | Unprovable | "No open findings from CodeQL, Bandit, Semgrep, pip-audit, and Trivy on the release commit; threat model in docs/" |
| "first", "novel", "never seen before" | Not verified; similar tools exist | State what it does; cite related work |
| "production-ready", "enterprise-grade" | It is a single-user local tool | "Single-machine pipeline; see limitations" |
| "O(1)", "blazing fast", "scalable" | No measurement behind it | Measured throughput on named hardware |
| "AI-powered", "intelligent" | Says nothing | Name the model and what it is used for |
| Badges for unused tools | The exact defect this project detects | Badges only for CI status, licence, and Python version |

---

## 4. Glossary

Use these terms consistently in code, docs, and UI. Inconsistent vocabulary is how the claim/fact distinction erodes.

| Term | Meaning |
|---|---|
| **Repo** | A GitHub repository identified by `owner/name`. |
| **Slug** | The `owner/name` string, validated. |
| **Snapshot** | A repo at one commit SHA. All data is attached to a snapshot. |
| **Blob** | Normalised file content, stored once per SHA-256. |
| **Document** | A file path within a snapshot, pointing to a blob. |
| **Chunk** | A contiguous slice of a blob with a kind (prose, code, table, html) and heading path. |
| **Entity** | A technology or a repo: language, package, framework, service, tool, concept. Unique by name and type. |
| **Surface form** | The name as written in a source, before resolution. |
| **Alias** | A normalised surface form mapped to an entity. |
| **Implication** | An entity whose presence implies another (a client library implies its service). |
| **Fact** | A relationship read deterministically from a manifest, lockfile, container file, CI file, or import statement. Has a file and line. |
| **Claim** | A relationship stated in documentation, extracted by a model. Has a verbatim evidence quote with character offsets. |
| **Evidence quote** | The exact span of source text supporting a claim. Stored as offsets, not as a copy. |
| **Verdict** | The result of comparing a claim with the facts of the same snapshot. |
| **Supported** | A fact matches the claim, directly or through an implication. |
| **Unsupported** | The claim is checkable, the ecosystem is covered, and no fact matches. Not the same as false. |
| **Contradicted** | A fact explicitly conflicts with the claim. |
| **Unverifiable** | The relation cannot be checked from repository contents, or the parsers do not cover this repo. |
| **Undocumented** | A runtime fact with no corresponding claim. |
| **Drift** | The set of unsupported, contradicted, and undocumented items for a snapshot. |
| **Extraction run** | One execution of the extractor with a fixed model digest, prompt version, and schema version. |
| **Rejection** | A model-proposed claim discarded by verification, with a reason. |
| **Silver labels** | Evaluation labels derived automatically from facts. |
| **Gold labels** | Evaluation labels written by hand. |
| **Manifest-agreement rate** | Supported ÷ (supported + unsupported) on checkable claims. Reported instead of calling it precision. |
| **Stage** | One step of the pipeline, tracked per item in `stage_state`. |
| **Dead** | An item that failed a stage the maximum number of times and is no longer retried. |

---

## 5. Architecture Decision Records

One short file per decision in `docs/adr/`. Write it when the decision is made, not afterwards.

### 5.1 Template

```markdown
# NNNN — Title in the form of a decision

- Status: accepted | superseded by NNNN
- Date: YYYY-MM-DD

## Context
What forced a choice. Two to five sentences. Include the constraint (free tools,
single machine, untrusted input).

## Decision
What was chosen, in one or two sentences.

## Alternatives considered
Each with the honest reason it lost. Include "do nothing".

## Consequences
What becomes easier. What becomes harder. What would make this decision wrong.
```

### 5.2 ADRs this plan already implies

| # | Decision | Phase |
|---|---|---|
| 0001 | Separate claims from facts in storage and in the UI | 3 |
| 0002 | SQLite single file; no server database | 3 |
| 0003 | Plain SQL with a migration runner; no ORM | 3 |
| 0004 | Every document is pinned to a commit SHA | 4 |
| 0005 | Store original text; chunks and quotes are offsets | 5 |
| 0006 | `setup.py` and all repository code are never executed | 7 |
| 0007 | Local models through Ollama as the default provider | 9 |
| 0008 | No LLM orchestration framework | 9 |
| 0009 | Reject claims whose quote is not an exact substring; no fuzzy matching | 10 |
| 0010 | Do not store model self-reported confidence | 10 |
| 0011 | Entity merges are never automatic | 11 |
| 0012 | Missing parser coverage yields `unverifiable`, not `unsupported` | 12 |
| 0013 | How declared-but-not-imported dependencies are reported | 12 |
| 0014 | CI replays cached model responses; no live inference in CI | 13 |
| 0015 | No graph database; NetworkX in memory | 15 |
| 0016 | No vector database; brute-force similarity | 16 |
| 0017 | Read-only API with no authentication | 17 |
| 0018 | Static frontend with strict CSP instead of a server-rendered app | 18 |

Each of these has its reasoning sketched in [ARCHITECTURE.md](ARCHITECTURE.md) §7. An ADR that says "I chose X because I already knew it" is acceptable and more believable than an invented comparison.

---

## 6. Data dictionary (target schema)

Full DDL is in [ARCHITECTURE.md](ARCHITECTURE.md) §5. This is the reader-facing summary that becomes `docs/DATA_DICTIONARY.md`.

| Table | One row is | Key columns | Written by |
|---|---|---|---|
| `repos` | A repository | `owner`, `name`, `etag` | collect |
| `snapshots` | A repo at a commit | `commit_sha`, `ref_name`, `tree_truncated` | collect |
| `blobs` | Unique file content | `content_sha256`, `content` | collect |
| `documents` | A path in a snapshot | `path`, `kind`, `content_sha256` | collect |
| `chunks` | A slice of a blob | `kind`, `heading_path`, `start_char`, `end_char`, `flags` | parse |
| `entities` | A technology or repo | `canonical_name`, `entity_type`, `purl`, `resolved` | facts, extract, resolve |
| `entity_aliases` | A known name for an entity | `alias`, `source` | resolve |
| `entity_implies` | Client library → service | `from_id`, `to_id` | resolve |
| `facts` | A parsed relationship | `relation`, `source_kind`, `scope`, `line_start` | facts |
| `extraction_runs` | One extractor execution | `model_digest`, `prompt_version`, `rejected_json` | extract |
| `llm_cache` | A cached model response | `cache_key` | llm |
| `claims` | A quoted relationship | `relation`, `raw_object`, `evidence_start`, `evidence_end` | extract |
| `verdicts` | A judgement | `status`, `rule_id`, `explanation` | reconcile |
| `stage_state` | Progress of one item in one stage | `status`, `attempts`, `last_error` | pipeline |
| `schema_migrations` | An applied migration | `version` | migrate |

**Invariants worth documenting, because each has a test:**

- `blob.content[chunk.start_char : chunk.end_char]` is the chunk text.
- `blob.content[claim.evidence_start : claim.evidence_end]` is the evidence quote and contains the claim's `raw_object` case-insensitively.
- Every claim has exactly one verdict per reconciler version.
- Every fact and claim belongs to exactly one snapshot.

---

## 7. Command reference (planned)

Generated from the Typer app once it exists. Until then this is the intended interface.

| Command | Does | Phase |
|---|---|---|
| `dke db migrate` | Create or upgrade the database | 3 |
| `dke collect --repos FILE` | Fetch snapshots and files | 4 |
| `dke parse` | Chunk documents | 5 |
| `dke run --repos FILE` | Run every stage in order | 6 |
| `dke status` | Counts by stage and status; dead items with errors | 6 |
| `dke facts` | Parse manifests, containers, CI, imports | 7–8 |
| `dke extract [--model M] [--max-calls N]` | Extract and verify claims | 9–10 |
| `dke resolve` / `dke resolve suggest` | Resolve entities; list merge candidates | 11 |
| `dke reconcile` | Compute verdicts | 12 |
| `dke drift OWNER/NAME [--format text\|json\|markdown]` | Print the drift report | 12 |
| `dke eval [--replay]` | Compute benchmark metrics | 13 |
| `dke history OWNER/NAME ENTITY` | Timeline across snapshots | 14 |
| `dke stats` | Corpus-level tables | 15 |
| `dke search QUERY` / `dke ask QUESTION` | Hybrid search; cited answer | 16 |
| `dke serve` / `dke mcp` | Start the API; start the MCP server | 17 |
| `dke export --out DIR` | Write the static bundle | 18 |

**Environment variables** (prefix `DKE_`)

| Variable | Default | Meaning |
|---|---|---|
| `DKE_DB_PATH` | `data/dke.db` | SQLite file |
| `DKE_GITHUB_TOKEN` | unset | Optional. A fine-grained token with read-only access to public repositories is sufficient. |
| `DKE_LLM_BASE_URL` | `http://127.0.0.1:11434` | Model endpoint; must be loopback unless overridden |
| `DKE_LLM_MODEL` | none | Model name; required for `extract` |
| `DKE_ALLOW_REMOTE_LLM` | `false` | Permit a non-loopback endpoint |
| `DKE_MAX_FILE_BYTES` | `512000` | Per-file download cap |
| `DKE_MAX_REPO_BYTES` | `5000000` | Per-repo download cap |
| `DKE_HTTP_TIMEOUT_S` | `20` | Read timeout |

**Exit codes:** `0` success · `1` completed with failed items · `2` configuration error.

---

## 8. Templates for the documents written later

### 8.1 `docs/LIMITATIONS.md`

Start from [ARCHITECTURE.md](ARCHITECTURE.md) §11. Each entry has three parts:

```markdown
## Unsupported does not mean false
**What happens:** a claim is marked unsupported when no manifest or import evidence is found.
**Why it can be wrong:** vendored code, optional extras, monorepo sub-packages, system packages.
**Measured:** in a manual audit of 100 verdicts on <date>, N of M unsupported verdicts
were wrong. (eval/results/verdict_audit_<date>.md)
```

The "Measured" line is what makes a limitations page credible. Leave it as "not yet measured" until it is.

### 8.2 `docs/BENCHMARK.md`

1. **Question** — what is being measured, in one sentence.
2. **Corpus** — how repos were chosen, the list with commit SHAs, and what the selection excludes.
3. **Labels** — silver and gold definitions; who annotated; annotation guidelines; known bias.
4. **Systems** — each model with digest, quantization, prompt version.
5. **Environment** — hardware, OS, runtime version.
6. **Metrics** — definitions, including manifest-agreement rate and why it is not called precision.
7. **Results** — generated table with confidence intervals.
8. **Error analysis** — the most frequent failure types with one real example each.
9. **Threats to validity** — small corpus, one annotator, English only, hand-picked repos.
10. **Reproduce** — exact commands.

### 8.3 `docs/RELATED_WORK.md`

For each related tool: what it does, in its own terms; what this project does differently; what it does better than this project. Tools found on 2026-11-16 that belong here, none of which I have evaluated: README Clew, `@whenlabs/stale`, RealityLint, LyingDocs, spec-drift, and general LLM graph builders such as GraphRAG and `knowledge-graph-maker`. Open each one and read it before writing this page. If one of them already does what this project does, say so and adjust the pitch.

### 8.4 `SECURITY.md`

```markdown
# Security Policy

## Reporting
Please report vulnerabilities through GitHub's private vulnerability reporting on this
repository. Do not open a public issue.

## Scope
The pipeline, the API, the MCP server, and the static explorer in this repository.

## Out of scope
Vulnerabilities in analysed third-party repositories. Findings that require an attacker
to already control the machine running the pipeline.

## What to expect
This is a personal project maintained by one person. I aim to acknowledge reports within
a week.

## Design notes
See docs/THREAT_MODEL.md. In short: repository content and model output are treated as
untrusted; nothing from an analysed repository is executed; read surfaces cannot write.
```

Promise only response times you will keep.

### 8.5 `docs/THREAT_MODEL.md`

Copy the table from [ARCHITECTURE.md](ARCHITECTURE.md) §8.3 and add two columns: the path of the test file, and status (`implemented`, `planned`, `accepted risk`). An honest `planned` is better than an empty cell.

---

## 9. Code documentation standards

- **Docstrings on public functions** state the contract: inputs, output, errors raised, and any invariant. One to five lines. No restating of the signature.
- **Comments explain why**, not what. Good: `# 403 without rate-limit headers is a real permission error; keep going (see ADR 0004)`.
- **Type hints everywhere**, checked by mypy in strict mode. Types are documentation that cannot go stale.
- **Prompt files are documentation too.** Each has a version in its filename and a changelog entry when it changes, because a prompt change invalidates benchmark results.
- **Module-level docstring** in each package's `__init__.py`: two sentences on what the package owns and what it must not do (for example, "`dke.facts` never calls a model and never executes repository code").

---

## 10. Documentation tasks per phase

| Phase | Documentation deliverable |
|---|---|
| 1 | README replaced with the honest stub (§3.1). `.env.example` matches the code. |
| 2 | Environment variable table in README. |
| 3 | `DATA_DICTIONARY.md` started. ADRs 0001–0003. |
| 4 | ADR 0004. README notes rate limits and token scope. |
| 5 | ADR 0005. |
| 6 | `CLI.md` generated. README quickstart becomes `dke run`. |
| 7 | ADR 0006. List of supported manifest formats in README, with what is skipped. |
| 8 | Note on the meaning of "no static import found". |
| 9 | `BENCHMARK_ENV.md`. ADRs 0007–0008. Setup instructions for the local model. |
| 10 | ADRs 0009–0010. `LIMITATIONS.md` started. |
| 11 | ADR 0011. Alias coverage statement. |
| 12 | ADRs 0012–0013. First drift report committed as an example. Self-check enabled in CI. |
| 13 | `BENCHMARK.md`, `RELATED_WORK.md`. README result table generated. ADR 0014. |
| 14 | Section on history in README with one real timeline. |
| 15 | ADR 0015. Corpus description next to every statistic. |
| 16 | ADR 0016. |
| 17 | `API.md`, `openapi.json`, `MCP.md`. ADR 0017. |
| 18 | Screenshot. ADR 0018. Keyboard and screen-reader notes for the explorer. |
| 19 | `THREAT_MODEL.md`, `SECURITY.md`, `SECURITY_SETTINGS.md`, exception register. |
| 20 | Final README (§3.2), `CONTRIBUTING.md`, `CHANGELOG.md`, write-up, demo recording. |

---

## 11. Presenting this in a hiring context

Opinion, not fact. I cannot predict what a specific reviewer values.

**What to lead with**

- The self-check: "the tool flagged my own README; here is the commit where I fixed it." It is concrete, slightly self-deprecating, and proves the tool works.
- The benchmark table with its caveats.
- The threat model, particularly the argument for why prompt injection gains an attacker little in this design ([ARCHITECTURE.md](ARCHITECTURE.md) §8.4).

**What to be ready to answer**

- *Why not LangChain or a vector database?* Have the ADR.
- *How do you know the extraction is right?* The benchmark, and the list of ways it is wrong.
- *What happens if a README contains malicious instructions?* Walk through the verification step and show the injection test corpus.
- *What would you do differently?* Have a real answer. Entity resolution will probably supply one.
- *Did you use AI to build it?* Answer truthfully. Being able to explain every design decision and every test matters more than who typed it. If you cannot explain a part, do not ship that part until you can.

**What undermines it**

- Any README claim that does not hold when someone runs it.
- A commit history with one giant commit. Twenty phase-sized pull requests tell a better story.
- Calling it finished when it is not. "Phases 1–13 complete; 14–18 are designed and not built" is a strong, honest status line.

**Résumé line, once it is true**

> Built a pipeline that extracts technology claims from GitHub documentation with local LLMs, verifies each against a verbatim source quote, and reconciles them with dependency facts parsed from manifests; benchmarked N models on M repositories (best F1: X on `depends_on`); threat-modelled, with CI enforcing static analysis, dependency audit, and prompt-injection regression tests.

Fill in N, M, and X from `eval/results/`. Do not write the line until those numbers exist.
