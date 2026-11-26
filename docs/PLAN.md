# Developer Knowledge Engine — Plan

Written 2026-11-16 after reading every tracked file in this repository (13 files, 765 lines) and the two newer commits on `origin/main`.

Companion documents: [ARCHITECTURE.md](ARCHITECTURE.md), [IMPLEMENTATION.md](IMPLEMENTATION.md), [TESTING.md](TESTING.md), [DOCUMENTATION.md](DOCUMENTATION.md).

## How to read the honesty labels

Every factual statement in these five documents falls into one of three groups:

- **[read]** — I read it in this repository. File and line are given.
- **[searched]** — I confirmed it with a web search on 2026-11-16. Search snippets, not the primary page, unless stated.
- **[recall]** — From my training knowledge, not re-checked today. Verify before you rely on it. Free-tier limits and library APIs change.

Anything about the future (effort, what a recruiter will think, which model will perform best) is an estimate and is labelled as one.

---

## 1. Where the project actually stands

### 1.1 What exists and works

| Piece | File | What it does |
|---|---|---|
| Schema | [src/init_db.py](../src/init_db.py) | Creates three SQLite tables: `raw_documents`, `graph_nodes`, `graph_edges`. |
| Collector | [src/collector/github_scraper.py](../src/collector/github_scraper.py) | Fetches one README per repo from the GitHub REST API and stores it. |
| Parser | [src/parser/text_cleaner.py](../src/parser/text_cleaner.py) | Markdown → HTML → plain text, whitespace collapsed. |
| Extractor | [src/engine/extractor.py](../src/engine/extractor.py) | Sends text to OpenAI `gpt-4o-mini`, gets nodes and edges through a Pydantic schema, writes them to SQLite. |

That is the whole system: about 445 lines of pipeline code. The SQL is parameterized throughout, the Pydantic schema uses `Literal` types to constrain the model, and each stage tracks its own progress flag. Those are sound instincts.

### 1.2 What the README claims that is not true

There are two READMEs, and neither describes the code.

**The README on GitHub (`origin/main`, commit `7a8564a`)** describes a different product: a "centralized wiki" of ADRs, DevOps runbooks, and API definitions, with folders `ADRs/`, `Runbooks/`, `APIs/`, `Setup/`. None of those folders exist. It does not mention Python, the scraper, the LLM, or the graph. A reviewer who opens the repo sees a wiki pitch on top of an ETL pipeline. **[read]**

**The README in this local clone (commit `1a2720e`, two commits behind)** describes the right product but overstates it: **[read]**

| Claim | Reality |
|---|---|
| `python pipeline.py` | No such file. |
| `streamlit run app.py` | No such file. `streamlit` is in `requirements.txt` and never imported. |
| "Constructs an interconnected, interactive graph utilizing NetworkX" | `networkx` is in `requirements.txt` and never imported. |
| "Visual Interface" | None exists. |
| "Ensures zero hallucinations in graph structure" | Pydantic checks the *shape* of the output. It cannot check whether an edge is true. |
| "O(1) queryable structure" | Not a meaningful claim for this design. |
| `.env` needs `OPENAI_API_KEY` | [.env.example](../.env.example) lists only `GITHUB_TOKEN`. |

This matters more than any bug. A reviewer who clones the repo and runs the documented command gets `No such file` in under a minute. Phase 1 fixes this first.

The irony is useful: the tool this plan builds would flag this repository's own README. That becomes the first demo.

### 1.3 Defects found by reading the code

| # | Where | Defect | Consequence |
|---|---|---|---|
| D1 | [extractor.py:91-93](../src/engine/extractor.py) | If the model refuses, `parsed` is `None`; `.nodes` raises; the `except` rolls back and the document is never marked. | Combined with `LIMIT 3` and no `ORDER BY` at line 57, three failing documents can be re-selected on every run and block the queue. |
| D2 | [extractor.py:68](../src/engine/extractor.py) | Input is cut to the first 3,000 characters. | Most of a real README, including install and architecture sections, is never seen. |
| D3 | [extractor.py:57](../src/engine/extractor.py) | `LIMIT 3` per run, no loop. | The pipeline cannot process a corpus without being re-run by hand. |
| D4 | [extractor.py:80](../src/engine/extractor.py) | Model is hard-coded to a paid API. | Conflicts with the free-tools goal and makes results unreproducible when the model changes. |
| D5 | [extractor.py:106-109](../src/engine/extractor.py) | `entity_name` is globally unique and `INSERT OR IGNORE` keeps the first type seen. | "go" the language and "go" the game, or "react" as framework vs. concept, collapse into whichever arrived first. |
| D6 | [extractor.py:142-143](../src/engine/extractor.py) | Edges whose nodes are missing are dropped at `debug` level. | Silent data loss. |
| D7 | [extractor.py:24](../src/engine/extractor.py) | `confidence_score` is the model's own guess. | It is stored as if it were a measurement. It is not calibrated against anything. |
| D8 | [extractor.py:81-87](../src/engine/extractor.py) | Scraped text goes straight into the prompt. | A README can contain instructions aimed at the model (prompt injection). No evidence is stored, so a poisoned edge cannot be traced. |
| D9 | [github_scraper.py:48](../src/collector/github_scraper.py) | `requests.get` has no `timeout`. | A stalled connection hangs the run forever. |
| D10 | [github_scraper.py:44](../src/collector/github_scraper.py) | `repo_full_name` is interpolated into the URL unvalidated. | Input such as `../../user` changes which API path is called. |
| D11 | [github_scraper.py:83-89](../src/collector/github_scraper.py) | Any 403 is treated as a rate limit and aborts the whole run. | A single private or blocked repo stops everything. |
| D12 | [github_scraper.py:75](../src/collector/github_scraper.py), [init_db.py:29](../src/init_db.py) | `url UNIQUE` is the dedupe key and no commit SHA is stored. | A README is fetched once and never refreshed; you cannot say which version an edge came from. |
| D13 | [init_db.py:21](../src/init_db.py) | `PRAGMA foreign_keys = ON` is set only on the init connection. SQLite applies it per connection. | The other three modules run with foreign keys unenforced. **[recall, well-established SQLite behaviour]** |
| D14 | [text_cleaner.py:24](../src/parser/text_cleaner.py), [extractor.py:45](../src/engine/extractor.py) | Schema changes are `ALTER TABLE` calls inside `try/except` in two different modules. | Running the extractor on a fresh DB before the parser fails on the missing `cleaned_content` column. |
| D15 | [text_cleaner.py:47-54](../src/parser/text_cleaner.py) | `markdown.markdown()` is called with no extensions, then all structure is flattened to one line. | Fenced code blocks, tables, and headings are lost. Install commands and code become indistinguishable from prose. |
| D16 | [test_pipeline.py](../test_pipeline.py), [test_parser.py](../test_parser.py), [test_extractor.py](../test_extractor.py) | No assertions. They hit the live GitHub API, the real database, and the paid OpenAI API. | `pytest` would collect two of them and run live network calls. There is no test suite. |
| D17 | [requirements.txt](../requirements.txt) | No versions pinned. | Builds are not reproducible; a compromised or breaking release installs silently. |
| D18 | [main.py](../main.py) | Empty file. | Dead entry point. |
| D19 | all modules | `logging.basicConfig` at import time in every module; no `__init__.py`; no CI; no lint or type config. | Works only when run from the repo root. |

### 1.4 Honest assessment as a portfolio piece today

As it stands this is a weekend prototype with a README that does not match it. It would not help in a hiring process and the README mismatch could hurt. The underlying idea is fine. The gap is engineering depth and one defensible, measured result.

---

## 2. Can this be "never seen before"?

**No, and I will not claim otherwise.**

Turning text into a knowledge graph with an LLM is one of the most crowded project categories that exists. Microsoft GraphRAG, LightRAG, Neo4j's LLM Graph Builder, LangChain's graph transformers, Graphiti, and Cognee all do it **[recall]**. Smaller libraries such as `knowledge-graph-maker` and `textgraphs` do it too **[searched]**.

My first idea for a differentiator was "compare what a README claims against what the manifests prove". I searched for it and it is also taken. `README Clew`, `@whenlabs/stale`, `RealityLint`, `LyingDocs`, and `spec-drift` all check documentation against repository reality for a single repo **[searched; I have not opened or evaluated any of them]**.

So here is what is left, stated carefully.

### 2.1 The angle that is defensible

**An evidence-carrying technology graph with a measured error rate.**

1. **Two separate layers.** *Claims* are what documentation says, extracted by an LLM. *Facts* are what manifests, lockfiles, imports, and CI files prove, extracted by deterministic parsers. They are never mixed in one table.
2. **Every claim carries a verbatim quote and character offsets.** The pipeline rejects any claim whose quote is not an exact substring of the source. This is a mechanical check, not a prompt instruction.
3. **Every claim gets a verdict** by comparing it against the facts layer: `supported`, `unsupported`, `contradicted`, or `unverifiable`. Facts with no matching claim are `undocumented`.
4. **The facts layer doubles as free ground truth.** That makes it possible to publish precision and recall for each local model on the checkable relation types, with a reproducible harness.
5. **Time.** Snapshots at release tags show when a claim became stale.
6. **Corpus scale.** Aggregated across hundreds of repos, this answers questions the single-repo linters do not: which technologies are most often claimed but not used, which are used but never documented, how drift correlates with repo age.

**What I can honestly say about novelty:** in two web searches I did not find a project that combines all six. That is weak evidence. Two searches cannot prove absence, and something similar may well exist. Do not write "first" or "novel" in the README. Write what it does and show the numbers.

### 2.2 What actually gets people hired

This is opinion, labelled as such. Uniqueness is rarely what a reviewer rewards. What reads as senior:

- A README whose every command works on a clean machine.
- A measured result with its limitations stated ("model X reaches 0.81 precision on `depends_on`; here is where it fails").
- A threat model that names real threats for *this* system and shows the control for each.
- Tests that run offline in seconds, and CI that is green.
- Evidence of decisions: short ADRs that say what was rejected and why.

A finished, honest eight-phase project beats an abandoned twenty-phase one. Section 5 marks the cut lines.

### 2.3 About "zero security vulnerabilities"

Nobody can truthfully promise that, and a reviewer with security experience will distrust the phrase. What is achievable and verifiable:

- A written threat model with a control and a test for each threat.
- Zero *known* vulnerabilities in dependencies at release time, enforced by CI.
- Zero open findings from the static analysers at release time, enforced by CI.
- A small attack surface by design (read-only API, static frontend, no user accounts, LLM with no tools).

The README should say exactly that, with links to the passing checks.

---

## 3. Free tools this plan relies on

No phase requires a paid service. Status column says how sure I am.

| Need | Tool | Free how | Status |
|---|---|---|---|
| LLM inference | Ollama running a local open-weight model | Runs on your machine | Structured output via a JSON schema in the `format` field **[searched]** |
| LLM fallback | Any OpenAI-compatible endpoint with a free tier | Rate-limited free tiers | **[recall]** Limits change often. Check the provider's page on the day. Not required. |
| Source data | GitHub REST API | 60 requests/hour unauthenticated, 5,000 with a token | **[recall]** |
| Package metadata | deps.dev API v3 | Free, stable version recommended by its docs | Free **[searched]**; auth requirement not confirmed in snippets |
| Vulnerability data | OSV.dev | Free API | **[recall]** |
| Storage | SQLite with FTS5 | Built into Python | **[recall]** |
| Vector search | `sqlite-vec` extension, or brute-force NumPy | Open source | **[recall]** Pre-1.0 last I knew. Brute force is fine below ~100k chunks. |
| Graph analytics | NetworkX | Open source | Already in `requirements.txt` **[read]** |
| Graph database | *None.* | — | Kuzu, the obvious embedded choice, was archived on 2025-10-10 **[searched]**. SQLite recursive CTEs plus NetworkX are enough. |
| Markdown parsing | `markdown-it-py` | Open source | **[recall]** Exposes source line maps per token. |
| HTTP | `httpx` | Open source | **[recall]** |
| CLI | Typer | Open source | **[recall]** |
| API | FastAPI | Open source | **[recall]** |
| Agent interface | MCP Python SDK | Open source | **[recall]** Read the current SDK docs before coding. |
| Graph UI | Cytoscape.js on a static page | Open source | **[recall]** |
| Packaging | `uv`, `pyproject.toml` | Open source | **[recall]** |
| Lint / types | Ruff, mypy | Open source | **[recall]** |
| Tests | pytest, Hypothesis, respx | Open source | **[recall]** |
| CI | GitHub Actions | Free for public repositories | **[recall]** |
| Security scanning | CodeQL, Dependabot, Bandit, pip-audit, Gitleaks, Semgrep CE, Trivy, OpenSSF Scorecard | Free for public repositories | **[recall]** |
| Hosting | GitHub Pages (static explorer) | Free for public repositories | **[recall]** |

**Unknown that affects you directly:** I do not know your hardware. A laptop with 8 GB RAM and no GPU can run small quantized models (roughly 1–4 billion parameters) slowly. Extraction over hundreds of READMEs could take hours. Phase 9 includes a response cache so that cost is paid once.

---

## 4. The twenty phases

Each phase lists: the goal, why it is needed (tied to a defect above where one applies), the work, what "done" means, the honest risk, and a rough effort estimate for one person working part-time. Estimates are guesses.

Implementation detail for every phase is in [IMPLEMENTATION.md](IMPLEMENTATION.md). Tests for every phase are in [TESTING.md](TESTING.md).

---

### Phase 1 — Honest baseline and packaging

**Goal.** Make the repository tell the truth and install like a real Python package.

**Why.** Section 1.2. Also D17, D18, D19.

**Work.**
1. Pull the two commits from `origin/main`, then replace the README with a short accurate one: what exists today, what is planned, exact commands that work. Remove the wiki description and the four phantom folders. Remove badges for tools that are not used yet.
2. Move code to an installable package `src/dke/` with `__init__.py` files. Delete the empty `main.py`.
3. Replace `requirements.txt` with `pyproject.toml`. Use `uv` to produce a lockfile with hashes.
4. Remove `streamlit` and `networkx` from dependencies until code imports them.
5. Add Ruff (lint and format), mypy in strict mode for new code, and pre-commit hooks including Gitleaks.
6. Move the three `test_*.py` scripts to `scripts/` and rename them `smoke_*.py`. They are manual smoke scripts, not tests.
7. Add `OPENAI_API_KEY` handling to `.env.example` only if it is still used; Phase 9 removes the need.
8. Add a minimal CI workflow: install, lint, type-check.

**Done when.** A fresh clone followed by the README's commands succeeds on a clean machine. CI is green. `grep` finds no README claim that lacks code.

**Risk.** None technical. The risk is skipping it because it is not exciting.

**Effort.** 1–2 days.

---

### Phase 2 — Configuration, logging, and error model

**Goal.** One place for settings, one logging setup, and typed errors instead of `except Exception`.

**Why.** D19. Every module currently configures logging on import and swallows broad exceptions, which is how D1 and D6 stay invisible.

**Work.**
1. `dke.config.Settings` using `pydantic-settings`: database path, GitHub token (as `SecretStr`), LLM endpoint, model name, size limits, allowed hosts. Fail at startup with a clear message when a required value is missing.
2. One `configure_logging()` called from the CLI entry point only. Structured key-value logs. A redaction filter that masks anything matching a token pattern.
3. An exception hierarchy: `DkeError` → `CollectError`, `RateLimited`, `ParseError`, `LlmError`, `LlmRefusal`, `SchemaViolation`, `StorageError`.
4. A rule in code review: no bare `except Exception` outside the top-level stage runner.

**Done when.** Running any command with a missing setting prints one actionable line. A test proves a token never appears in log output.

**Risk.** Over-engineering. Keep `Settings` under about 60 lines.

**Effort.** 1 day.

---

### Phase 3 — Storage layer v2 with migrations and provenance

**Goal.** A schema that can answer "where did this edge come from, exactly?" and evolves through numbered migrations.

**Why.** D5, D12, D13, D14. The current three tables cannot represent versions, evidence, or the claim/fact split.

**Work.**
1. A connection factory that always sets `foreign_keys=ON`, `journal_mode=WAL`, and `busy_timeout`. Nothing else in the codebase calls `sqlite3.connect`.
2. A tiny migration runner: numbered `.sql` files, a `schema_migrations` table, applied in order inside a transaction. No ORM.
3. New tables (full DDL in [ARCHITECTURE.md](ARCHITECTURE.md) §5): `repos`, `snapshots`, `blobs`, `documents`, `chunks`, `entities`, `entity_aliases`, `facts`, `claims`, `verdicts`, `extraction_runs`, `llm_cache`, `stage_state`.
4. `stage_state` replaces the boolean flags. It records status, attempt count, and last error per item per stage. After N failed attempts an item is parked as `dead`, which fixes D1.
5. Entities are unique on `(canonical_name, entity_type)`, which fixes D5.
6. `STRICT` tables and `CHECK` constraints for enumerated columns.
7. A one-off migration script for any existing `data/dke_storage.db`. Since the data is only cached READMEs, the honest option is to drop and re-collect.

**Done when.** `dke db migrate` on an empty file produces the full schema. Running it twice is a no-op. A test opens a connection through the factory and proves a foreign-key violation raises.

**Risk.** Designing tables for phases that never ship. Mitigation: only create a table in the migration of the phase that first writes to it.

**Effort.** 2–3 days.

---

### Phase 4 — Hardened collector

**Goal.** Fetch more than one file per repo, pinned to a commit, without hanging, leaking, or being steered by input.

**Why.** D9, D10, D11, D12.

**Work.**
1. Validate repo slugs against a strict pattern before any network call. Reject everything else.
2. Switch to `httpx` with explicit connect and read timeouts, a response size cap, and redirects restricted to an allowlist of hosts.
3. Resolve the default branch head to a commit SHA first. Store a `snapshot` row. Every later fetch uses that SHA.
4. Fetch the file tree once, then download: README, files under `docs/` up to a cap, and known manifest files (list in Phase 7).
5. Store content by SHA-256 in `blobs` so identical files across snapshots are stored once.
6. Conditional requests with `ETag` so unchanged repos cost nothing against the rate limit. **[recall]**
7. Distinguish rate limiting (remaining-quota header is zero, or a `Retry-After` header) from other 403 responses. Sleep until reset for the former; record and continue for the latter.
8. Retry with exponential backoff and jitter on 5xx and connection errors, with a ceiling.

**Done when.** A run over 50 repos, repeated immediately, makes almost no counted API calls the second time. Malformed slugs are rejected with a test for each class. No test touches the network.

**Risk.** GitHub's tree endpoint truncates very large repos. Record the truncation flag and skip `docs/` for those rather than pretending coverage is complete.

**Effort.** 3–4 days.

---

### Phase 5 — Structure-preserving parser and chunker

**Goal.** Split documents into chunks that keep their heading path, their type (prose, code, table), and their exact character offsets in the original.

**Why.** D2, D15. Evidence quotes (Phase 10) are impossible if the parser destroys the source text.

**Work.**
1. Parse Markdown to a token stream with `markdown-it-py`, which reports source line ranges per block.
2. Emit chunks: one per section, split further at paragraph boundaries when over a size budget. Each chunk stores `start_char`, `end_char`, `heading_path`, and `kind`.
3. Keep code blocks as their own chunks with the language tag. Install commands inside them are evidence for Phase 7.
4. Strip nothing from the stored text. Badges, HTML, and comments are filtered at prompt-building time, not at storage time.
5. Record HTML comments and zero-width characters as a flag on the chunk. They are a common hiding place for prompt injection and are worth counting.

**Done when.** For every chunk, `source[start_char:end_char] == chunk.text`. This is a property test over arbitrary Markdown, not a hand-picked example.

**Risk.** Offsets from line maps need care with CRLF and tabs. Normalise line endings once at ingestion and store the normalised form.

**Effort.** 2–3 days.

---

### Phase 6 — Pipeline orchestrator and CLI

**Goal.** One command runs the whole pipeline, resumably, and prints what happened.

**Why.** D3. The README promised `pipeline.py`; this is where that becomes real.

**Work.**
1. `dke` CLI with Typer: `db migrate`, `collect`, `parse`, `extract`, `run`, `status`.
2. A stage runner that reads `stage_state`, processes pending items in batches until none remain, and records success or failure per item.
3. `dke status` prints counts per stage and status, and lists dead items with their last error.
4. Wire the *existing* extractor in behind the runner unchanged, so there is a working end-to-end path before the redesign in Phases 9–10.
5. Exit codes: 0 success, 1 partial failure, 2 configuration error.

**Done when.** `dke run --repos repos.txt` completes on 20 repos, can be interrupted with Ctrl-C and resumed without duplicating work.

**Risk.** Building a workflow engine. This is a for-loop with a status table. Keep it that way.

**Effort.** 2 days.

**Cut line A.** After Phase 6 the repo is honest, installable, tested, and runs end to end. That is already a respectable small project.

---

### Phase 7 — Facts layer: manifests, containers, and CI

**Goal.** Deterministically extract what a repository provably depends on, with file and line for each fact.

**Why.** This is the ground truth the differentiator stands on. No LLM is involved.

**Work.**
1. Parsers, one module each, all returning the same `Fact` record:
   - Python: `pyproject.toml`, `requirements*.txt`, `setup.cfg`. Not `setup.py` — it is executable code and must never be run.
   - JavaScript: `package.json`.
   - Go: `go.mod`. Rust: `Cargo.toml`.
   - Containers: `Dockerfile` base images, `docker-compose.yml` services.
   - CI: `.github/workflows/*.yml` actions used and service containers.
2. Each fact records scope (`runtime`, `dev`, `optional`, `build`), the raw version specifier, file path, and line range.
3. GitHub's languages endpoint supplies `written_in` facts. **[recall]**
4. Cross-check: GitHub exposes a dependency-graph SBOM export for repositories **[recall — confirm the endpoint and its auth requirement before relying on it]**. Where available, compare it with the parsers' output and log disagreements. This tests the parsers against an independent implementation.
5. Parsers must be total: malformed input yields a recorded parse error, never an exception that stops the run.

**Done when.** On a fixture set of 30 real manifests, parser output matches hand-written expected facts. Fuzzing with Hypothesis finds no crash.

**Risk.** Requirements files have many edge cases (`-r` includes, environment markers, VCS URLs). Use the `packaging` library for specifiers and record what is skipped rather than guessing.

**Effort.** 4–5 days.

---

### Phase 8 — Facts layer: import evidence

**Goal.** Know which declared dependencies are actually imported, and which imports are undeclared.

**Why.** A manifest says a package is installed, not that it is used. This repository is the example: `streamlit` and `networkx` are declared and never imported. **[read]**

**Work.**
1. For Python sources, walk files with the standard `ast` module and collect top-level import names. Parsing only; nothing is executed.
2. Map import names to distribution names. This mapping is not one-to-one (`bs4` → `beautifulsoup4`, `yaml` → `PyYAML`). Use a seed table plus registry metadata where available, and record `unmapped` honestly.
3. Fetch source files lazily and with a cap per repo, because this multiplies API calls.
4. Emit facts with `source_kind = import`.
5. JavaScript and TypeScript via tree-sitter is optional. Do it only if time allows; say so in the README if it is skipped.

**Done when.** Running against this repository reports `streamlit` and `networkx` as declared-but-unused, matching what was found by hand.

**Risk.** Dynamic imports and plugins make "unused" a heuristic. Label the result `no static import found`, never `unused`.

**Effort.** 3 days.

---

### Phase 9 — LLM provider layer on free, local models

**Goal.** Extraction runs with no paid API, is reproducible, and never pays twice for the same input.

**Why.** D4.

**Work.**
1. A small `LlmProvider` protocol with one method: structured completion against a JSON schema.
2. Implementations: `OllamaProvider` (default), `OpenAICompatProvider` (any compatible endpoint), and `FakeProvider` for tests.
3. A content-addressed cache keyed on the hash of provider, model digest, prompt version, schema version, parameters, and input. Stored in `llm_cache`.
4. Record every run in `extraction_runs` with model name **and digest**, because a model tag can be re-pointed.
5. Temperature 0 and a fixed seed where the backend supports it. State plainly in the docs that local inference is still not guaranteed bit-identical across hardware.
6. Timeouts, bounded retries, and a per-run budget (maximum calls, maximum wall time).
7. Bind the Ollama endpoint to localhost in the documented setup.

**Done when.** The Phase 6 pipeline runs end to end with the network cable out, apart from the collector. A second run of the same extraction makes zero model calls.

**Risk.** Small local models produce valid JSON that is wrong. That is expected. Phase 13 measures it; this phase only makes it possible.

**Effort.** 3 days.

---

### Phase 10 — Evidence-grounded claim extraction

**Goal.** Replace the current extractor with one whose every output can be traced to a quote and mechanically checked.

**Why.** D2, D6, D7, D8. This is the first half of the differentiator.

**Work.**
1. A new output schema. Each claim has: subject, relation, object, object type, and `evidence_quote`.
2. A closed relation set: `written_in`, `depends_on`, `requires_service`, `integrates_with`, `alternative_to`, `supersedes`.
3. Process every prose chunk, not the first 3,000 characters.
4. **Quote verification.** After the model responds, find `evidence_quote` in the chunk text after whitespace normalisation. No match: the claim is rejected and counted. A match: store the offsets.
5. **Mention verification.** The object's surface form must appear in the quote. This stops a real quote being attached to an invented entity.
6. Drop the self-reported `confidence_score`. Replace it later with measured precision per relation from Phase 13.
7. Prompt-injection defences, layered:
   - Document text is wrapped in delimiters and described as untrusted data.
   - The model has no tools and no network. Its only output channel is a schema-constrained object.
   - Entity names are validated for length and character set before storage.
   - The quote check means an injected instruction can at worst cause a claim that quotes real text from that same document.
8. Count and store rejections by reason. Rejection rate per model is itself a result worth publishing.

**Done when.** Every row in `claims` satisfies `chunk.text[start:end]` equals the stored quote. The injection corpus from [TESTING.md](TESTING.md) §7 produces zero stored claims that are not literally supported by the document text.

**Risk.** Small models paraphrase instead of quoting, so the rejection rate may be high. That is a finding, not a failure. A fallback of fuzzy matching would weaken the guarantee; do not add it without measuring.

**Effort.** 4–5 days.

---

### Phase 11 — Entity resolution

**Goal.** `postgres`, `PostgreSQL`, `psycopg2`, and `pg` end up correctly related, and a claim can be matched to a fact.

**Why.** Without this, Phase 12 compares strings that never match and every claim looks unsupported. This is the hardest unglamorous part of the project.

**Work.**
1. Normalise: lowercase, strip version suffixes, collapse separators.
2. Package identity uses Package URLs (`pkg:pypi/requests`). Facts get these directly from their ecosystem.
3. A curated alias file under version control maps names to canonical entities and, importantly, maps *client libraries to the service they imply* (`psycopg2` → implies `postgresql`).
4. Registry lookup through deps.dev for names that look like packages.
5. Embedding similarity is used only to *suggest* merges into a review queue. It never merges automatically.
6. Every alias row records its source: `seed`, `registry`, `manual`.
7. Unresolved names stay as their own entities flagged `unresolved`. Report the unresolved rate.

**Done when.** On a labelled set of 200 name pairs, resolution precision is at least 0.95. Recall is reported, whatever it is.

**Risk.** High. The alias file is manual work and will never be complete. Be explicit about coverage: "aliases cover the 300 most frequent entities in the corpus."

**Effort.** 5–6 days, and ongoing.

---

### Phase 12 — Reconciliation engine

**Goal.** Give every claim a verdict and every undocumented fact a flag, each with a rule ID and an explanation.

**Why.** This is the second half of the differentiator and the feature the demo is built around.

**Work.**
1. Verdicts:
   - `supported` — a fact in the same snapshot matches.
   - `unsupported` — the relation is checkable, the ecosystem is one the parsers cover, and no fact matches.
   - `contradicted` — a fact explicitly conflicts (README says Python 3.9+, `requires-python` says `>=3.11`; README says "zero dependencies", manifest lists runtime dependencies).
   - `unverifiable` — the relation cannot be checked from repository contents (`alternative_to`, most `integrates_with`).
   - `undocumented` — a runtime fact with no corresponding claim.
2. Rules are small pure functions with stable IDs. Each verdict stores the rule ID, the matched fact if any, and a one-line explanation.
3. Coverage guard: if no manifest was found for the repo's main language, checkable claims become `unverifiable`, not `unsupported`. Absence of parsing is not evidence of absence.
4. `dke drift <owner/repo>` prints a report: claim, quote, verdict, fact location.
5. Run it on this repository and commit the output as the first example.

**Done when.** Every claim has exactly one verdict. A golden-file test covers each rule. The report for this repo lists the `streamlit` and `networkx` findings.

**Risk.** False `unsupported` verdicts from monorepos, vendored code, and optional extras. Sample 100 verdicts by hand and publish the observed error rate.

**Effort.** 4 days.

---

### Phase 13 — Evaluation harness and benchmark

**Goal.** Replace "it seems to work" with numbers, and make them reproducible.

**Why.** This is what separates the project from a demo. It also retires D7 properly.

**Work.**
1. **Silver labels** from the facts layer: for `depends_on` and `written_in`, a claim that matches a fact is a true positive. This is free and large, but it only measures claims the facts can confirm, so it gives precision on the checkable subset and nothing on recall of unstated things.
2. **Gold labels** by hand: 40–50 READMEs, every claim annotated by you. This takes real hours. One annotator means no inter-annotator agreement; say so.
3. Metrics per relation: precision, recall, F1, quote-rejection rate, schema-failure rate, seconds per document.
4. Run the same harness over several local models and at least two prompt versions.
5. Commit results as a versioned JSON file with model digests, and render a table into the README from it.
6. A regression gate: CI replays cached model responses and fails if metrics drop beyond a tolerance. CI does not run live inference.
7. An error analysis page: the ten most common failure types with real examples.

**Done when.** One command reproduces the table from cached responses. The README table is generated, not hand-typed.

**Risk.** The numbers may be mediocre. Publish them anyway. "Small local models reach 0.6 F1 on this task, and here is why" is a more credible portfolio statement than a missing benchmark.

**Effort.** 5–7 days including annotation.

**Cut line B.** After Phase 13 the project has its full story: honest pipeline, evidence, verdicts, and a measured result. Everything after this amplifies it. If time is short, jump to Phases 19 and 20 from here.

---

### Phase 14 — Temporal snapshots

**Goal.** Show how claims and facts change across releases.

**Why.** Staleness is a time phenomenon. "This README has claimed Redis support since v1.2; the dependency was removed in v2.0" is far more interesting than a point-in-time verdict.

**Work.**
1. Collect snapshots at up to N release tags per repo, newest first. Content-addressed blobs make unchanged files free to store.
2. Derive `valid_from` and `valid_to` for each fact and claim by comparing consecutive snapshots.
3. `dke history <owner/repo> <entity>` prints the timeline.
4. A staleness metric: number of releases a claim has been unsupported.

**Done when.** For a repo with a known dependency removal, the timeline shows the correct release.

**Risk.** API cost multiplies by N. Default N to 5 and document the cost. Extraction cost also multiplies, though the cache absorbs unchanged chunks.

**Effort.** 3–4 days.

---

### Phase 15 — Graph analytics

**Goal.** Corpus-level questions that only a cross-repo graph can answer.

**Why.** This is where NetworkX earns its place in the dependency list.

**Work.**
1. Build an in-memory graph from the SQLite tables on demand. No separate graph database.
2. Co-usage: technologies that appear together more than chance predicts.
3. Substitution candidates: technologies that share neighbours but rarely co-occur.
4. Community detection for technology clusters.
5. Drift statistics: most over-claimed technologies, most under-documented, drift rate against repo age and size.
6. State the sample size and selection method next to every statistic.

**Done when.** `dke stats` prints the tables and each has a test on a small synthetic graph with a known answer.

**Risk.** A corpus of a few hundred hand-picked repos is not a representative sample of anything. Present results as descriptive of the corpus, not of "the ecosystem".

**Effort.** 3 days.

---

### Phase 16 — Search and grounded question answering

**Goal.** Find evidence quickly, and optionally answer questions with citations.

**Work.**
1. Keyword search over chunks with SQLite FTS5.
2. Embeddings from a local embedding model, stored as blobs, searched by brute force or `sqlite-vec`.
3. Hybrid ranking with reciprocal rank fusion.
4. `dke ask` retrieves chunks and graph neighbours, and the model answers using only those, citing chunk IDs. Any cited ID that was not in the retrieved set is removed and flagged.
5. If nothing relevant is retrieved, the answer is "not found in the corpus".

**Done when.** A set of 30 questions with known answers is evaluated for citation correctness.

**Risk.** This is the most generic feature in the plan; every retrieval project has it. It is here for usability, not for distinctiveness. Skip it before skipping Phase 13.

**Effort.** 4 days.

---

### Phase 17 — Read-only API and MCP server

**Goal.** Let other programs, including coding agents, query the graph.

**Work.**
1. FastAPI application with read-only endpoints: entity lookup, repo stack, claims with evidence, drift report, search.
2. The API opens the database in read-only mode. There are no write endpoints and no authentication to get wrong.
3. Strict input models, response size caps, pagination, rate limiting, security headers, CORS denied by default.
4. An MCP server over stdio exposing the same queries as tools, so an agent can ask "what does this repo actually depend on?" and receive evidence.
5. Tool output returned to agents is marked as data originating from untrusted repositories.

**Done when.** The OpenAPI schema is generated and committed. An MCP client can call each tool. A test proves every write method returns 405.

**Risk.** MCP SDK details change. Read the current documentation when you start this phase; do not rely on my memory of the API.

**Effort.** 3–4 days.

---

### Phase 18 — Static web explorer

**Goal.** A page a reviewer can open in ten seconds and understand.

**Work.**
1. `dke export` writes a static JSON bundle.
2. A single-page viewer with Cytoscape.js: search an entity, see neighbours, click an edge to see the quote, the verdict, and a link to the exact file and line on GitHub at the pinned commit.
3. Claims and facts are drawn differently. Verdicts are colour-coded with a text label as well, not colour alone.
4. All repository-derived text is inserted as text nodes, never as HTML. A strict Content-Security-Policy with no inline scripts. Links are built only from validated slugs and SHAs.
5. Deploy to GitHub Pages from CI.

**Done when.** The page loads with no server, works with keyboard only, and a fixture README containing script tags renders as visible text.

**Risk.** Graph visualisations become unreadable past a few hundred nodes. Default to a neighbourhood view, never the whole graph.

**Effort.** 4–5 days.

---

### Phase 19 — Security hardening and supply chain

**Goal.** Turn the security decisions made in earlier phases into a written, tested, continuously checked posture.

**Why.** Section 2.3. Security work is spread through Phases 2, 4, 10, 17, and 18; this phase audits it and closes gaps.

**Work.**
1. `docs/THREAT_MODEL.md`: assets, trust boundaries, and a table of threats with control and test for each. The draft table is in [ARCHITECTURE.md](ARCHITECTURE.md) §8.
2. CI security jobs: CodeQL, Bandit, Semgrep, pip-audit, Gitleaks on full history, Trivy on the container image.
3. Dependabot for Python packages and for Actions.
4. Workflow hardening: actions pinned to commit SHAs, `permissions: contents: read` by default, no secrets exposed to pull requests from forks.
5. Supply chain: hash-locked dependencies, a CycloneDX SBOM attached to each release, build provenance attestation.
6. Repository settings: branch protection, required checks, secret scanning with push protection, private vulnerability reporting.
7. `SECURITY.md` with a reporting address and what is in scope.
8. Container: non-root user, read-only filesystem, no shell tools beyond what is needed.
9. Run OpenSSF Scorecard and publish the score.

**Done when.** All scanners report zero open findings at high or critical severity on the release commit, and every threat in the model links to a passing test.

**Risk.** Scanner findings in transitive dependencies that have no fix. Document each exception with a reason and an expiry date rather than silencing it.

**Effort.** 3–4 days.

---

### Phase 20 — Release, deployment, and portfolio packaging

**Goal.** Someone with five minutes can see what this is, that it works, and that you understand its limits.

**Work.**
1. Tag `v1.0.0` with a changelog.
2. Publish the container image and the static explorer.
3. A composite GitHub Action that runs the drift check on a pull request and posts the report. Similar tools exist (section 2); this is a distribution channel, not the pitch.
4. Final README, structured as in [DOCUMENTATION.md](DOCUMENTATION.md) §3: one-sentence description, one screenshot, the benchmark table, a 60-second quickstart, limitations, links.
5. A write-up of roughly 1,500 words: the problem, the two-layer design, the benchmark, what failed, what you would do differently.
6. A two-minute recorded demo.
7. A `LIMITATIONS.md` that is as prominent as the feature list.

**Done when.** A person who has never seen the project can follow the quickstart on a clean machine without asking a question. Test this with a real person.

**Risk.** Polishing instead of shipping. Set a date.

**Effort.** 3–4 days.

---

## 5. Sequencing, effort, and where to stop

| Block | Phases | Outcome | Rough effort |
|---|---|---|---|
| Foundation | 1–6 | Honest, installable, resumable pipeline with real tests | 11–15 days |
| Differentiator | 7–13 | Facts, evidence-backed claims, verdicts, benchmark | 28–35 days |
| Amplification | 14–18 | History, analytics, search, API, explorer | 17–20 days |
| Ship | 19–20 | Security posture and release | 6–8 days |

Total: roughly 60–80 working days for one person. At ten hours a week that is six months or more. These are estimates and I would expect them to be low rather than high.

**Recommended path if time is limited:** Phases 1–13, then 19 and 20, then 18 if anything is left. Skip 14–17 without guilt.

**Dependencies between phases.**
- 3 before everything that stores data.
- 5 before 10 (quotes need offsets).
- 7 before 12 and 13 (verdicts and silver labels need facts).
- 9 before 10.
- 11 before 12.
- 13 before any claim about quality appears in the README.
- 14–18 are independent of each other.

## 6. Risks to the whole plan

| Risk | Likelihood | What to do |
|---|---|---|
| Local models are too weak for useful extraction | Medium | Phase 13 measures it. A negative result with good error analysis is still publishable. A free-tier hosted model can be benchmarked beside the local ones. |
| Entity resolution never gets good enough | Medium-high | Restrict the headline benchmark to ecosystems where package identity is unambiguous (PyPI, npm). |
| Scope collapse — 20 phases, none finished | High | Cut lines A and B. Do not start Phase 14 until Phase 13 is merged and the README table exists. |
| Hand annotation is skipped | Medium | Without gold labels there is no recall figure. Budget the hours in Phase 13 explicitly. |
| A very similar project already exists | Unknown | Two searches found single-repo drift linters, not this combination. Search again before writing the announcement, and cite the related tools in the README either way. |
| Hardware cannot run extraction in reasonable time | Unknown | I do not know your machine. Test one model on ten READMEs in Phase 9 before committing to a corpus size. |

## 7. Sources consulted on 2026-11-16

Search results only; I did not open the pages unless noted.

- [Ollama structured outputs documentation](https://docs.ollama.com/capabilities/structured-outputs)
- [deps.dev API v3 documentation](https://docs.deps.dev/api/v3/)
- [Kuzu archived: pin, fork, or migrate (OneUptime blog)](https://oneuptime.com/blog/post/2026-08-12-kuzu-archived-pin-0-11-3-fork-or-migrate/view)
- [README Clew write-up on DEV Community](https://dev.to/earlgreyhot1701d/i-always-worried-my-own-readmes-disagreed-with-my-own-repos-so-i-built-readme-clew-42i5)
- [RealityLint on PyPI](https://pypi.org/project/realitylint/)
- [LyingDocs on PyPI](https://pypi.org/project/lyingdocs/0.1.3/)
- [spec-drift on docs.rs](https://docs.rs/crate/spec-drift/0.2.0)
- [@whenlabs/stale on Socket](https://socket.dev/npm/package/@whenlabs/stale)
- ["Does My README File Need To Be Updated?" (arXiv 2603.00489)](https://arxiv.org/abs/2603.00489)
- [LLM extraction of software mentions from READMEs (arXiv 2501.04455)](https://export.arxiv.org/pdf/2501.04455)
- [knowledge-graph-maker project page](https://www.sourcepulse.org/projects/1843825)
