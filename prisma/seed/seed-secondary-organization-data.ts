import { seedSecondaryOrganization } from "./organization-secondary.seed";
import { prisma } from "./prisma";

async function main() {
  console.log("🌱 Creating secondary organization...");

  const tenant = await prisma.tenant.findUnique({
    where: { code: "MOA" },
  });

  if (!tenant) {
    throw new Error("MOA tenant not found.");
  }

  await seedSecondaryOrganization(tenant.id);

  console.log("🎉 Secondary organization seed completed.");
}

main()
  .catch((error) => {
    console.error("❌ Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
