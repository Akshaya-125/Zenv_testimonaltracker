import type { CSSProperties } from 'react';

type SkeletonProps = {
  width?: number | string;
  height?: number | string;
  radius?: number | string;
  circle?: boolean;
  pill?: boolean;
  dark?: boolean;
  className?: string;
  style?: CSSProperties;
};

function toSize(value: number | string | undefined): string | undefined {
  if (value === undefined) return undefined;
  return typeof value === 'number' ? `${value}px` : value;
}

/** Base shimmer block. Decorative (aria-hidden) — pair with aria-busy / SkeletonStatus on a parent. */
export function Skeleton({
  width,
  height,
  radius,
  circle = false,
  pill = false,
  dark = false,
  className = '',
  style,
}: SkeletonProps) {
  const classes = [
    'skel',
    circle ? 'skel-circle' : '',
    pill ? 'skel-pill' : '',
    dark ? 'skel-dark' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span
      aria-hidden="true"
      className={classes}
      style={{
        ...style,
        width: toSize(width) ?? style?.width,
        height: toSize(height) ?? style?.height,
        borderRadius: radius !== undefined ? toSize(radius) : style?.borderRadius,
      }}
    />
  );
}

export function SkeletonLines({
  lines = 2,
  widths,
  gap = 6,
  className = '',
}: {
  lines?: number;
  widths?: Array<number | string>;
  gap?: number;
  className?: string;
}) {
  return (
    <span className={`skel-lines${className ? ` ${className}` : ''}`} style={{ gap }} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => {
        const fallbackWidth = i === lines - 1 && lines > 1 ? '68%' : '100%';
        return <Skeleton key={i} height={12} width={widths?.[i] ?? fallbackWidth} />;
      })}
    </span>
  );
}

/** Screen-reader-only status announcement; render inside an aria-busy container. */
export function SkeletonStatus({ label }: { label: string }) {
  return (
    <span className="sr-only" role="status">
      {label}
    </span>
  );
}

export type SkeletonCellSpec = {
  kind: 'text' | 'pair' | 'badge' | 'button' | 'select' | 'checks';
  label?: string;
  width?: number | string;
  alignRight?: boolean;
};

/** Renders real <tr>/<td> rows so desktop tables and mobile stacked layouts keep their exact geometry. */
export function SkeletonTableRows({
  rows = 5,
  columns,
}: {
  rows?: number;
  columns: SkeletonCellSpec[];
}) {
  return (
    <>
      {Array.from({ length: rows }, (_, rowIndex) => (
        <tr key={rowIndex} className="skel-table-row" aria-hidden="true">
          {columns.map((col, colIndex) => (
            <td
              key={colIndex}
              data-label={col.label}
              style={col.alignRight ? { textAlign: 'right' } : undefined}
            >
              {col.kind === 'text' && (
                <Skeleton height={13} width={col.width ?? '80%'} />
              )}
              {col.kind === 'pair' && (
                <div className="skel-stack">
                  <Skeleton height={13} width="72%" />
                  <Skeleton height={11} width="94%" />
                </div>
              )}
              {col.kind === 'badge' && (
                <Skeleton pill height={24} width={col.width ?? 92} />
              )}
              {col.kind === 'button' && (
                <Skeleton radius={8} height={32} width={col.width ?? 74} style={col.alignRight ? { marginLeft: 'auto' } : undefined} />
              )}
              {col.kind === 'select' && (
                <Skeleton radius={8} height={38} width={col.width ?? '100%'} />
              )}
              {col.kind === 'checks' && (
                <div className="skel-checks" style={{ gap: '10px 18px' }}>
                  {[0, 1, 2].map((c) => (
                    <span key={c} style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                      <Skeleton width={14} height={14} radius={4} />
                      <Skeleton width={74 + c * 14} height={12} />
                    </span>
                  ))}
                </div>
              )}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
