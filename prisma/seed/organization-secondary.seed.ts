import { OrganizationHierarchyService } from "@/modules/organization/services/organization-hierarchy.service";
import { prisma } from "./prisma";

const hierarchyService = new OrganizationHierarchyService();

export async function seedSecondaryOrganization(tenantId: string) {
  const parent = await prisma.organization.findFirst({
    where: {
      tenantId,
      code: "MOA-HQ",
      isDeleted: false,
      isActive: true,
    },
  });

  if (!parent) {
    throw new Error("Active parent organization MOA-HQ not found.");
  }

  const code = "MOA-IT";

  const existing = await prisma.organization.findUnique({
    where: {
      tenantId_code: {
        tenantId,
        code,
      },
    },
  });

  const organizationId = existing?.id ?? crypto.randomUUID();

  const hierarchy = await hierarchyService.buildHierarchy(
    tenantId,
    organizationId,
    parent.id,
  );

  const data = {
    tenantId,
    name: "IT Department",
    code,
    displayName: "Information Technology Department",
    description: "Information Technology Department",
    organizationType: "DEPARTMENT" as const,
    ...hierarchy,
    isActive: true,
    isSystem: false,
    isDeleted: false,
    deletedAt: null,
    deletedBy: null,
  };

  const organization = existing
    ? await prisma.organization.update({
        where: {
          id_tenantId: {
            id: existing.id,
            tenantId,
          },
        },
        data,
      })
    : await prisma.organization.create({
        data: {
          id: organizationId,
          ...data,
        },
      });

  console.log("✅ Secondary organization ready:");
  console.log({
    id: organization.id,
    code: organization.code,
    name: organization.name,
    parentId: organization.parentId,
    hierarchyPath: organization.hierarchyPath,
    hierarchyLevel: organization.hierarchyLevel,
  });

  return organization;
}
