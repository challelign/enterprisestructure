import { PermissionEffect, ScopeType } from "@/generated/prisma/enums";

export interface PermissionGrant {
  permissionKey: string;

  effect: PermissionEffect;

  roleId: string;
  roleKey: string;

  // Organization where the user's role was assigned.
  assignmentOrganizationId: string;

  // Scope defined by the permission itself.
  permissionScopeType: ScopeType;

  conditions?: unknown;
}
