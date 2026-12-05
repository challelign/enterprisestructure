import { prisma } from "@/core/database/prisma";
import type { Prisma } from "@/generated/prisma/client";
export class OrganizationRepository {
  /**
   * Find one organization belonging to a specific tenant.
   */
  async findById(tenantId: string, organizationId: string) {
    return prisma.organization.findFirst({
      where: {
        id: organizationId,
        tenantId,
        isDeleted: false,
      },
    });
  }

  /**
   * Find all active descendants of an organization.
   *
   * hierarchyPath includes the organization's own ID.
   * Example:
   * Parent: /ministry-id/region-id/zone-id/
   * Child:  /ministry-id/region-id/zone-id/woreda-id/
   */
  async findDescendants(tenantId: string, organizationId: string) {
    const organization = await this.findById(tenantId, organizationId);

    if (!organization) {
      return [];
    }

    return prisma.organization.findMany({
      where: {
        tenantId,
        isDeleted: false,
        isActive: true,
        //this method returns descendants only.
        id: {
          not: organizationId,
        },
        //This is the key part:
        hierarchyPath: {
          startsWith: organization.hierarchyPath,
        },
      },
      orderBy: {
        hierarchyLevel: "asc",
      },
    });
  }
}
