import './Skeleton.css';

interface Props {
  width?: string;
  height?: string;
  rows?: number;
}

export function Skeleton({ width = '100%', height = '20px', rows = 1 }: Props) {
  return (
    <div className="skeleton-container" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="skeleton-row"
          style={{ width: i === rows - 1 && rows > 1 ? '60%' : width, height }}
        />
      ))}
      <span className="visually-hidden">Loading</span>
    </div>
  );
}

export function SkeletonRows({ count = 5 }: { count?: number }) {
  return (
    <div className="skeleton-list" role="status" aria-label="Loading content">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton-list-row">
          <div className="skeleton-row" style={{ width: '12px', height: '12px', borderRadius: '50%' }} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className="skeleton-row" style={{ width: `${60 + (i % 3) * 15}%`, height: '16px' }} />
            <div className="skeleton-row" style={{ width: `${40 + (i % 2) * 20}%`, height: '14px' }} />
          </div>
        </div>
      ))}
      <span className="visually-hidden">Loading</span>
    </div>
  );
}
