interface Props {
  message: string;
}

export function ErrorState({ message }: Props) {
  return (
    <div className="error-state" role="alert">
      <p style={{ color: 'var(--color-text)', fontSize: 'var(--size-17)', fontWeight: 500 }}>
        Something went wrong
      </p>
      <p style={{ color: 'var(--color-text-secondary)', marginTop: '4px' }}>{message}</p>
    </div>
  );
}

export function EmptyState({ message }: Props) {
  return (
    <div className="empty-state" role="status">
      <p style={{ color: 'var(--color-text-secondary)' }}>{message}</p>
    </div>
  );
}
