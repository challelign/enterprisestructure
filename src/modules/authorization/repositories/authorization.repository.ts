
import { prisma } from "@/core/database/prisma";

export class AuthorizationRepository {
  async findRoleWithHierarchy(roleId: string, tenantId: string) {
    return prisma.role.findFirst({
      where: {
        id: roleId,
        tenantId,
        isActive: true,
        isDeleted: false,
      },
      include: {
        permissions: {
          where: {
            tenantId,
            isActive: true,
            permission: {
              is: {
                tenantId,
              },
            },
          },
          include: {
            permission: true,
          },
        },
        inheritsFrom: true,
      },
    });
  }

  async findRoleWithPermissions(roleId: string, tenantId: string) {
    return prisma.role.findFirst({
      where: {
        id: roleId,
        tenantId,
        isActive: true,
        isDeleted: false,
      },
      include: {
        permissions: {
          where: {
            tenantId,
            isActive: true,
            permission: {
              is: {
                tenantId,
              },
            },
          },
          include: {
            permission: true,
          },
        },
      },
    });
  }
}
