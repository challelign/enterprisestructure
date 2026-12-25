import { PermissionGrant } from "@/modules/authorization/types/permission-grant";
export interface CurrentUser {
  userId: string;
  tenantId: string;
  email: string;
  profile: unknown;
  roles: string[];
  // Organizations directly assigned to the user
  organizations: string[];
  // Assigned organizations and all accessible descendants
  accessibleOrganizationIds: string[];

  permissions: string[];
  permissionGrants: PermissionGrant[];
}
