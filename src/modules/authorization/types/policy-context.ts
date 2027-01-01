export interface PolicyContext {
  userId: string;
  tenantId: string;

  // Organizations assigned to the user and their active descendants.
  accessibleOrganizationIds: string[];

  // Organization targeted by the current operation.
  organizationId?: string;

  regionId?: string;
  zoneId?: string;
  woredaId?: string;

  // Resource ownership for SELF-scoped permissions.
  resourceOwnerId?: string;
  requireOrganization?: boolean;
}
