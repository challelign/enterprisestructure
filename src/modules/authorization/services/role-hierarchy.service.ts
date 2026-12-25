
import { AuthorizationRepository } from "../repositories/authorization.repository";
import { PermissionGrant } from "../types/permission-grant";

export class RoleHierarchyService {
  private repo = new AuthorizationRepository();

  async getPermissions(
    roleId: string,
    tenantId: string,
  ): Promise<string[]> {
    const grants = await this.getPermissionGrants(roleId, tenantId);

    return [...new Set(grants.map((grant) => grant.permissionKey))];
  }

  async getPermissionGrants(
    roleId: string,
    tenantId: string,
  ): Promise<PermissionGrant[]> {
    const grants: PermissionGrant[] = [];
    const visited = new Set<string>();

    await this.walkRoleGrants(roleId, tenantId, grants, visited);

    return grants;
  }

  private async walkRoleGrants(
    roleId: string,
    tenantId: string,
    grants: PermissionGrant[],
    visited: Set<string>,
  ): Promise<void> {
    // Prevent circular inheritance.
    if (visited.has(roleId)) {
      return;
    }

    visited.add(roleId);

    // Only load roles and grants belonging to the user's tenant.
    const role = await this.repo.findRoleWithPermissions(
      roleId,
      tenantId,
    );

    // A missing, inactive, deleted, or cross-tenant role
    // contributes no permissions.
    if (!role) {
      return;
    }

    // Preserve both ALLOW and DENY grants.
    for (const rp of role.permissions) {
      grants.push({
        permissionKey: rp.permission.permissionKey,
        effect: rp.effect,
        roleId: role.id,
        roleKey: role.roleKey,
        conditions: rp.conditions,
      });
    }

    // Continue through the parent role using the SAME tenant ID.
    if (role.inheritsFromId) {
      await this.walkRoleGrants(
        role.inheritsFromId,
        tenantId,
        grants,
        visited,
      );
    }
  }
}
