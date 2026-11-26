export type Verdict = 'supported' | 'unsupported' | 'contradicted' | 'unverifiable' | 'undocumented';
export type ItemKind = 'claim' | 'fact';
export type EntityType = 'language' | 'package' | 'framework' | 'service' | 'tool' | 'concept';
export type Relation = 'written_in' | 'depends_on' | 'requires_service' | 'integrates_with' | 'alternative_to' | 'supersedes' | 'imports';
export type SourceKind = 'manifest' | 'lockfile' | 'import' | 'container' | 'ci';
export type Scope = 'runtime' | 'dev' | 'optional' | 'build';

export interface Evidence {
  path: string;
  line: number;
  before: string;
  quote: string;
  after: string;
}

export interface Fact {
  path: string;
  line: number;
  raw: string;
  sourceKind: SourceKind;
  scope: Scope;
}

export interface Run {
  model: string;
  promptVersion: string;
}

export interface EntityRef {
  id: number;
  name: string;
  type: EntityType;
}

export interface Item {
  id: string;
  kind: ItemKind;
  repo: string;
  sha: string;
  relation: Relation;
  object: EntityRef;
  verdict: Verdict;
  ruleId: string;
  explanation: string;
  evidence: Evidence | null;
  fact: Fact | null;
  run: Run | null;
}

export interface VerdictCounts {
  supported: number;
  unsupported: number;
  contradicted: number;
  unverifiable: number;
  undocumented: number;
}

export interface Summary {
  generatedAt: string;
  repoCount: number;
  claimCount: number;
  factCount: number;
  verdictCounts: VerdictCounts;
  benchmark: BenchmarkRow[];
}

export interface BenchmarkRow {
  model: string;
  relation: string;
  precision: number;
  recall: number;
  f1: number;
  quoteRejectionRate: number;
}

export interface RepoEntry {
  slug: string;
  sha: string;
  snapshotDate: string;
  verdictCounts: VerdictCounts;
}

export interface Entity {
  id: number;
  name: string;
  type: EntityType;
  factRepoCount: number;
  claimRepoCount: number;
}

export interface RepoDetail {
  slug: string;
  sha: string;
  items: Item[];
}

export interface TechDetail {
  entity: Entity;
  items: Item[];
}

export const VERDICT_ORDER: Verdict[] = ['contradicted', 'unsupported', 'undocumented', 'supported', 'unverifiable'];

export const VERDICT_LABELS: Record<Verdict, string> = {
  supported: 'Supported',
  unsupported: 'Unsupported',
  contradicted: 'Contradicted',
  unverifiable: 'Unverifiable',
  undocumented: 'Undocumented',
};

export const RELATION_LABELS: Record<Relation, string> = {
  written_in: 'written in',
  depends_on: 'depends on',
  requires_service: 'requires service',
  integrates_with: 'integrates with',
  alternative_to: 'alternative to',
  supersedes: 'supersedes',
  imports: 'imports',
};
