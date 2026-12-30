import type { ReportRecord } from '@zenv/shared';
import type { ContentReportRow } from './db/schema';

export function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function mapReportRecord(
  row: ContentReportRow,
  reporter: { name: string; email: string; accountScore: number },
): ReportRecord {
  return {
    id: row.id,
    reporterUserId: row.reporterUserId,
    reporterName: reporter.name,
    reporterEmail: reporter.email,
    reporterAccountScore: reporter.accountScore,
    targetType: row.targetType,
    targetId: row.targetId,
    reason: row.reason,
    details: row.details,
    status: row.status,
    verifiedAt: toIso(row.verifiedAt),
    verifiedByUserId: row.verifiedByUserId,
    adminNotes: row.adminNotes,
    takedownAt: toIso(row.takedownAt),
    createdAt: toIso(row.createdAt)!,
  };
}
