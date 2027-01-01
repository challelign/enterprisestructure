import { prisma } from "./prisma";

// export async function seedTenant() {
//   return prisma.tenant.upsert({
//     where: {
//       code: "MOA",
//     },
//     update: {},
//     create: {
//       name: "Ministry Of Agriculture",
//       code: "MOA",
//       isActive: true,
//     },
//   });
// }

export async function seedTenant() {
  const tenants = [
    {
      name: "Ministry Of Agriculture",
      code: "MOA",
    },
    {
      name: "Amhara Reginal Agricultural Research Institute",
      code: "ARARI",
    },
    {
      name: "Amhara Metal and Engineering Corporation",
      code: "AMEC",
    },
    {
      name: "Ethiopian Scholarship Agency",
      code: "ETSA",
    },
  ];

  const results = [];

  for (const tenant of tenants) {
    const result = await prisma.tenant.upsert({
      where: {
        code: tenant.code,
      },
      update: {
        name: tenant.name,
        isActive: true,
      },
      create: {
        name: tenant.name,
        code: tenant.code,
        isActive: true,
      },
    });

    results.push(result);
  }

  return results;
}

async function main() {
  console.log("🌱 Seeding tenants...");

  const tenants = await seedTenant();

  console.log(`✅ Tenants synchronized: ${tenants.length}`);
}

if (import.meta.main) {
  main()
    .catch((error) => {
      console.error("❌ Tenant seed failed:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
