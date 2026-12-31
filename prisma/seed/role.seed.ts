import { prisma } from "./prisma";

export async function seedRoles(tenantId: string) {
  const roles = [
    { name: "Super Admin", roleKey: "super_admin", hierarchyLevel: 10 },
    { name: "Admin", roleKey: "admin", hierarchyLevel: 20 },
    { name: "Manager", roleKey: "manager", hierarchyLevel: 30 },
    { name: "Sub Manager", roleKey: "sub_manager", hierarchyLevel: 40 },
    { name: "Supervisor", roleKey: "supervisor", hierarchyLevel: 50 },
    { name: "Inspector", roleKey: "inspector", hierarchyLevel: 60 },
    { name: "Auditor", roleKey: "auditor", hierarchyLevel: 70 },
    { name: "User", roleKey: "user", hierarchyLevel: 80 },
    { name: "Public User", roleKey: "public_user", hierarchyLevel: 90 },
  ];

  const createdRoles = [];

  for (const role of roles) {
    const result = await prisma.role.upsert({
      where: {
        tenantId_roleKey: {
          tenantId,
          roleKey: role.roleKey,
        },
      },
      update: {
        name: role.name,
        hierarchyLevel: role.hierarchyLevel,
      },
      create: {
        tenantId,
        ...role,
      },
    });

    createdRoles.push(result);
  }

  // Build tenant-specific role hierarchy.
  const roleByKey = new Map(createdRoles.map((role) => [role.roleKey, role]));

  const hierarchy: [string, string][] = [
    ["user", "public_user"],
    ["auditor", "user"],
    ["inspector", "auditor"],
    ["supervisor", "inspector"],
    ["sub_manager", "supervisor"],
    ["manager", "sub_manager"],
    ["admin", "manager"],
    ["super_admin", "admin"],
  ];

  for (const [childKey, parentKey] of hierarchy) {
    const child = roleByKey.get(childKey);
    const parent = roleByKey.get(parentKey);

    if (!child || !parent) {
      throw new Error(
        `Role hierarchy is incomplete: ${childKey} -> ${parentKey}`,
      );
    }

    await prisma.role.update({
      where: {
        id_tenantId: {
          id: child.id,
          tenantId,
        },
      },
      data: {
        inheritsFromId: parent.id,
      },
    });
  }

  return createdRoles;
}
