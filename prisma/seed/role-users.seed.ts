import bcrypt from "bcryptjs";
import { prisma } from "./prisma";

/**
 * 
 * @param tenantId 
 * @param organizationId 
 * @returns 
 * These sample usernames and emails are MOA-specific. Because they are globally unique,
 *  we cannot reuse them for ARARI or another tenant.

When we implement multi-tenant seed orchestration, each tenant must have its own distinct user identities.
 */
export async function seedRoleUsers(tenantId: string, organizationId: string) {
  const passwordHash = await bcrypt.hash(
    process.env.SEED_DEFAULT_PASSWORD as string,
    12,
  );

  const createdUsers = [];

  const users = [
    {
      username: "superadmin",
      email: "superadmin@moa.gov.et",
      roleKey: "super_admin",
    },
    {
      username: "admin",
      email: "admin@moa.gov.et",
      roleKey: "admin",
    },
    {
      username: "manager",
      email: "manager@moa.gov.et",
      roleKey: "manager",
    },
    {
      username: "submanager",
      email: "submanager@moa.gov.et",
      roleKey: "sub_manager",
    },
    {
      username: "supervisor",
      email: "supervisor@moa.gov.et",
      roleKey: "supervisor",
    },
    {
      username: "inspector",
      email: "inspector@moa.gov.et",
      roleKey: "inspector",
    },
    {
      username: "auditor",
      email: "auditor@moa.gov.et",
      roleKey: "auditor",
    },
    {
      username: "user",
      email: "user@moa.gov.et",
      roleKey: "user",
    },
    {
      username: "publicuser",
      email: "publicuser@moa.gov.et",
      roleKey: "public_user",
    },
  ];

  for (const item of users) {
    const role = await prisma.role.findUnique({
      where: {
        tenantId_roleKey: {
          tenantId,
          roleKey: item.roleKey,
        },
      },
    });

    if (!role) {
      throw new Error(`Role ${item.roleKey} not found for tenant ${tenantId}`);
    }

    const existingUser = await prisma.user.findUnique({
      where: {
        username: item.username,
      },
    });

    if (existingUser && existingUser.tenantId !== tenantId) {
      throw new Error(
        `Username ${item.username} already belongs to another tenant.`,
      );
    }

    const existingEmail = await prisma.user.findUnique({
      where: {
        email: item.email,
      },
    });

    if (existingEmail && existingEmail.tenantId !== tenantId) {
      throw new Error(`Email ${item.email} already belongs to another tenant.`);
    }
    const user = await prisma.user.upsert({
      where: {
        username: item.username,
      },
      update: {
        email: item.email,
      },
      create: {
        tenantId,
        username: item.username,
        email: item.email,
        passwordHash,
        accountStatus: "ACTIVE",
        isActive: true,
      },
    });

    await prisma.userOrganizationRole.upsert({
      where: {
        userId_organizationId_roleId: {
          userId: user.id,
          organizationId,
          roleId: role.id,
        },
      },
      update: {
        isActive: true,
        isPrimary: true,
      },
      create: {
        tenantId,
        userId: user.id,
        organizationId,
        roleId: role.id,
        isPrimary: true,
        isActive: true,
      },
    });

    createdUsers.push(user);
  }

  return createdUsers;
}
