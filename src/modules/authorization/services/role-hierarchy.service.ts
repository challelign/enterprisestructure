import { AuthorizationRepository } from "../repositories/authorization.repository";
import { PermissionGrant } from "../types/permission-grant";

export class RoleHierarchyService {
  private repo = new AuthorizationRepository();

  async getPermissions(
    roleId: string,
    tenantId: string,
    assignmentOrganizationId: string,
  ): Promise<string[]> {
    const grants = await this.getPermissionGrants(
      roleId,
      tenantId,
      assignmentOrganizationId,
    );

    return [...new Set(grants.map((grant) => grant.permissionKey))];
  }

  async getPermissionGrants(
    roleId: string,
    tenantId: string,
    assignmentOrganizationId: string,
  ): Promise<PermissionGrant[]> {
    const grants: PermissionGrant[] = [];
    const visited = new Set<string>();

    await this.walkRoleGrants(
      roleId,
      tenantId,
      assignmentOrganizationId,
      grants,
      visited,
    );

    return grants;
  }

  private async walkRoleGrants(
    roleId: string,
    tenantId: string,
    assignmentOrganizationId: string,
    grants: PermissionGrant[],
    visited: Set<string>,
  ): Promise<void> {
    if (visited.has(roleId)) return;

    visited.add(roleId);

    const role = await this.repo.findRoleWithPermissions(roleId, tenantId);

    if (!role) return;

    for (const rp of role.permissions) {
      grants.push({
        permissionKey: rp.permission.permissionKey,
        effect: rp.effect,
        roleId: role.id,
        roleKey: role.roleKey,

        // Preserve the original assignment organization
        // for every inherited permission.
        assignmentOrganizationId,

        // Use the permission's own scope.
        permissionScopeType: rp.permission.scopeType,

        conditions: rp.conditions,
      });
    }

    if (role.inheritsFromId) {
      await this.walkRoleGrants(
        role.inheritsFromId,
        tenantId,
        assignmentOrganizationId,
        grants,
        visited,
      );
    }
  }
}
