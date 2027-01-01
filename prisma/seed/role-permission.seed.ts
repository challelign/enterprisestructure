import { prisma } from "./prisma";
import { ROLE_PERMISSION_MATRIX } from "./permission-groups";

export async function seedRolePermissions(tenantId: string) {
  // Only retrieve roles belonging to this tenant.
  const roles = await prisma.role.findMany({
    where: {
      tenantId,
    },
  });

  // Permission catalog is global and shared.
  const permissions = await prisma.permission.findMany();

  const getRole = (roleKey: string) =>
    roles.find((role) => role.roleKey === roleKey);

  const getPermission = (permissionKey: string) =>
    permissions.find(
      (permission) => permission.permissionKey === permissionKey,
    );

  for (const [roleKey, permissionKeys] of Object.entries(
    ROLE_PERMISSION_MATRIX,
  )) {
    const role = getRole(roleKey);

    if (!role) {
      throw new Error(`Role "${roleKey}" not found for tenant "${tenantId}".`);
    }

    for (const permissionKey of permissionKeys) {
      const permission = getPermission(permissionKey);

      if (!permission) {
        throw new Error(`Global permission "${permissionKey}" not found.`);
      }

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId: permission.id,
          },
        },
        update: {
          effect: "ALLOW",
        },
        create: {
          tenantId,
          roleId: role.id,
          permissionId: permission.id,
          effect: "ALLOW",
        },
      });
    }
  }
}
