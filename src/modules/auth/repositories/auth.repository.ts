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
    return prisma.user.findUnique({
      where: { email },
      include: {
        tenant: true,
        profile: true,
        organizationRoles: {
          where: {
            isActive: true,
          },
          include: {
            role: true,
            organization: true,
          },
        },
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

    return prisma.user.findFirst({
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

      include: {
        tenant: true,
        profile: true,

        organizationRoles: {
          where: {
            isActive: true,

            // Ignore expired role assignments.
            OR: [
              { expiresAt: null },
              { expiresAt: { gt: now } },
            ],

            // Only assignments to active organizations.
            organization: {
              is: {
                isActive: true,
                isDeleted: false,
              },
            },

            // Only active, non-deleted roles.
            role: {
              is: {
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
