import { prisma } from "./prisma";

// This seed does not assign any user role or modify existing organizations.
async function main() {
  const tenant = await prisma.tenant.findUnique({
    where: { code: "MOA" },
  });

  if (!tenant) {
    throw new Error("MOA tenant not found.");
  }

  const code = "MOA-EXTERNAL";

  const existing = await prisma.organization.findFirst({
    where: {
      code,
      tenantId: tenant.id,
    },
  });

  if (existing) {
    console.log("Organization already exists:");
    console.log(existing);
    return;
  }

  const id = crypto.randomUUID();

  const organization = await prisma.organization.create({
    data: {
      id,
      tenantId: tenant.id,
      name: "External Test Organization",
      code,
      displayName: "External Test Organization",
      description: "Organization used for organization scope testing",
      parentId: null,
      hierarchyPath: `/${id}/`,
      hierarchyLevel: 0,
      organizationType: "EXTERNAL_PARTNER",
      isActive: true,
      isSystem: false,
      isDeleted: false,
    },
  });

  console.log("External organization created:");
  console.log(organization);
}

main()
  .catch((error) => {
    console.error("Failed to create external organization:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
