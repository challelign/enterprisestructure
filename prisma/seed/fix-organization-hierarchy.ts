import { prisma } from "@/core/database/prisma";
import { OrganizationHierarchyService } from "@/modules/organization/services/organization-hierarchy.service";

async function main() {
  const tenant = await prisma.tenant.findUnique({
    where: { code: "MOA" },
  });

  if (!tenant) {
    throw new Error("MOA tenant not found.");
  }

  const headquarters = await prisma.organization.findFirst({
    where: {
      tenantId: tenant.id,
      code: "MOA-HQ",
      isDeleted: false,
    },
  });

  if (!headquarters) {
    throw new Error("MOA-HQ not found.");
  }

  const department = await prisma.organization.findFirst({
    where: {
      tenantId: tenant.id,
      code: "MOA-IT",
      isDeleted: false,
    },
  });

  if (!department) {
    throw new Error("MOA-IT not found.");
  }

  // 1. Repair root organization first
  await prisma.organization.update({
    where: { id: headquarters.id },
    data: {
      parentId: null,
      hierarchyPath: `/${headquarters.id}/`,
      hierarchyLevel: 0,
    },
  });

  // 2. Rebuild child hierarchy using the corrected parent path
  const hierarchyService = new OrganizationHierarchyService();

  const hierarchy = await hierarchyService.buildHierarchy(
    tenant.id,
    department.id,
    headquarters.id,
  );

  await prisma.organization.update({
    where: { id: department.id },
    data: hierarchy,
  });

  console.log("✅ Organization hierarchy repaired.");
  console.log({
    headquarters: {
      id: headquarters.id,
      hierarchyPath: `/${headquarters.id}/`,
      hierarchyLevel: 0,
    },
    department: {
      id: department.id,
      hierarchyPath: hierarchy.hierarchyPath,
      hierarchyLevel: hierarchy.hierarchyLevel,
    },
  });
}

main()
  .catch((error) => {
    console.error("❌ Hierarchy repair failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
