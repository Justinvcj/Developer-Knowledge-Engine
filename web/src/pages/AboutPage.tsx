import { motion } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import type { Summary } from '../types/data';
import { VerdictMark } from '../components/VerdictMark';
import { Skeleton } from '../components/Skeleton';
import { ErrorState } from '../components/ErrorState';
import { useData } from '../hooks/useData';
import { scaleTap } from '../utils/motion';
import './AboutPage.css';

interface Props {
  onNavigate: (path: string) => void;
}

const BASE = import.meta.env.BASE_URL;

export function AboutPage({ onNavigate }: Props) {
  const { data, loading, error } = useData<Summary>(`${BASE}data/summary.json`);

  return (
    <div className="about-page">
      <div className="about-header">
        <motion.button
          className="icon-button"
          onClick={() => onNavigate('/')}
          aria-label="Back to home"
          {...scaleTap}
        >
          <ArrowLeft size={20} />
        </motion.button>
        <h1 className="about-title">About this tool</h1>
      </div>

      <section className="about-section">
        <h2 className="about-heading">What it does</h2>
        <p>
          Developer Knowledge Engine reads public GitHub repositories and builds a technology
          graph. It compares what the documentation says against what the code actually shows.
        </p>
        <p>
          It produces two kinds of relationships:
        </p>
        <dl className="about-definitions">
          <dt>Fact</dt>
          <dd>
            Parsed deterministically from a manifest, lockfile, Dockerfile, CI file or import
            statement. Has a file path and line number. Trustworthy.
          </dd>
          <dt>Claim</dt>
          <dd>
            Something the repository's documentation says, extracted by a language model.
            Always carries a verbatim quote from the source text.
          </dd>
        </dl>
      </section>

      <section className="about-section">
        <h2 className="about-heading">Verdicts</h2>
        <p>
          Every claim is compared against the facts and receives one verdict:
        </p>
        <div className="about-verdict-list">
          <div className="about-verdict-row">
            <VerdictMark verdict="supported" size={14} />
            <strong>Supported</strong>
            <span>A fact backs it up.</span>
          </div>
          <div className="about-verdict-row">
            <VerdictMark verdict="unsupported" size={14} />
            <strong>Unsupported</strong>
            <span>Checkable, but no evidence found. This does not mean the claim is false.</span>
          </div>
          <div className="about-verdict-row">
            <VerdictMark verdict="contradicted" size={14} />
            <strong>Contradicted</strong>
            <span>A fact explicitly conflicts with this claim.</span>
          </div>
          <div className="about-verdict-row">
            <VerdictMark verdict="unverifiable" size={14} />
            <strong>Unverifiable</strong>
            <span>Cannot be checked from the repository contents alone.</span>
          </div>
          <div className="about-verdict-row">
            <VerdictMark verdict="undocumented" size={14} />
            <strong>Undocumented</strong>
            <span>A real dependency the documentation never mentions.</span>
          </div>
        </div>
      </section>

      <section className="about-section">
        <h2 className="about-heading">Known limitations</h2>
        <ul className="about-limitations">
          <li>
            Claims are extracted by a language model and may be inaccurate. The quote is always
            preserved so you can check the original context.
          </li>
          <li>
            Facts come from a fixed set of manifest and import patterns. Unusual build systems
            or dynamic dependencies may be missed.
          </li>
          <li>
            "Unsupported" means no evidence was found, not that the claim is wrong. The tool
            may simply not know where to look.
          </li>
          <li>
            Snapshots are taken at a single commit. The repository may have changed since then.
          </li>
          <li>
            The benchmark measures the extraction model, not the codebase. A high F1 score on
            one relation does not guarantee accuracy on another.
          </li>
        </ul>
      </section>

      <section className="about-section">
        <h2 className="about-heading">Benchmark (sample)</h2>
        <p className="about-note">
          These numbers are illustrative sample data, not real measurements.
        </p>
        {loading && <Skeleton width="100%" height="200px" />}
        {error && <ErrorState message={error} />}
        {data?.benchmark && (
          <div className="about-table-container">
            <table className="about-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Relation</th>
                  <th>Precision</th>
                  <th>Recall</th>
                  <th>F1</th>
                  <th>Quote rejection</th>
                </tr>
              </thead>
              <tbody>
                {data.benchmark.map((row, i) => (
                  <tr key={i}>
                    <td className="mono">{row.model}</td>
                    <td>{row.relation}</td>
                    <td className="tabular">{(row.precision * 100).toFixed(1)}%</td>
                    <td className="tabular">{(row.recall * 100).toFixed(1)}%</td>
                    <td className="tabular">{(row.f1 * 100).toFixed(1)}%</td>
                    <td className="tabular">{(row.quoteRejectionRate * 100).toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="about-section">
        <h2 className="about-heading">Data notice</h2>
        <p>
          The data shown in this instance is illustrative sample data generated for
          demonstration purposes. It uses real repository names with plausible but fictional
          claims and verdicts. It does not represent actual analysis results.
        </p>
      </section>
    </div>
  );
}
