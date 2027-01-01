import { AuthRepository } from "@/modules/auth/repositories/auth.repository";
import { OrganizationScopeService } from "@/modules/organization/services/organization-scope.service";
import { RoleHierarchyService } from "./role-hierarchy.service";
import { CurrentUser } from "@/core/auth/types/current-user";

export class AuthorizationContextService {
  private repo = new AuthRepository();
  private hierarchyService = new RoleHierarchyService();
  private organizationScopeService = new OrganizationScopeService();

  async build(userId: string): Promise<CurrentUser | null> {
    const user = await this.repo.findUserForAuthorization(userId);

    if (!user) {
      return null;
    }

    // 1. Get the user's assigned roles
    const roles = [
      ...new Set(user.organizationRoles.map((x) => x.role.roleKey)),
    ];

    // 2. Get directly assigned organization IDs
    const organizations = [
      ...new Set(user.organizationRoles.map((x) => x.organizationId)),
    ];

    // 3. Resolve all organizations the user can access
    const accessibleOrganizationIds =
      await this.organizationScopeService.getAccessibleOrganizationIds(
        user.tenantId,
        organizations,
      );

    // 4. Collect permissions and permission grants
    const permissionSet = new Set<string>();
    const permissionGrants = [];

    for (const orgRole of user.organizationRoles) {
      const assignmentOrganizationId = orgRole.organizationId;

      const inheritedPermissions = await this.hierarchyService.getPermissions(
        orgRole.roleId,
        user.tenantId,
        assignmentOrganizationId,
      );

      inheritedPermissions.forEach((permission) =>
        permissionSet.add(permission),
      );

      const grants = await this.hierarchyService.getPermissionGrants(
        orgRole.roleId,
        user.tenantId,
        assignmentOrganizationId,
      );

      permissionGrants.push(...grants);
    }

    const permissions = [...permissionSet];

    // 5. Return the complete authorization context
    return {
      userId: user.id,
      tenantId: user.tenantId,
      email: user.email,
      profile: user.profile,
      roles,
      organizations,
      accessibleOrganizationIds,
      permissions,
      permissionGrants,
    };
  }
}
