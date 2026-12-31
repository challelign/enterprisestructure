/**
 * Seed Tenant
 ↓
Seed Organization
 ↓
Seed Roles
 ↓
Seed Admin User
 */

// Agreed seed architecture
/*
Global seed
 ↓
Tenant records + global Permission catalog
 ↓
For each tenant
1. Organization
2. Positions
3. Employees
4. Roles and role hierarchy
5. Role-permission assignments
 ↓
MOA-specific test users

Seed separately, using globally unique usernames and emails.

*/
import { prisma } from "./prisma";

import { seedTenant } from "./tenant.seed";
import { seedOrganization } from "./organization.seed";
import { seedRoles } from "./role.seed";
import { seedRoleUsers } from "./role-users.seed";
import { cleanupDatabase } from "./cleanup";
import { seedPermissions } from "./permission.seed";
import { seedRolePermissions } from "./role-permission.seed";
import { seedPositions } from "./position.seed";
import { seedEmployees } from "./employee.seed";

async function main() {
  console.log("🌱 Starting database seed...");

  // 1. Development-only full database cleanup.
  await cleanupDatabase();

  // 2. Create or retrieve all tenants.
  const tenants = await seedTenant();

  if (tenants.length === 0) {
    throw new Error("No tenants were created.");
  }

  console.log(`✅ Tenants synchronized: ${tenants.length}`);

  // 3. Seed the global permission catalog only once.
  const permissions = await seedPermissions();

  console.log(`✅ Global permissions synchronized: ${permissions.length}`);

  // 4. Seed each tenant independently.
  for (const tenant of tenants) {
    console.log(`\n🏢 Seeding tenant: ${tenant.name} (${tenant.code})`);

    // Organization
    const organization = await seedOrganization(tenant.id);

    console.log(`✅ Organization: ${organization.name}`);

    // Positions
    const positions = await seedPositions(tenant.id);

    console.log(`✅ Positions: ${positions.length}`);

    // Employees
    const employees = await seedEmployees(tenant.id, organization.id);

    console.log(`✅ Employees: ${employees.length}`);

    // Roles
    const roles = await seedRoles(tenant.id);

    console.log(`✅ Roles: ${roles.length}`);

    // Tenant-specific role-permission assignments.
    await seedRolePermissions(tenant.id);

    console.log("✅ Role permissions assigned");

    // MOA-specific test users only.
    if (tenant.code === "MOA") {
      const roleUsers = await seedRoleUsers(tenant.id, organization.id);

      console.log(`✅ MOA test users: ${roleUsers.length}`);
    }

    console.log(`🎉 Completed tenant: ${tenant.code}`);
  }

  console.log("\n🎉 Database seed completed successfully!");
}

main()
  .catch((error) => {
    console.error("❌ Database seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
