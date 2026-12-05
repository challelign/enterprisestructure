import { prisma } from "./prisma";

import { seedPermissions } from "./permission.seed";
import { seedRolePermissions } from "./role-permission.seed";

async function main() {
  console.log("🌱 Updating permissions...");

  const tenant = await prisma.tenant.findUnique({
    where: {
      code: "MOA",
    },
  });

  if (!tenant) {
    throw new Error("MOA tenant not found.");
  }

  // 1. Create missing permission records
  const permissions = await seedPermissions(tenant.id);

  console.log(`✅ Permissions synchronized: ${permissions.length}`);

  // 2. Assign permissions according to the role matrix
  await seedRolePermissions(tenant.id);

  console.log("✅ Role permissions synchronized");

  console.log("🎉 Permission update completed");
}

main()
  .catch((error) => {
    console.error("❌ Permission update failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
