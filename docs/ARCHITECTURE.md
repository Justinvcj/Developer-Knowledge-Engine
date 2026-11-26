# Developer Knowledge Engine — Architecture

This document describes two systems: the one in the repository today, and the target after the twenty phases in [PLAN.md](PLAN.md). The target architecture is a **design, not a description of existing code**. Nothing in sections 3 onward exists yet.

Honesty labels **[read]**, **[searched]**, **[recall]** are defined at the top of [PLAN.md](PLAN.md).

---

## 1. Current architecture (as read on 2026-11-16)

```mermaid
flowchart LR
    GH[GitHub REST API<br/>/repos/owner/repo/readme] --> S[github_scraper.py]
    S -->|INSERT raw_documents| DB[(SQLite<br/>data/dke_storage.db)]
    DB --> P[text_cleaner.py<br/>markdown to HTML to text]
    P -->|UPDATE cleaned_content, processed=1| DB
    DB --> E[extractor.py<br/>first 3000 chars to gpt-4o-mini]
    E -->|INSERT graph_nodes, graph_edges| DB
```

Properties of the current system **[read]**:

- Three scripts, each run by hand, each opening its own SQLite connection.
- One document per repository (the README), keyed by repository URL, with no version.
- One table of nodes and one of edges. An edge records which document it came from but not which sentence.
- The schema is created in one file and altered ad hoc in two others.
- No orchestration, no tests with assertions, no CI, no interface other than `python <file>`.

The defect list is in [PLAN.md](PLAN.md) §1.3.

---

## 2. Design principles for the target

Each principle exists because of a specific weakness in the current code.

1. **Claims and facts are different things and live in different tables.** A claim is something a document says, extracted by a model that can be wrong. A fact is something a manifest or source file contains, extracted by a parser that is deterministic. Mixing them, as `graph_edges` does today, makes it impossible to say how much of the graph is trustworthy.
2. **No evidence, no row.** A claim is stored only if its quote is found verbatim in the source chunk. This is enforced in code after the model responds, not requested in the prompt.
3. **Everything is pinned.** Every document belongs to a snapshot, and every snapshot is a commit SHA. Every claim belongs to an extraction run, and every run records the model digest, prompt version, and schema version.
4. **Untrusted input stays data.** Repository content is attacker-controllable. It is never executed, never rendered as HTML, never allowed to choose a network destination, and never given to a model that has tools.
5. **Deterministic first, model second.** Anything a parser can do, a parser does. The model is used only for reading prose.
6. **Boring infrastructure.** One SQLite file. No message queue, no graph database, no vector database, no ORM. Each of those would be a dependency to secure and explain, and the data volume (thousands of documents) does not need them.
7. **Idempotent, resumable stages.** Each stage reads work from a status table and can be interrupted and re-run.
8. **Read paths cannot write.** The API, the MCP server, and the web explorer open the database read-only or read a static export.

---

## 3. Target system overview

```mermaid
flowchart TB
    subgraph External [Untrusted or external]
        GH[GitHub REST API]
        DD[deps.dev API]
        OL[Ollama on localhost]
    end

    subgraph Ingest [Ingestion - writes]
        C[collect<br/>slug validation, pinned SHA,<br/>size caps, host allowlist]
        P[parse<br/>chunks with offsets]
    end

    subgraph Layers [Two evidence layers]
        F[facts<br/>manifest, container,<br/>CI, import parsers]
        X[extract<br/>LLM claims + quote check]
    end

    R[resolve<br/>aliases, PURLs]
    V[reconcile<br/>rules to verdicts]
    EV[eval<br/>silver + gold metrics]

    DB[(SQLite<br/>WAL, FK on, STRICT)]

    subgraph Read [Read-only surfaces]
        CLI[dke CLI]
        API[FastAPI]
        MCP[MCP server]
        WEB[Static explorer]
    end

    GH --> C --> DB
    DB --> P --> DB
    DB --> F --> DB
    DB --> X
    OL <--> X
    X --> DB
    DD --> R
    DB --> R --> DB
    DB --> V --> DB
    DB --> EV
    DB --> CLI
    DB --> API
    DB --> MCP
    DB -->|export JSON| WEB
```

The dashed mental line that matters: everything above the database on the left can write; everything on the right cannot.

---

## 4. Components

### 4.1 `dke.collect`

| | |
|---|---|
| Responsibility | Turn a list of `owner/name` slugs into snapshots, documents, and blobs. |
| Inputs | Slug list, optional GitHub token, settings (caps, tag count). |
| Outputs | Rows in `repos`, `snapshots`, `blobs`, `documents`. |
| Talks to | `api.github.com` only. |
| Key decisions | Resolve a commit SHA first and fetch everything at that SHA. Use the tree endpoint once per snapshot to decide what to download. Store content by SHA-256. |
| Failure behaviour | Per-repo failures are recorded in `stage_state` and do not stop the run. Rate limiting pauses the run until the reset time. |
| Security | Slug regex before any URL is built. Fixed base URL. Redirects only to allowlisted hosts. Connect and read timeouts. Maximum bytes per file and per repo. Token read from settings as a secret type and never logged. |

### 4.2 `dke.parse`

| | |
|---|---|
| Responsibility | Split Markdown documents into typed chunks with exact offsets. |
| Outputs | Rows in `chunks`. |
| Invariant | `blob.content[start_char:end_char] == chunk.text` for every chunk. |
| Key decisions | Store the original text unmodified. Record flags (`has_html_comment`, `has_zero_width`) rather than stripping. |
| Not responsible for | Deciding what the model sees. Prompt building filters by chunk kind. |

### 4.3 `dke.facts`

| | |
|---|---|
| Responsibility | Deterministic extraction of dependency and technology facts. |
| Sub-parsers | Python, Node, Go, Rust manifests; Dockerfile; Compose; GitHub Actions workflows; Python imports via `ast`; GitHub languages. |
| Outputs | Rows in `facts` with `source_kind`, `scope`, file path, and line range. |
| Key decisions | Parsers never execute repository code. `setup.py` is not evaluated. Parsers are total functions: bad input produces a recorded error. |

### 4.4 `dke.llm`

| | |
|---|---|
| Responsibility | One narrow interface for schema-constrained completion, with caching. |
| Implementations | Ollama (default), OpenAI-compatible, Fake. |
| Key decisions | The interface has no tool-calling and no streaming. A provider receives a system prompt, a user prompt, and a JSON schema, and returns a parsed object or raises a typed error. |
| Cache | Keyed on a hash of provider, model digest, prompt version, schema version, parameters, and input text. |

### 4.5 `dke.extract`

| | |
|---|---|
| Responsibility | Produce claims from prose chunks. |
| Pipeline | Build prompt → call provider → validate schema → verify quote → verify object mention → validate names → store or reject. |
| Outputs | Rows in `claims`; rejection counters by reason in `extraction_runs`. |
| Key decisions | Self-reported confidence is not stored. Rejections are counted, not hidden. |

### 4.6 `dke.resolve`

| | |
|---|---|
| Responsibility | Map surface names to canonical entities. |
| Sources, in order | Exact alias match → normalised match → package registry lookup → unresolved. |
| Key decisions | Embedding similarity only proposes merges for human review. An `implies` relation between entities (client library → service) is stored separately from aliases. |

### 4.7 `dke.reconcile`

| | |
|---|---|
| Responsibility | Assign one verdict to each claim and flag undocumented facts. |
| Structure | A list of pure rule functions with stable IDs. First matching rule wins; order is explicit. |
| Outputs | Rows in `verdicts` with rule ID, matched fact, and explanation. |
| Key decisions | Missing coverage yields `unverifiable`, never `unsupported`. |

### 4.8 `dke.eval`

| | |
|---|---|
| Responsibility | Compute metrics against silver and gold labels and detect regressions. |
| Outputs | A versioned results file and a generated README table. |
| Key decisions | CI replays cached responses. Live inference happens only on a developer machine. |

### 4.9 Read surfaces: `dke.cli`, `dke.api`, `dke.mcp`, `web/`

All four are thin. They call a shared `dke.queries` module that contains every read query. No surface contains SQL of its own.

---

## 5. Data model

SQLite, `STRICT` tables, foreign keys enforced on every connection. This is the target after Phase 14. Tables are introduced by the migration of the phase that first writes to them.

```sql
-- Phase 3
CREATE TABLE schema_migrations (
  version     INTEGER PRIMARY KEY,
  name        TEXT NOT NULL,
  applied_at  TEXT NOT NULL
) STRICT;

CREATE TABLE repos (
  repo_id         INTEGER PRIMARY KEY,
  host            TEXT NOT NULL DEFAULT 'github.com',
  owner           TEXT NOT NULL,
  name            TEXT NOT NULL,
  default_branch  TEXT,
  etag            TEXT,
  first_seen_at   TEXT NOT NULL,
  last_checked_at TEXT,
  UNIQUE (host, owner, name)
) STRICT;

CREATE TABLE snapshots (
  snapshot_id   INTEGER PRIMARY KEY,
  repo_id       INTEGER NOT NULL REFERENCES repos(repo_id),
  commit_sha    TEXT NOT NULL CHECK (length(commit_sha) = 40),
  ref_name      TEXT,                 -- branch or tag this SHA was resolved from
  committed_at  TEXT,
  collected_at  TEXT NOT NULL,
  tree_truncated INTEGER NOT NULL DEFAULT 0 CHECK (tree_truncated IN (0,1)),
  UNIQUE (repo_id, commit_sha)
) STRICT;

CREATE TABLE blobs (
  content_sha256 TEXT PRIMARY KEY CHECK (length(content_sha256) = 64),
  byte_length    INTEGER NOT NULL,
  content        TEXT NOT NULL        -- normalised to LF line endings
) STRICT;

CREATE TABLE documents (
  document_id    INTEGER PRIMARY KEY,
  snapshot_id    INTEGER NOT NULL REFERENCES snapshots(snapshot_id),
  path           TEXT NOT NULL,
  kind           TEXT NOT NULL CHECK (kind IN ('readme','doc','manifest','source','ci','container')),
  content_sha256 TEXT NOT NULL REFERENCES blobs(content_sha256),
  UNIQUE (snapshot_id, path)
) STRICT;

CREATE TABLE stage_state (
  stage       TEXT NOT NULL,          -- 'collect','parse','facts','extract','resolve','reconcile'
  target_kind TEXT NOT NULL,          -- 'repo','snapshot','blob','chunk'
  target_id   TEXT NOT NULL,
  version     TEXT NOT NULL,          -- stage logic version; bump to force re-run
  status      TEXT NOT NULL CHECK (status IN ('pending','done','failed','dead')),
  attempts    INTEGER NOT NULL DEFAULT 0,
  last_error  TEXT,
  updated_at  TEXT NOT NULL,
  PRIMARY KEY (stage, target_kind, target_id, version)
) STRICT;

-- Phase 5
CREATE TABLE chunks (
  chunk_id       INTEGER PRIMARY KEY,
  content_sha256 TEXT NOT NULL REFERENCES blobs(content_sha256),
  ordinal        INTEGER NOT NULL,
  kind           TEXT NOT NULL CHECK (kind IN ('prose','code','table','html')),
  heading_path   TEXT NOT NULL,       -- JSON array of headings
  lang           TEXT,                -- for code chunks
  start_char     INTEGER NOT NULL,
  end_char       INTEGER NOT NULL CHECK (end_char > start_char),
  flags          INTEGER NOT NULL DEFAULT 0,   -- bit 0: html comment, bit 1: zero-width chars
  chunker_version TEXT NOT NULL,
  UNIQUE (content_sha256, chunker_version, ordinal)
) STRICT;

-- Phase 7
CREATE TABLE entities (
  entity_id      INTEGER PRIMARY KEY,
  canonical_name TEXT NOT NULL,
  entity_type    TEXT NOT NULL CHECK (entity_type IN
                   ('repo','language','package','framework','service','tool','concept')),
  purl           TEXT,                -- e.g. pkg:pypi/requests
  resolved       INTEGER NOT NULL DEFAULT 0 CHECK (resolved IN (0,1)),
  UNIQUE (canonical_name, entity_type)
) STRICT;
CREATE UNIQUE INDEX entities_purl ON entities(purl) WHERE purl IS NOT NULL;

CREATE TABLE facts (
  fact_id       INTEGER PRIMARY KEY,
  snapshot_id   INTEGER NOT NULL REFERENCES snapshots(snapshot_id),
  subject_id    INTEGER NOT NULL REFERENCES entities(entity_id),   -- the repo entity
  relation      TEXT NOT NULL CHECK (relation IN ('written_in','depends_on','requires_service','imports')),
  object_id     INTEGER NOT NULL REFERENCES entities(entity_id),
  source_kind   TEXT NOT NULL CHECK (source_kind IN ('manifest','lockfile','import','container','ci','github_languages')),
  scope         TEXT CHECK (scope IN ('runtime','dev','optional','build')),
  raw_spec      TEXT,
  document_id   INTEGER REFERENCES documents(document_id),
  line_start    INTEGER,
  line_end      INTEGER,
  parser_version TEXT NOT NULL
) STRICT;
CREATE INDEX facts_lookup ON facts(snapshot_id, relation, object_id);

-- Phase 9
CREATE TABLE extraction_runs (
  run_id         INTEGER PRIMARY KEY,
  provider       TEXT NOT NULL,
  model          TEXT NOT NULL,
  model_digest   TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  schema_version TEXT NOT NULL,
  params_json    TEXT NOT NULL,
  started_at     TEXT NOT NULL,
  finished_at    TEXT,
  calls          INTEGER NOT NULL DEFAULT 0,
  cache_hits     INTEGER NOT NULL DEFAULT 0,
  rejected_json  TEXT NOT NULL DEFAULT '{}'    -- counts by rejection reason
) STRICT;

CREATE TABLE llm_cache (
  cache_key   TEXT PRIMARY KEY,
  response    TEXT NOT NULL,
  created_at  TEXT NOT NULL
) STRICT;

-- Phase 10
CREATE TABLE claims (
  claim_id       INTEGER PRIMARY KEY,
  run_id         INTEGER NOT NULL REFERENCES extraction_runs(run_id),
  snapshot_id    INTEGER NOT NULL REFERENCES snapshots(snapshot_id),
  chunk_id       INTEGER NOT NULL REFERENCES chunks(chunk_id),
  subject_id     INTEGER NOT NULL REFERENCES entities(entity_id),
  relation       TEXT NOT NULL CHECK (relation IN
                   ('written_in','depends_on','requires_service','integrates_with','alternative_to','supersedes')),
  object_id      INTEGER NOT NULL REFERENCES entities(entity_id),
  raw_object     TEXT NOT NULL,       -- surface form before resolution
  evidence_start INTEGER NOT NULL,    -- offsets into the blob, not the chunk
  evidence_end   INTEGER NOT NULL CHECK (evidence_end > evidence_start)
) STRICT;
CREATE INDEX claims_lookup ON claims(snapshot_id, relation, object_id);

-- Phase 11
CREATE TABLE entity_aliases (
  alias      TEXT NOT NULL,           -- normalised form
  entity_id  INTEGER NOT NULL REFERENCES entities(entity_id),
  source     TEXT NOT NULL CHECK (source IN ('seed','registry','manual')),
  PRIMARY KEY (alias, entity_id)
) STRICT;

CREATE TABLE entity_implies (
  from_id  INTEGER NOT NULL REFERENCES entities(entity_id),   -- e.g. psycopg2
  to_id    INTEGER NOT NULL REFERENCES entities(entity_id),   -- e.g. postgresql
  source   TEXT NOT NULL,
  PRIMARY KEY (from_id, to_id)
) STRICT;

-- Phase 12
CREATE TABLE verdicts (
  verdict_id      INTEGER PRIMARY KEY,
  claim_id        INTEGER REFERENCES claims(claim_id),
  fact_id         INTEGER REFERENCES facts(fact_id),
  status          TEXT NOT NULL CHECK (status IN
                    ('supported','unsupported','contradicted','unverifiable','undocumented')),
  rule_id         TEXT NOT NULL,
  explanation     TEXT NOT NULL,
  reconciler_version TEXT NOT NULL,
  CHECK (claim_id IS NOT NULL OR fact_id IS NOT NULL)
) STRICT;
CREATE UNIQUE INDEX verdict_per_claim ON verdicts(claim_id, reconciler_version) WHERE claim_id IS NOT NULL;
```

Notes on the model:

- **The evidence quote is not stored as text.** It is `blob.content[evidence_start:evidence_end]`. Storing only offsets makes it impossible for the stored quote and the source to disagree.
- **Chunks hang off blobs, not documents.** Two snapshots with an identical README share chunks, and therefore share cached extraction results.
- **`stage_state.version`** lets a stage be re-run for all items by bumping a constant, without deleting data.
- **Temporal validity** (Phase 14) is derived by a view over consecutive snapshots rather than stored, so it cannot drift from the snapshot data.
- **`STRICT` tables** need SQLite 3.37 or later. **[recall]** Check `sqlite3.sqlite_version` at startup and fail clearly.

### 5.1 Entity-relationship sketch

```mermaid
erDiagram
    repos ||--o{ snapshots : has
    snapshots ||--o{ documents : contains
    blobs ||--o{ documents : "content of"
    blobs ||--o{ chunks : "split into"
    snapshots ||--o{ facts : yields
    snapshots ||--o{ claims : yields
    chunks ||--o{ claims : "evidence for"
    extraction_runs ||--o{ claims : produced
    entities ||--o{ facts : object
    entities ||--o{ claims : object
    entities ||--o{ entity_aliases : "known as"
    claims ||--o| verdicts : judged
    facts ||--o{ verdicts : "matched by"
```

---

## 6. Key flows

### 6.1 Claim extraction with verification

```mermaid
sequenceDiagram
    participant R as Stage runner
    participant X as extract
    participant C as llm_cache
    participant L as Ollama
    participant DB as SQLite

    R->>X: next pending prose chunk
    X->>X: build prompt (delimited, untrusted-data notice)
    X->>C: lookup(cache_key)
    alt cache hit
        C-->>X: response
    else miss
        X->>L: system + user + JSON schema
        L-->>X: JSON
        X->>C: store
    end
    X->>X: validate against Pydantic schema
    loop each claim
        X->>X: quote is exact substring of chunk?
        X->>X: object surface form inside quote?
        X->>X: names pass length and charset rules?
        alt all pass
            X->>DB: INSERT claim with offsets
        else any fail
            X->>X: increment rejection counter by reason
        end
    end
    X->>DB: stage_state = done
```

### 6.2 Reconciliation

```mermaid
flowchart TD
    A[claim] --> B{relation checkable?}
    B -- no --> U[unverifiable<br/>rule R-00]
    B -- yes --> C{parsers covered this<br/>repo's ecosystem?}
    C -- no --> U2[unverifiable<br/>rule R-01]
    C -- yes --> D{explicit conflict<br/>with a fact?}
    D -- yes --> X[contradicted<br/>rule R-1x]
    D -- no --> E{matching fact, directly<br/>or via implies?}
    E -- yes --> S[supported<br/>rule R-2x]
    E -- no --> N[unsupported<br/>rule R-30]
```

Separately, every runtime-scope fact with no claim on the same object in the same snapshot receives an `undocumented` verdict.

---

## 7. Technology choices and what was rejected

Each of these becomes a short ADR in `docs/adr/` (see [DOCUMENTATION.md](DOCUMENTATION.md) §5).

| Decision | Chosen | Rejected | Reason |
|---|---|---|---|
| Storage | SQLite, single file | PostgreSQL | No server to run or secure; the data is small; reviewers can open the file. |
| Graph store | Tables plus NetworkX in memory | Neo4j, Kuzu | Neo4j is a server. Kuzu was archived in October 2025 **[searched]**. Graph size here fits in memory easily. |
| Vector store | Blob column, brute force | Chroma, Qdrant, FAISS | A few tens of thousands of vectors do not need an index. One fewer dependency. |
| ORM | None; SQL in one `queries` module | SQLAlchemy | The schema is small and the SQL is the documentation. |
| LLM runtime | Ollama | Hosted APIs as default | Free, local, reproducible by digest. Hosted endpoints stay possible through the same interface. |
| LLM orchestration | Direct calls behind a 30-line protocol | LangChain, LlamaIndex | One call shape is needed. A framework would hide the verification logic that is the point of the project. |
| Markdown parser | `markdown-it-py` | `markdown` + BeautifulSoup (current) | Need source positions; current approach discards structure. |
| HTTP client | `httpx` | `requests` (current) | Timeouts are explicit per phase; transport is mockable in tests. |
| Frontend | Static page, Cytoscape.js | Streamlit (in current README) | A static page has no server-side attack surface and hosts for free. |
| Packaging | `pyproject.toml` + `uv` lock with hashes | `requirements.txt` unpinned (current) | Reproducible and verifiable installs. |

A point to be straight about: avoiding LangChain and a vector database is a judgement call. Some reviewers want to see those names. The ADR should say what they would have added and why it was not needed, which is a better signal than using them by default.

---

## 8. Security architecture

### 8.1 Assets

1. The GitHub token (even a read-only one).
2. The integrity of the graph: claims and verdicts should reflect the sources.
3. The developer's machine, which runs the pipeline and the model.
4. Users of the web explorer and the API.
5. Agents that consume the MCP server's output.

### 8.2 Trust boundaries

- **Repository content is untrusted.** Anyone can publish a README or a manifest.
- **Model output is untrusted.** It is derived from untrusted content.
- **CLI arguments and API parameters are untrusted.**
- **Registry responses are semi-trusted** — served over TLS from a known host, still validated.

### 8.3 Threats, controls, and where each is tested

| ID | Threat | Control | Phase | Test in [TESTING.md](TESTING.md) |
|---|---|---|---|---|
| T1 | Prompt injection in a README causes fabricated claims | Delimited input; model has no tools; schema-constrained output; verbatim quote check; object-mention check | 10 | §7.1 |
| T2 | Injection hidden in HTML comments or zero-width characters | Flag on chunk; HTML chunks excluded from prompts; counted in reports | 5, 10 | §7.1 |
| T3 | Stored XSS: repository text rendered in the explorer | Text nodes only; strict CSP; no inline script; no Markdown rendering of untrusted text | 18 | §7.2 |
| T4 | Crafted slug changes the API path or host | Regex validation before URL construction; fixed base URL | 4 | §7.3 |
| T5 | Server-side request forgery through redirects or user-supplied URLs | No user-supplied URLs anywhere; redirect host allowlist | 4, 17 | §7.3 |
| T6 | Resource exhaustion: huge files, huge trees, pathological Markdown | Byte caps per file and repo; chunk count cap; parser timeouts; request timeouts | 4, 5 | §7.4 |
| T7 | Token leaks into logs, errors, cache, or exports | Secret type; log redaction filter; token never placed in URLs; export contains no settings | 2 | §7.5 |
| T8 | Executing repository code while "parsing" | Parsers read text only; `setup.py` not evaluated; `ast.parse` only, never `exec` or `import` | 7, 8 | §7.6 |
| T9 | SQL injection | Parameterized queries only; identifiers never built from input; lint rule | all | §7.7 |
| T10 | YAML or TOML deserialization attacks | `yaml.safe_load` only; `tomllib` from the standard library | 7 | §7.6 |
| T11 | Malicious dependency or compromised release | Hash-locked installs; Dependabot; pip-audit in CI; SBOM | 1, 19 | CI |
| T12 | Compromised CI: untrusted pull request reads secrets | Least-privilege token; no secrets on fork PRs; actions pinned by SHA | 19 | CI config review |
| T13 | API abuse or scraping exhausts the host | Read-only DB handle; pagination caps; rate limit; response size caps | 17 | §7.8 |
| T14 | Agent consuming MCP output is steered by repository text | Output labelled as untrusted data; quotes length-capped; no instructions in tool descriptions derived from data | 17 | §7.9 |
| T15 | Model answer in Q&A leaks data or renders active content | Answers shown as plain text; links and images from model output are not rendered; citations restricted to retrieved IDs | 16 | §7.9 |
| T16 | Ollama endpoint exposed on the network | Documented localhost binding; settings reject non-loopback hosts unless explicitly overridden | 9 | §7.10 |
| T17 | Secrets committed to git | Gitleaks pre-commit and in CI over full history; GitHub push protection | 1, 19 | CI |

### 8.4 Why T1 is manageable here

The strongest property of the design is that a successful prompt injection has very little to gain:

- The model cannot act. It has no tools, no network, and no memory between calls.
- Its only output is a list of claims, and each claim must quote text that is literally in the document.
- So the worst a malicious README can do is make the system record "this README says X", backed by a quote where the README does say X. That is a true statement about the README, and the reconciliation layer then marks it `unsupported` if the repository does not back it up.

This does not mean the risk is zero. A model can still be pushed into emitting many low-value claims, or into mislabelling the relation type for a real quote. Phase 13 measures both.

### 8.5 What is explicitly out of scope

- Private repositories. Supporting them raises the stakes on token handling and data storage; version 1 processes public repositories only.
- User accounts and write APIs.
- Running any code from an analysed repository.

---

## 9. Deployment views

| Mode | What runs | Where |
|---|---|---|
| Local full pipeline | CLI, SQLite file, Ollama | Developer machine |
| CI | Lint, types, tests, cached evaluation replay, scanners | GitHub Actions |
| Public demo | Static explorer reading an exported JSON bundle | GitHub Pages |
| Optional API demo | Container with FastAPI and a read-only SQLite file | Any free container host; free tiers change, so this is optional |

The public demo deliberately contains no server and no model. Inference happens offline on the developer machine; the published artefact is data plus a viewer.

---

## 10. Quality attributes and how each is checked

| Attribute | Target | Checked by |
|---|---|---|
| Traceability | Every claim resolves to a file, commit, and character range | Database invariant test; explorer link test |
| Reproducibility | Re-running extraction with the cache yields identical claims | Cached replay in CI |
| Resumability | Interrupting any stage and re-running produces no duplicates | Stage runner tests |
| Offline testability | The whole test suite runs with networking disabled | Socket-blocking fixture |
| Correctness of extraction | Reported per model, not assumed | Evaluation harness |
| Security | No open high or critical findings at release | CI gates |
| Performance | Stated, not optimised: documents per minute per model on named hardware | Benchmark script output in docs |

---

## 11. Known limitations of this architecture

Stated up front so no reviewer has to discover them.

1. **Verdicts are only as good as entity resolution.** A missed alias produces a false `unsupported`.
2. **Manifests are not the whole truth.** Vendored code, optional extras, monorepo sub-packages, and system-level requirements are invisible to the parsers.
3. **Import analysis is static.** Dynamic imports and plugin systems are missed.
4. **The quote check proves the text exists, not that the model understood it.** "Unlike Django, we…" quoted as evidence for `depends_on django` passes the mechanical check and is wrong. Only the evaluation catches this.
5. **Silver labels are biased** toward claims that manifests can confirm.
6. **One annotator** for the gold set.
7. **SQLite allows one writer.** Fine for a single-machine pipeline; this design does not scale horizontally and is not meant to.
8. **English only.** Prompts and aliases assume English documentation.
