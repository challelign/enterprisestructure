import { prisma } from "./prisma";

export async function cleanupDatabase() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Database cleanup is disabled in production.");
  }

  if (process.env.ALLOW_DATABASE_CLEANUP !== "true") {
    throw new Error(
      "Database cleanup blocked. Set ALLOW_DATABASE_CLEANUP=true to confirm a full development database reset.",
    );
  }

  console.log("🧹 Cleaning development database...");

  // Authentication
  await prisma.userSession.deleteMany();

  // Audit
  await prisma.authorizationAudit.deleteMany();

  // Authorization assignments
  await prisma.userOrganizationRole.deleteMany();
  await prisma.rolePermission.deleteMany();

  // Employee domain
  await prisma.employeeOrganizationAssignment.deleteMany();
  await prisma.employee.deleteMany();
  await prisma.position.deleteMany();

  // Core users
  await prisma.user.deleteMany();

  // Tenant-specific roles
  await prisma.role.deleteMany();

  // Organizations
  await prisma.organization.deleteMany();

  // Tenants
  await prisma.tenant.deleteMany();

  // Global Permission catalog is intentionally preserved.

  console.log("✅ Development database cleaned.");
}
