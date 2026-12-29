import { Prisma } from "@/generated/prisma/browser";
import { AuditActionType } from "@/generated/prisma/enums";

export type AuditPayload = Prisma.AuthorizationAuditUncheckedCreateInput;

/*

export interface AuditPayload {
  tenantId: string;
  userId?: string;
  actionType: AuditActionType;
  resourceType?: string;
  resourceId?: string;
  permissionRequired?: string;
  granted: boolean;
  reason?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  organizationId?: string | null;
  metadata?: {} | Record<string, unknown>;
}

*/
