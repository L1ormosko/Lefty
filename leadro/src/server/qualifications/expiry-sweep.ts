import { withTenant } from "@/server/db";
import { deliverAfterCommit, notifyInTx, registerNotificationTargetResolver } from "@/server/notifications";
import { findExpiringQualifications } from "./expiring";

/**
 * The credential expiry sweep (§10.1, §14.2), run per tenant by the scheduled job `qualifications.expiry_sweep`
 * (Phase 7 Task 2). The employee hears that a VERIFIED credential expires within the tenant's `qualificationWarningDays`
 * ("expiring") or expired within the last `EXPIRED_LOOKBACK_DAYS` days ("expired"; older ones are not raised when the
 * sweep first runs). Idempotent per credential and expiry date (`<qualificationId>:expiring:<expiresOn>`), the dedupe key
 * fixed in Phase 2: a re-run notifies nobody twice, a renewal (new date) notifies again.
 *
 * Recipients must hold `qualifications.view` over the employee (the Technician template holds it OWN); the notification
 * engine drops anyone else. Limitation: managers and HR are not notified here; they use `GET /qualifications/expiring`.
 */

const EXPIRED_LOOKBACK_DAYS = 7;

export interface QualificationExpirySweepResult {
  /** Notifications created (not rows looked at). */
  expiring: number;
  expired: number;
}

/** Read-time access of the `qualification` notification target: the recipient's CURRENT `qualifications.view` decides. */
export function registerQualificationNotificationTarget(): void {
  registerNotificationTargetResolver("qualification", "qualifications.view", async (tx, subject, qualificationId) => {
    const row = await tx.employeeQualification.findFirst({ where: { id: qualificationId, tenantId: subject.tenantId }, select: { employeeId: true } });
    return row ? { employeeId: row.employeeId } : null;
  });
}
registerQualificationNotificationTarget();

/** Sweeps one tenant as of `now`. Notifications are written in one transaction and delivered after it commits. */
export async function sweepQualificationExpiry(tenantId: string, now: Date = new Date()): Promise<QualificationExpirySweepResult> {
  const created = await withTenant(tenantId, async (tx) => {
    const rows = await findExpiringQualifications(tx, tenantId, { includeExpired: true, now });
    const result = { expiring: [] as string[], expired: [] as string[] };
    for (const row of rows) {
      if (row.userId === null || row.daysRemaining < -EXPIRED_LOOKBACK_DAYS) continue;
      const expired = row.daysRemaining < 0;
      const notified = await notifyInTx(tx, {
        tenantId,
        eventType: expired ? "qualification.expired" : "qualification.expiring",
        eventId: `${row.qualificationId}:${expired ? "expired" : "expiring"}:${row.expiresOn}`,
        recipientUserIds: [row.userId],
        target: { targetType: "qualification", targetId: row.qualificationId, permission: "qualifications.view", resource: { employeeId: row.employeeId } },
      });
      (expired ? result.expired : result.expiring).push(...notified.createdNotificationIds);
    }
    return result;
  }, { timeout: 60_000 });
  await deliverAfterCommit(tenantId, [...created.expiring, ...created.expired]);
  return { expiring: created.expiring.length, expired: created.expired.length };
}
