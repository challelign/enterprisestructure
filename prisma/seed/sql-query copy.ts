import "dotenv/config";
import { prisma } from "./prisma";

type OrganizationRow = {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  isDeleted: boolean;
};

type OrganizationHierarchyRow = {
  id: string;
  code: string;
  name: string;
  organizationType: string;
  parentCode: string | null;
  hierarchyPath: string;
  hierarchyLevel: number;
  isActive: boolean;
};

type UserOrganizationRoleRow = {
  userId: string;
  email: string;
  roleName: string;
  assignedOrganization: string;
  isPrimary: boolean;
  isActive: boolean;
};

type PositionRow = {
  id: string;
  code: string;
  title: string;
  isActive: boolean;
};

type AssignmentRow = {
  employeeId: string;
  employeeNumber: string;
  assignmentId: string | null;
  organizationCode: string | null;
  positionCode: string | null;
  isPrimary: boolean | null;
  isActive: boolean | null;
};

type AssignmentCheckRow = {
  employeeNumber: string;
  activeAssignmentCount: number;
  activePrimaryAssignmentCount: number;
};

type AssignmentVerificationRow = {
  employeeNumber: string;
  organization: string;
  position: string;
  isPrimary: boolean;
  isActive: boolean;
  startDate: Date;
  endDate: Date | null;
};

type AssignmentStatusRow = AssignmentVerificationRow & {
  isDeleted: boolean;
};

type FinalAssignmentRow = {
  employeeNumber: string;
  organization: string;
  isPrimary: boolean;
  isActive: boolean;
  isDeleted: boolean;
  startDate: Date;
  endDate: Date | null;
};

type AssignmentCountsRow = {
  activeAssignments: number;
  activePrimaryAssignments: number;
};

type TenantOrganizationRow = {
  id: string;
  code: string;
  name: string;
  parentId: string | null;
  hierarchyPath: string;
  hierarchyLevel: number;
  isActive: boolean;
  isDeleted: boolean;
};

type AdminOrganizationRoleRow = {
  email: string;
  organization: string;
  role: string;
  isActive: boolean;
  isPrimary: boolean;
};

type RequestedOrganizationHierarchyRow = {
  code: string;
  parentId: string | null;
  hierarchyPath: string;
  hierarchyLevel: number;
};

type ActiveAdminRoleRow = {
  organization: string;
  role: string;
  isActive: boolean;
};

type ExternalScopeEmployeeRow = {
  id: string;
  employeeNumber: string;
  organization: string;
  isActive: boolean;
};

type EmployeeIdLookupRow = {
  id: string;
  employeeNumber: string;
  organization: string;
};

type EmployeeDeletedStatusRow = {
  id: string;
  employeeNumber: string;
  firstName: string;
  isDeleted: boolean;
};

const employeeNumber = "SEED-EMP-0001";
const outsideScopeEmployeeNumber = "EMP-OUTSIDE-SCOPE-001";
const outsideScopeEmployeeId = "9d70bd09-988d-4713-8874-428c1de4fa7b";
const tenantId = "8b85a020-922c-4ff4-8e15-b0a50bac1886";
const adminEmail = "admin@moa.gov.et";
const externalOrganizationCode = "MOA-EXTERNAL";

async function main() {
  // Find active, non-deleted employees assigned to MOA-EXTERNAL for scope testing.
  const externalScopeEmployees = await prisma.$queryRaw<
    ExternalScopeEmployeeRow[]
  >`
      SELECT
        e.id,
        e."employeeNumber",
        o.code AS organization,
        a."isActive"
      FROM "Employee" e
      JOIN "EmployeeOrganizationAssignment" a
        ON a."employeeId" = e.id
      JOIN "Organization" o
        ON o.id = a."organizationId"
      WHERE o.code = ${externalOrganizationCode}
        AND a."isActive" = true
        AND a."isDeleted" = false
        AND e."isDeleted" = false
    `;

  // console.log(`Active employees assigned to ${externalOrganizationCode}:`);
  // console.table(externalScopeEmployees);

  // Retrieve the test employee ID and assigned organization.
  const employeeIdLookup = await prisma.$queryRaw<EmployeeIdLookupRow[]>`
    SELECT
      e.id,
      e."employeeNumber",
      o.code AS organization
    FROM "Employee" e
    JOIN "EmployeeOrganizationAssignment" a
      ON a."employeeId" = e.id
    JOIN "Organization" o
      ON o.id = a."organizationId"
    WHERE e."employeeNumber" = ${outsideScopeEmployeeNumber}
  `;

  console.log("Test employee ID lookup:");
  console.table(employeeIdLookup);

  // Verify the external-scope employee still exists and is not soft-deleted.
  const employeeDeletedStatus = await prisma.$queryRaw<
    EmployeeDeletedStatusRow[]
  >`
      SELECT
        id,
        "employeeNumber",
        "firstName",
        "isDeleted"
      FROM "Employee"
      WHERE id = ${outsideScopeEmployeeId}
    `;

  console.log("External employee deletion status:");
  console.table(employeeDeletedStatus);

  // Check hierarchy fields for the MOA root, IT department, and external organization.
  const requestedOrganizationHierarchy = await prisma.$queryRaw<
    RequestedOrganizationHierarchyRow[]
  >`
      SELECT
        code,
        "parentId",
        "hierarchyPath",
        "hierarchyLevel"
      FROM "Organization"
      WHERE code IN ('MOA-HQ', 'MOA-IT', 'MOA-EXTERNAL')
      ORDER BY code
    `;

  // console.log("MOA organization hierarchy check:");
  // console.table(requestedOrganizationHierarchy);

  // Check active organization roles assigned to the MOA admin.
  const activeAdminRoles = await prisma.$queryRaw<ActiveAdminRoleRow[]>`
    SELECT
      o.code AS organization,
      r.name AS role,
      uor."isActive"
    FROM "UserOrganizationRole" uor
    JOIN "User" u ON u.id = uor."userId"
    JOIN "Organization" o ON o.id = uor."organizationId"
    JOIN "Role" r ON r.id = uor."roleId"
    WHERE u.email = ${adminEmail}
      AND uor."isActive" = true
  `;

  // console.log(`Active organization roles for ${adminEmail}:`);
  // console.table(activeAdminRoles);

  // Verify organization hierarchy and status for the selected tenant.
  const tenantOrganizations = await prisma.$queryRaw<TenantOrganizationRow[]>`
    SELECT
      id,
      code,
      name,
      "parentId",
      "hierarchyPath",
      "hierarchyLevel",
      "isActive",
      "isDeleted"
    FROM "Organization"
    WHERE "tenantId" = ${tenantId}
    ORDER BY "hierarchyLevel", code
  `;

  // console.log("Tenant organization hierarchy:");
  // console.table(tenantOrganizations);

  // Verify active and primary organization roles for the MOA admin.
  const adminOrganizationRoles = await prisma.$queryRaw<
    AdminOrganizationRoleRow[]
  >`
      SELECT
        u.email,
        o.code AS organization,
        r.name AS role,
        uor."isActive",
        uor."isPrimary"
      FROM "UserOrganizationRole" uor
      JOIN "User" u ON u.id = uor."userId"
      JOIN "Organization" o ON o.id = uor."organizationId"
      JOIN "Role" r ON r.id = uor."roleId"
      WHERE u.email = ${adminEmail}
      ORDER BY o.code
    `;

  // console.log(`Organization roles for ${adminEmail}:`);
  // console.table(adminOrganizationRoles);

  // List non-deleted organizations belonging to the MOA tenant.
  const organizations = await prisma.$queryRaw<OrganizationRow[]>`
    SELECT
      id,
      code,
      name,
      "isActive",
      "isDeleted"
    FROM "Organization"
    WHERE "tenantId" = (
      SELECT id FROM "Tenant" WHERE code = 'MOA'
    )
    AND "isDeleted" = false
    ORDER BY code
  `;

  //   console.log("Non-deleted MOA organizations:");
  //   console.table(organizations);

  // Show the parent and hierarchy fields for the selected MOA organizations.
  const organizationHierarchy = await prisma.$queryRaw<
    OrganizationHierarchyRow[]
  >`
    SELECT
      child.id,
      child.code,
      child.name,
      child."organizationType",
      parent.code AS "parentCode",
      child."hierarchyPath",
      child."hierarchyLevel",
      child."isActive"
    FROM "Organization" child
    LEFT JOIN "Organization" parent
      ON parent.id = child."parentId"
    WHERE child.code IN ('MOA-HQ', 'MOA-IT')
    ORDER BY child."hierarchyLevel"
  `;

  //   console.log("MOA organization hierarchy:");
  //   console.table(organizationHierarchy);

  // Find the active, non-deleted IT-OFFICER position in the MOA tenant.
  const positions = await prisma.$queryRaw<PositionRow[]>`
    SELECT
      id,
      code,
      title,
      "isActive"
    FROM "Position"
    WHERE "tenantId" = (
      SELECT id FROM "Tenant" WHERE code = 'MOA'
    )
    AND code = 'IT-OFFICER'
    AND "isActive" = true
    AND "isDeleted" = false
  `;

  //   console.log("Active MOA IT-OFFICER position:");
  //   console.table(positions);

  // List active user-role assignments associated with MOA organizations.
  const userOrganizationRoles = await prisma.$queryRaw<
    UserOrganizationRoleRow[]
  >`
      SELECT
        u.id AS "userId",
        u.email,
        r.name AS "roleName",
        o.code AS "assignedOrganization",
        uor."isPrimary",
        uor."isActive"
      FROM "UserOrganizationRole" uor
      JOIN "User" u ON u.id = uor."userId"
      JOIN "Role" r ON r.id = uor."roleId"
      JOIN "Organization" o ON o.id = uor."organizationId"
      WHERE o."tenantId" = (
        SELECT id FROM "Tenant" WHERE code = 'MOA'
      )
      AND uor."isActive" = true
      ORDER BY u.email, o.code
    `;

  //   console.log("Active MOA user organization roles:");
  //   console.table(userOrganizationRoles);

  // Show the employee's assignment IDs, organization codes, and position codes.
  const assignments = await prisma.$queryRaw<AssignmentRow[]>`
    SELECT
      e.id AS "employeeId",
      e."employeeNumber",
      a.id AS "assignmentId",
      o.code AS "organizationCode",
      p.code AS "positionCode",
      a."isPrimary",
      a."isActive"
    FROM "Employee" e
    LEFT JOIN "EmployeeOrganizationAssignment" a
      ON a."employeeId" = e.id
      AND a."isDeleted" = false
    LEFT JOIN "Organization" o ON o.id = a."organizationId"
    LEFT JOIN "Position" p ON p.id = a."positionId"
    WHERE e."employeeNumber" = ${employeeNumber}
  `;

  //   console.log(`Assignments for ${employeeNumber}:`);
  //   console.table(assignments);

  // Check that the selected MOA employee has exactly one active primary assignment.
  const assignmentCheck = await prisma.$queryRaw<AssignmentCheckRow[]>`
    SELECT
      e."employeeNumber",
      COUNT(a.id) FILTER (WHERE a."isActive")::int AS "activeAssignmentCount",
      COUNT(a.id) FILTER (
        WHERE a."isActive" = true AND a."isPrimary" = true
      )::int AS "activePrimaryAssignmentCount"
    FROM "Employee" e
    JOIN "Tenant" t ON t.id = e."tenantId"
    LEFT JOIN "EmployeeOrganizationAssignment" a
      ON a."employeeId" = e.id
      AND a."tenantId" = e."tenantId"
      AND a."isDeleted" = false
    WHERE t.code = 'MOA'
      AND e."employeeNumber" = ${employeeNumber}
      AND e."isDeleted" = false
    GROUP BY e.id, e."employeeNumber"
  `;

  // Verify all assignment states and dates for the employee.
  const finalAssignmentVerification = await prisma.$queryRaw<
    FinalAssignmentRow[]
  >`
      SELECT
        e."employeeNumber",
        o.code AS "organization",
        a."isPrimary",
        a."isActive",
        a."isDeleted",
        a."startDate",
        a."endDate"
      FROM "EmployeeOrganizationAssignment" a
      JOIN "Employee" e ON e.id = a."employeeId"
      JOIN "Organization" o ON o.id = a."organizationId"
      WHERE e."employeeNumber" = ${employeeNumber}
      ORDER BY a."startDate"
    `;

  //   console.log(`Final database verification for ${employeeNumber}:`);
  //   console.table(finalAssignmentVerification);

  // Verify assignment details in chronological order, including soft-deleted filtering.
  const databaseVerification = await prisma.$queryRaw<
    AssignmentVerificationRow[]
  >`
      SELECT
        e."employeeNumber",
        o.code AS "organization",
        p.code AS "position",
        a."isPrimary",
        a."isActive",
        a."startDate",
        a."endDate"
      FROM "EmployeeOrganizationAssignment" a
      JOIN "Employee" e ON e.id = a."employeeId"
      JOIN "Organization" o ON o.id = a."organizationId"
      JOIN "Position" p ON p.id = a."positionId"
      WHERE e."employeeNumber" = ${employeeNumber}
        AND a."isDeleted" = false
      ORDER BY a."startDate", a."createdAt"
    `;

  //   console.log(`Database verification for ${employeeNumber}:`);
  //   console.table(databaseVerification);

  //   console.log(
  //     "Test: employee should have exactly one active primary assignment.",
  //   );
  //   console.table(assignmentCheck);

  if (
    assignmentCheck.length !== 1 ||
    assignmentCheck[0].activePrimaryAssignmentCount !== 1
  ) {
    throw new Error(
      `${employeeNumber} should have exactly one active primary assignment in MOA.`,
    );
  }

  // List all non-deleted assignments with dates to verify both assignment records.
  const assignmentVerification = await prisma.$queryRaw<
    AssignmentVerificationRow[]
  >`
      SELECT
        e."employeeNumber",
        o.code AS "organization",
        p.code AS "position",
        a."isPrimary",
        a."isActive",
        a."startDate",
        a."endDate"
      FROM "EmployeeOrganizationAssignment" a
      JOIN "Employee" e ON e.id = a."employeeId"
      JOIN "Organization" o ON o.id = a."organizationId"
      JOIN "Position" p ON p.id = a."positionId"
      WHERE e."employeeNumber" = ${employeeNumber}
        AND a."isDeleted" = false
      ORDER BY a."isPrimary" DESC
    `;

  //   console.log(`Assignment details for ${employeeNumber}:`);
  //   console.table(assignmentVerification);

  // Count non-deleted active assignments and active primary assignments.
  const assignmentCounts = await prisma.$queryRaw<AssignmentCountsRow[]>`
    SELECT
      COUNT(*) FILTER (
        WHERE a."isActive" = true AND a."isDeleted" = false
      )::int AS "activeAssignments",
      COUNT(*) FILTER (
        WHERE a."isActive" = true
          AND a."isPrimary" = true
          AND a."isDeleted" = false
      )::int AS "activePrimaryAssignments"
    FROM "EmployeeOrganizationAssignment" a
    WHERE a."employeeId" = (
      SELECT e.id
      FROM "Employee" e
      JOIN "Tenant" t ON t.id = e."tenantId"
      WHERE e."employeeNumber" = ${employeeNumber}
        AND t.code = 'MOA'
        AND e."isDeleted" = false
    )
  `;

  //   console.log("Active assignment counts:");
  //   console.table(assignmentCounts);

  // Inspect assignment status and dates before ending an assignment.
  const assignmentStatuses = await prisma.$queryRaw<AssignmentStatusRow[]>`
    SELECT
      e."employeeNumber",
      o.code AS "organization",
      p.code AS "position",
      a."isPrimary",
      a."isActive",
      a."isDeleted",
      a."startDate",
      a."endDate"
    FROM "EmployeeOrganizationAssignment" a
    JOIN "Employee" e ON e.id = a."employeeId"
    JOIN "Organization" o ON o.id = a."organizationId"
    JOIN "Position" p ON p.id = a."positionId"
    WHERE e."employeeNumber" = ${employeeNumber}
    ORDER BY a."startDate"
  `;

  //   console.log(`Assignment statuses for ${employeeNumber}:`);
  //   console.table(assignmentStatuses);
}

main()
  .catch((error) => {
    console.error("SQL query test failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
