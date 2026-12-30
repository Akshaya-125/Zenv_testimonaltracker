import { useEffect, useMemo, useState } from 'react';
import ReactApexChart from 'react-apexcharts';
import type { ApexOptions } from 'apexcharts';
import {
  SUBMISSION_TYPE_LABELS,
  type SubmissionReportPeriod,
  type SubmissionReportResponse,
  type SubmissionType,
} from '@zenv/shared';
import { adminFetch } from '../lib/api';
import { AdminReportsSkeleton } from './Skeletons';

const ACTIVITY_TYPES: SubmissionType[] = [
  'testimonial_video',
  'linkedin_post',
  'referral',
  'campus_ambassador',
];

type ComparePeriod = SubmissionReportPeriod | 'none';

const FEATURE_META: Record<SubmissionType, { color: string; soft: string; icon: string }> = {
  testimonial_video: { color: '#163452', soft: '#e8eef5', icon: 'TV' },
  linkedin_post: { color: '#0b7a86', soft: '#e6f7f8', icon: 'LI' },
  referral: { color: '#1f8f6a', soft: '#e7f5ef', icon: 'RF' },
  campus_ambassador: { color: '#d28a1f', soft: '#fbf3e3', icon: 'CA' },
};

function dateForPeriod(period: SubmissionReportPeriod) {
  const today = new Date();
  const year = today.getUTCFullYear();
  const month = String(today.getUTCMonth() + 1).padStart(2, '0');
  const day = String(today.getUTCDate()).padStart(2, '0');

  if (period === 'day') return `${year}-${month}-${day}`;
  if (period === 'month') return `${year}-${month}`;
  return String(year);
}

function previousDateForPeriod(period: SubmissionReportPeriod) {
  const today = new Date();
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();
  const day = today.getUTCDate();

  if (period === 'day') {
    const previous = new Date(Date.UTC(year, month, day - 1));
    return dateForPeriodValue(previous, period);
  }
  if (period === 'month') {
    const previous = new Date(Date.UTC(year, month - 1, 1));
    return dateForPeriodValue(previous, period);
  }
  return String(year - 1);
}

function dateForPeriodValue(date: Date, period: SubmissionReportPeriod) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');

  if (period === 'day') return `${year}-${month}-${day}`;
  if (period === 'month') return `${year}-${month}`;
  return String(year);
}

function formatDelta(current: number, previous: number) {
  const diff = current - previous;
  if (previous === 0) {
    if (current === 0) return { label: 'No change', tone: 'neutral' as const, pct: 0, diff: 0 };
    return { label: `+${current} new`, tone: 'up' as const, pct: 100, diff };
  }
  const pct = Math.round((diff / previous) * 100);
  if (diff === 0) return { label: 'No change', tone: 'neutral' as const, pct: 0, diff };
  return {
    label: `${diff > 0 ? '+' : ''}${diff} (${diff > 0 ? '+' : ''}${pct}%)`,
    tone: diff > 0 ? ('up' as const) : ('down' as const),
    pct,
    diff,
  };
}

function periodLabel(period: SubmissionReportPeriod) {
  if (period === 'day') return 'date';
  if (period === 'month') return 'month';
  return 'year';
}

export function AdminReportsCard({ mode = 'button' }: { mode?: 'button' | 'embedded' }) {
  const embedded = mode === 'embedded';
  const [open, setOpen] = useState(embedded);
  const [period, setPeriod] = useState<SubmissionReportPeriod>('month');
  const [selectedDate, setSelectedDate] = useState(dateForPeriod('month'));
  const [compare, setCompare] = useState<ComparePeriod>('month');
  const [compareDate, setCompareDate] = useState(previousDateForPeriod('month'));
  const [report, setReport] = useState<SubmissionReportResponse | null>(null);
  const [loading, setLoading] = useState(embedded);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    const params = new URLSearchParams({
      period,
      date: selectedDate,
    });
    if (compare !== 'none') params.set('compare', compare);
    if (compare !== 'none') params.set('compareDate', compareDate);

    adminFetch<SubmissionReportResponse>(`/api/admin/reports/submissions?${params}`)
      .then((data) => {
        if (!cancelled) setReport(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setReport(null);
          setError(err instanceof Error ? err.message : 'Failed to load report.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, period, selectedDate, compare, compareDate]);

  const chartSeries = useMemo(() => {
    if (!report) return [];
    const current = {
      name: report.current.label,
      data: ACTIVITY_TYPES.map((type) => report.current.byType[type]),
    };
    if (!report.previous) return [current];
    return [
      current,
      {
        name: report.previous.label,
        data: ACTIVITY_TYPES.map((type) => report.previous?.byType[type] ?? 0),
      },
    ];
  }, [report]);

  const barOptions = useMemo<ApexOptions>(() => ({
    chart: {
      type: 'bar',
      toolbar: { show: false },
      fontFamily: 'DM Sans, sans-serif',
      animations: { speed: 350 },
      stacked: false,
    },
    colors: ['#163452', '#79d7de'],
    plotOptions: {
      bar: {
        horizontal: false,
        columnWidth: report?.previous ? '52%' : '42%',
        borderRadius: 6,
        borderRadiusApplication: 'end',
      },
    },
    dataLabels: {
      enabled: true,
      offsetY: -18,
      style: { fontSize: '11px', fontWeight: 700, colors: ['#35506a'] },
      background: { enabled: false },
    },
    stroke: { show: true, width: 2, colors: ['transparent'] },
    legend: {
      position: 'top',
      horizontalAlign: 'right',
      fontSize: '12px',
      markers: { size: 8, shape: 'circle' as const },
      itemMargin: { horizontal: 10, vertical: 0 },
    },
    xaxis: {
      categories: ACTIVITY_TYPES.map((type) => SUBMISSION_TYPE_LABELS[type]),
      axisBorder: { show: false },
      axisTicks: { show: false },
      labels: { style: { colors: '#61758a', fontSize: '12px' } },
    },
    yaxis: {
      min: 0,
      forceNiceScale: true,
      labels: {
        style: { colors: '#61758a', fontSize: '12px' },
        formatter: (value) => String(Math.round(value)),
      },
    },
    grid: {
      borderColor: '#e6edf3',
      strokeDashArray: 4,
      padding: { left: 8, right: 8, top: 0 },
    },
    tooltip: {
      shared: true,
      intersect: false,
      y: {
        formatter: (value) => `${Math.round(value ?? 0)} submission${value === 1 ? '' : 's'}`,
      },
    },
  }), [report?.previous]);

  const donutOptions = useMemo<ApexOptions>(() => ({
    chart: { type: 'donut', fontFamily: 'DM Sans, sans-serif' },
    labels: ACTIVITY_TYPES.map((type) => SUBMISSION_TYPE_LABELS[type]),
    colors: ACTIVITY_TYPES.map((type) => FEATURE_META[type].color),
    legend: { position: 'bottom', fontSize: '12px', markers: { size: 8, shape: 'circle' as const } },
    dataLabels: { enabled: true, formatter: (val) => `${Math.round(Number(val))}%` },
    plotOptions: {
      pie: {
        donut: {
          size: '68%',
          labels: {
            show: true,
            name: { show: true, fontSize: '12px', color: '#61758a' },
            value: { show: true, fontSize: '22px', fontWeight: 700, color: '#13283e' },
            total: {
              show: true,
              label: 'Total',
              fontSize: '12px',
              color: '#61758a',
              formatter: (w) => {
                const total = (w.globals.seriesTotals as number[]).reduce((a, b) => a + b, 0);
                return String(total);
              },
            },
          },
        },
      },
    },
    stroke: { width: 2, colors: ['#fff'] },
    tooltip: { y: { formatter: (value) => `${value} submission${value === 1 ? '' : 's'}` } },
  }), []);

  const donutSeries = useMemo(() => {
    if (!report) return ACTIVITY_TYPES.map(() => 0);
    return ACTIVITY_TYPES.map((type) => report.current.byType[type]);
  }, [report]);

  const totalDelta = useMemo(() => {
    if (!report?.previous) return null;
    return formatDelta(report.current.total, report.previous.total);
  }, [report]);

  const biggestMover = useMemo(() => {
    if (!report?.previous) return null;
    let best: { type: SubmissionType; diff: number } | null = null;
    for (const type of ACTIVITY_TYPES) {
      const diff = report.current.byType[type] - (report.previous.byType[type] ?? 0);
      if (!best || Math.abs(diff) > Math.abs(best.diff)) best = { type, diff };
    }
    return best;
  }, [report]);

  function openReport(comparePeriod: ComparePeriod = 'month') {
    setCompare(comparePeriod);
    if (comparePeriod !== 'none') {
      setCompareDate(previousDateForPeriod(comparePeriod));
    }
    setLoading(true);
    setOpen(true);
  }

  function changePeriod(nextPeriod: SubmissionReportPeriod) {
    setPeriod(nextPeriod);
    setSelectedDate(dateForPeriod(nextPeriod));
  }

  function changeComparePeriod(nextCompare: ComparePeriod) {
    setCompare(nextCompare);
    if (nextCompare !== 'none') {
      setCompareDate(previousDateForPeriod(nextCompare));
    }
  }

  function renderReportBody() {
    return (
      <>
        <div className="ws-report-controls">
          <div className="ws-field-inline">
            <label className="ws-label" htmlFor="report-period">Period</label>
            <select
              id="report-period"
              className="ws-select"
              value={period}
              onChange={(event) => changePeriod(event.target.value as SubmissionReportPeriod)}
            >
              <option value="day">Date</option>
              <option value="month">Month</option>
              <option value="year">Year</option>
            </select>
          </div>
          <div className="ws-field-inline">
            <label className="ws-label" htmlFor="report-date">
              {period === 'day' ? 'Date' : period === 'month' ? 'Month' : 'Year'}
            </label>
            <input
              id="report-date"
              className="ws-input"
              type={period === 'day' ? 'date' : period === 'month' ? 'month' : 'number'}
              value={selectedDate}
              min={period === 'year' ? '2000' : undefined}
              max={period === 'year' ? '2100' : undefined}
              onChange={(event) => setSelectedDate(event.target.value)}
            />
          </div>
          <div className="ws-field-inline">
            <label className="ws-label" htmlFor="report-compare">Compare with</label>
            <select
              id="report-compare"
              className="ws-select"
              value={compare}
              onChange={(event) => changeComparePeriod(event.target.value as ComparePeriod)}
            >
              <option value="none">No comparison</option>
              <option value="day">Date</option>
              <option value="month">Month</option>
              <option value="year">Year</option>
            </select>
          </div>
          {compare !== 'none' && (
            <div className="ws-field-inline">
              <label className="ws-label" htmlFor="report-compare-date">
                Comparison {periodLabel(compare)}
              </label>
              <input
                id="report-compare-date"
                className="ws-input"
                type={compare === 'day' ? 'date' : compare === 'month' ? 'month' : 'number'}
                value={compareDate}
                min={compare === 'year' ? '2000' : undefined}
                max={compare === 'year' ? '2100' : undefined}
                onChange={(event) => setCompareDate(event.target.value)}
              />
            </div>
          )}
        </div>

        {error && <div className="ws-alert error" style={{ marginTop: 14 }}>{error}</div>}
        {loading && <AdminReportsSkeleton />}

        {!loading && report && (
          <div className="ws-report-dashboard">
            <div className="ws-report-kpis">
              <div className="ws-report-kpi lead">
                <span className="ws-report-kpi-label">Current period</span>
                <strong className="ws-report-kpi-value">{report.current.total}</strong>
                <span className="ws-report-kpi-meta">{report.current.label}</span>
              </div>
              <div className="ws-report-kpi">
                <span className="ws-report-kpi-label">Previous period</span>
                <strong className="ws-report-kpi-value">{report.previous ? report.previous.total : '—'}</strong>
                <span className="ws-report-kpi-meta">{report.previous ? report.previous.label : 'Comparison off'}</span>
              </div>
              <div className="ws-report-kpi">
                <span className="ws-report-kpi-label">Overall change</span>
                <strong className={`ws-report-kpi-value ${totalDelta ? `tone-${totalDelta.tone}` : ''}`}>
                  {totalDelta ? (totalDelta.diff > 0 ? `+${totalDelta.diff}` : String(totalDelta.diff)) : '—'}
                </strong>
                <span className={`ws-report-kpi-meta ${totalDelta ? `tone-${totalDelta.tone}` : ''}`}>
                  {totalDelta ? totalDelta.label : 'Select a comparison period'}
                </span>
              </div>
              <div className="ws-report-kpi">
                <span className="ws-report-kpi-label">Biggest mover</span>
                <strong className="ws-report-kpi-value compact">
                  {biggestMover ? SUBMISSION_TYPE_LABELS[biggestMover.type] : '—'}
                </strong>
                <span className={`ws-report-kpi-meta ${biggestMover ? (biggestMover.diff > 0 ? 'tone-up' : biggestMover.diff < 0 ? 'tone-down' : 'tone-neutral') : ''}`}>
                  {biggestMover
                    ? `${biggestMover.diff > 0 ? '+' : ''}${biggestMover.diff} vs previous`
                    : 'Compare to see movement'}
                </span>
              </div>
            </div>

            <div className="ws-report-charts">
              <div className="ws-report-chart-card">
                <div className="ws-report-chart-head">
                  <div>
                    <p className="ws-label">Feature comparison</p>
                    <h3 className="ws-report-chart-title">Submissions by activity</h3>
                    <p className="ws-report-chart-sub">Current period vs selected comparison period.</p>
                  </div>
                  {report.previous && <span className="ws-report-pill">Comparing</span>}
                </div>
                <div className="report-chart">
                  <ReactApexChart options={barOptions} series={chartSeries} type="bar" height={340} />
                </div>
              </div>

              <div className="ws-report-chart-card">
                <div className="ws-report-chart-head">
                  <div>
                    <p className="ws-label">Distribution</p>
                    <h3 className="ws-report-chart-title">Current period split</h3>
                    <p className="ws-report-chart-sub">Share of submissions for each feature.</p>
                  </div>
                </div>
                <div className="report-chart">
                  <ReactApexChart options={donutOptions} series={donutSeries} type="donut" height={340} />
                </div>
              </div>
            </div>

            <div className="ws-report-feature-section">
              <div className="ws-report-section-head">
                <div>
                  <p className="ws-label">Per-feature breakdown</p>
                  <h3 className="ws-report-chart-title">Each feature vs previous submissions</h3>
                </div>
                <p className="ws-report-chart-sub">Compare volume and change for every activity type.</p>
              </div>

              <div className="ws-report-feature-grid">
                {ACTIVITY_TYPES.map((type) => {
                  const current = report.current.byType[type];
                  const previous = report.previous?.byType[type] ?? 0;
                  const delta = report.previous ? formatDelta(current, previous) : null;
                  const max = Math.max(current, previous, 1);
                  const meta = FEATURE_META[type];
                  const miniOptions: ApexOptions = {
                    chart: { type: 'bar', toolbar: { show: false }, sparkline: { enabled: false }, fontFamily: 'DM Sans, sans-serif' },
                    plotOptions: { bar: { horizontal: true, borderRadius: 5, barHeight: '52%', distributed: true } },
                    colors: [meta.color, '#c9d9e6'],
                    dataLabels: { enabled: true, textAnchor: 'start', offsetX: 4, style: { fontSize: '11px', colors: ['#243b53'] }, formatter: (val, opt) => `${(opt?.dataPointIndex ?? 0) === 0 ? 'Current' : 'Previous'}: ${val}` },
                    xaxis: { categories: ['Current', 'Previous'], max: Math.max(max, 1), labels: { show: false }, axisBorder: { show: false }, axisTicks: { show: false } },
                    yaxis: { labels: { show: false } },
                    grid: { show: false, padding: { left: 8, right: 18, top: -10, bottom: -10 } },
                    legend: { show: false },
                    tooltip: { y: { formatter: (val) => `${val} submission${val === 1 ? '' : 's'}` } },
                  };
                  const miniSeries = [{ name: 'Submissions', data: report.previous ? [current, previous] : [current] }];
                  const miniOpts = report.previous ? miniOptions : {
                    ...miniOptions,
                    colors: [meta.color],
                    xaxis: { ...miniOptions.xaxis, categories: ['Current'] },
                    dataLabels: { ...miniOptions.dataLabels, formatter: (val) => `Current: ${val}` },
                  } as ApexOptions;

                  return (
                    <article className="ws-report-feature-card" key={type}>
                      <div className="ws-report-feature-top">
                        <div className="ws-report-feature-icon" style={{ background: meta.soft, color: meta.color }}>
                          {meta.icon}
                        </div>
                        <div className="ws-report-feature-heading">
                          <p className="ws-report-feature-name">{SUBMISSION_TYPE_LABELS[type]}</p>
                          <p className="ws-report-feature-sub">{report.current.label}</p>
                        </div>
                        {delta && <span className={`ws-report-delta tone-${delta.tone}`}>{delta.label}</span>}
                      </div>

                      <div className="ws-report-feature-values">
                        <div>
                          <span className="ws-report-value-label">Current</span>
                          <strong className="ws-report-value" style={{ color: meta.color }}>{current}</strong>
                        </div>
                        <div>
                          <span className="ws-report-value-label">Previous</span>
                          <strong className="ws-report-value muted">{report.previous ? previous : '—'}</strong>
                        </div>
                        <div>
                          <span className="ws-report-value-label">Difference</span>
                          <strong className={`ws-report-value ${delta ? `tone-${delta.tone}` : ''}`}>
                            {delta ? (delta.diff > 0 ? `+${delta.diff}` : String(delta.diff)) : '—'}
                          </strong>
                        </div>
                      </div>

                      <div className="ws-report-feature-chart">
                        <ReactApexChart options={miniOpts} series={miniSeries} type="bar" height={report.previous ? 110 : 74} />
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  if (embedded) {
    return (
      <section className="ws-panel">
        <div className="ws-panel-head">
          <div>
            <h2 className="ws-panel-title">Submission reports</h2>
            <p className="ws-panel-desc">Per-feature submission counts and period-over-period comparison.</p>
          </div>
        </div>
        <div className="ws-drawer-body">{renderReportBody()}</div>
      </section>
    );
  }

  return (
    <>
      <button type="button" className="ws-btn ws-btn-sm" onClick={() => openReport()}>
        Reports
      </button>

      {open && (
        <div
          className="ws-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Submission reports"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div className="ws-drawer ws-modal">
            <div className="ws-drawer-head">
              <div>
                <p className="ws-drawer-kicker">Pilot operations</p>
                <h2 className="ws-drawer-title">Submission reports</h2>
                <p className="ws-drawer-id">Per-feature counts and previous-period comparison</p>
              </div>
              <button
                type="button"
                className="ws-drawer-close"
                onClick={() => setOpen(false)}
                aria-label="Close reports"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>

            <div className="ws-drawer-body">{renderReportBody()}</div>
          </div>
        </div>
      )}
    </>
  );
}
