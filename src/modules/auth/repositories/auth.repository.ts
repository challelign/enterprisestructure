import { prisma } from "@/core/database/prisma";

/**
 * 7.2 What this protects
Condition-------------->	Authorization behavior
User inactive	-------------->No authorization context
User soft-deleted-------------->	No authorization context
Account not ACTIVE-------------->	No authorization context
Tenant inactive	-------------->	No authorization context
Role assignment inactive	-------------->	Assignment excluded
Role assignment expired	-------------->	Assignment excluded
Organization inactive/deleted	-------------->	Assignment excluded
Role inactive/deleted	-------------->	Assignment excluded
 */

export class AuthRepository {
  async findTenantByCode(code: string) {
    return prisma.tenant.findUnique({
      where: { code },
    });
  }

  async findTenantById(id: string) {
    return prisma.tenant.findUnique({
      where: { id },
    });
  }

  async findUserByEmail(email: string) {
    return prisma.user.findFirst({
      where: {
        email,
        isDeleted: false,
        tenant: {
          isActive: true,
        },
      },
      include: {
        tenant: true,
        profile: true,
        organizationRoles: {
          where: {
            isActive: true,
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
            organization: {
              isActive: true,
              isDeleted: false,
            },
            role: {
              isActive: true,
              isDeleted: false,
            },
          },
          include: {
            role: true,
            organization: true,
          },
        },
      },
    });
  }

  // refresh-user validation method
  async findActiveUserForRefresh(userId: string, tenantId: string) {
    return prisma.user.findFirst({
      where: {
        id: userId,
        tenantId,
        isActive: true,
        isDeleted: false,
        isLocked: false,
        accountStatus: "ACTIVE",
        tenant: {
          is: {
            isActive: true,
          },
        },
      },
      select: {
        id: true,
        tenantId: true,
      },
    });
  }

  /**
   * 
   * @param userId
   * 
   * User
   *    └── Roles
             └── Permissions
    User
      └── Organizations
   * @returns 
   */

  async findUserForAuthorization(userId: string) {
    const now = new Date();

    // First, establish the user's tenant boundary.
    const userTenant = await prisma.user.findFirst({
      where: {
        id: userId,
        isActive: true,
        isDeleted: false,
        accountStatus: "ACTIVE",
        tenant: {
          is: {
            isActive: true,
          },
        },
      },
      select: {
        tenantId: true,
      },
    });

    if (!userTenant) {
      return null;
    }

    const tenantId = userTenant.tenantId;

    // Load authorization data strictly within that tenant.
    return prisma.user.findFirst({
      where: {
        id: userId,
        tenantId,
        isActive: true,
        isDeleted: false,
        accountStatus: "ACTIVE",
        tenant: {
          is: {
            isActive: true,
          },
        },
      },

      include: {
        tenant: true,
        profile: true,

        organizationRoles: {
          where: {
            tenantId,
            isActive: true,

            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],

            organization: {
              is: {
                tenantId,
                isActive: true,
                isDeleted: false,
              },
            },

            role: {
              is: {
                tenantId,
                isActive: true,
                isDeleted: false,
              },
            },
          },

          include: {
            organization: true,

            role: {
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
            },
          },
        },
      },
    });
  }
}
