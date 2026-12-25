import { prisma } from "./prisma";

import { seedPositions } from "./position.seed";
import { seedEmployees } from "./employee.seed";

async function main() {
  console.log("🌱 Seeding employee domain...");

  const tenant = await prisma.tenant.findUnique({
    where: { code: "MOA" },
  });

  if (!tenant) {
    throw new Error("MOA tenant not found.");
  }

  const organization = await prisma.organization.findFirst({
    where: {
      tenantId: tenant.id,
      code: "MOA-HQ",
      isActive: true,
      isDeleted: false,
    },
  });

  if (!organization) {
    throw new Error("MOA Head Office organization not found.");
  }

  const positions = await seedPositions(tenant.id);

  console.log(`✅ Positions: ${positions.length}`);

  const employees = await seedEmployees(tenant.id, organization.id);

  console.log(`✅ Employees: ${employees.length}`);

  console.log("🎉 Employee domain seeding completed.");
}

main()
  .catch((error) => {
    console.error("❌ Employee domain seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
