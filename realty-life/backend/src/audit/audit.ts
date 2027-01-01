import type { Db } from '../database/database.module.js';

export interface AuditEvent {
  action: 'account.registered' | 'session.started' | 'session.ended' | 'session.token_reuse_detected';
  actorUserId: string;
  ip: string | null;
  details?: Record<string, unknown>;
}

/** Takes the caller's transaction so the record commits or rolls back with the action it describes. */
export async function recordAudit(db: Db, event: AuditEvent): Promise<void> {
  await db
    .insertInto('audit_logs')
    .values({
      action: event.action,
      actor_user_id: event.actorUserId,
      ip: event.ip,
      details: JSON.stringify(event.details ?? {}),
    })
    .execute();
}
