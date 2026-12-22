export type SkeletonVariant = 'list' | 'card' | 'detail' | 'inline';

function Bar({ width, height, pill }: { width: string | number; height: number; pill?: boolean }) {
  return (
    <div
      className="sk-bar"
      style={{
        width,
        height,
        borderRadius: pill ? 999 : 7,
      }}
    />
  );
}

export function SkeletonPlaceholder({ variant = 'card', count = 3 }: { variant?: SkeletonVariant; count?: number }) {
  if (variant === 'inline') {
    return (
      <div className="sk-stack" aria-hidden="true">
        <Bar width="70%" height={14} />
        <Bar width="45%" height={12} />
      </div>
    );
  }

  if (variant === 'list') {
    return (
      <div className="sk-stack" aria-hidden="true" style={{ padding: 6 }}>
        {Array.from({ length: count }).map((_, idx) => (
          <div key={idx} className="sk-card">
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <Bar width="60%" height={15} />
              <Bar width={46} height={20} pill />
            </div>
            <Bar width="84%" height={12} />
            <div style={{ marginTop: 6 }}>
              <Bar width="54%" height={12} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'detail') {
    return (
      <div className="sk-stack" aria-hidden="true">
        <div className="sk-card">
          <Bar width="42%" height={18} />
          <div style={{ marginTop: 12 }} className="grid">
            <Bar width="100%" height={38} />
            <Bar width="100%" height={38} />
            <Bar width="100%" height={38} />
          </div>
        </div>
        <div className="sk-card">
          <Bar width="36%" height={16} />
          <div style={{ marginTop: 10, display: 'grid', gap: 8 }}>
            <Bar width="100%" height={13} />
            <Bar width="88%" height={13} />
            <Bar width="72%" height={13} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="sk-card" aria-hidden="true">
      <Bar width="50%" height={16} />
      <div style={{ marginTop: 10, display: 'grid', gap: 8 }}>
        <Bar width="100%" height={13} />
        <Bar width="82%" height={13} />
        <Bar width="60%" height={13} />
      </div>
    </div>
  );
}
