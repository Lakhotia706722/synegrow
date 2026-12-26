import { type AuditAction, type AuditEntry } from "@/lib/types";
import { newId } from "@/lib/mock/id";

export function createAuditEntry(params: {
  actorUserId: string;
  actorRole: AuditEntry["actorRole"];
  action: AuditAction;
  entityType: AuditEntry["entityType"];
  entityId: string;
  summary: string;
  reason?: string;
  at?: Date;
}): AuditEntry {
  return {
    id: newId("AUD"),
    at: (params.at ?? new Date()).toISOString(),
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    summary: params.summary,
    reason: params.reason,
  };
}
