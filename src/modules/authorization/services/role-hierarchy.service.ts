
import { AuthorizationRepository } from "../repositories/authorization.repository";
import { PermissionGrant } from "../types/permission-grant";

/**
 * Why this is better
  Concern ------>	Result
  Circular inheritance ------>	Prevented
  Inactive roles------>	Excluded
  Deleted roles ------>	Excluded
  Inactive RolePermission ------>	Excluded
  ALLOW grants ------>	Preserved
  DENY  grants ------>	Preserved
  Parent inheritance------>	Preserved
  Duplicate permission keys ------>	Removed by getPermissions()
  
 */
export class RoleHierarchyService {
  private repo = new AuthorizationRepository();

  async getPermissions(roleId: string): Promise<string[]> {
    const grants = await this.getPermissionGrants(roleId);

    return [
      ...new Set(grants.map((grant) => grant.permissionKey)),
    ];
  }

  async getPermissionGrants(
    roleId: string,
  ): Promise<PermissionGrant[]> {
    const grants: PermissionGrant[] = [];
    const visited = new Set<string>();

    await this.walkRoleGrants(roleId, grants, visited);

    return grants;
  }

  private async walkRoleGrants(
    roleId: string,
    grants: PermissionGrant[],
    visited: Set<string>,
  ): Promise<void> {
    // Prevent circular role inheritance.
    if (visited.has(roleId)) {
      return;
    }

    visited.add(roleId);

    // Repository excludes inactive and deleted roles,
    // and inactive RolePermission records.
    const role = await this.repo.findRoleWithPermissions(roleId);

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

    // Continue through the parent role.
    if (role.inheritsFromId) {
      await this.walkRoleGrants(
        role.inheritsFromId,
        grants,
        visited,
      );
    }
  }
}
