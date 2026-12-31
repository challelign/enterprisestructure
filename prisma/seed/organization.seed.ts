import { prisma } from "./prisma";

export async function seedOrganization(tenantId: string) {
  return prisma.organization.upsert({
    where: {
      tenantId_code: {
        tenantId,
        code: "MOA-HQ",
      },
    },
    update: {
      name: "Head Office",
      hierarchyPath: "/MOA-HQ",
      hierarchyLevel: 0,
      organizationType: "HEADQUARTERS",
      isActive: true,
    },
    create: {
      tenantId,
      name: "Head Office",
      code: "MOA-HQ",
      hierarchyPath: "/MOA-HQ",
      hierarchyLevel: 0,
      organizationType: "HEADQUARTERS",
      isActive: true,
    },
  });
}
