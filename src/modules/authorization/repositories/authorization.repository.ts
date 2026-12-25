import { prisma } from "@/core/database/prisma";

/**
 * Why this matters
Database condition -------->	Result
Role inact -------->ive	Role grants are excluded
Role del -------->eted	Role grants are excluded
RolePermission ina -------->ctive	That permission grant is excluded
RolePermission  -------->active	Permission grant can be evaluated
Permission effect is DENY  -------->	Existing DENY-first policy logic still applies
 */
export class AuthorizationRepository {
  async findRoleWithHierarchy(roleId: string) {
    return prisma.role.findFirst({
      where: {
        id: roleId,
        isActive: true,
        isDeleted: false,
      },

      include: {
        permissions: {
          where: {
            isActive: true,
          },

          include: {
            permission: true,
          },
        },

        inheritsFrom: {
          where: {
            isActive: true,
            isDeleted: false,
          },
        },
      },
    });
  }

  async findRoleWithPermissions(roleId: string) {
    return prisma.role.findFirst({
      where: {
        id: roleId,
        isActive: true,
        isDeleted: false,
      },

      include: {
        permissions: {
          where: {
            isActive: true,
          },

          include: {
            permission: true,
          },
        },
      },
    });
  }
}
