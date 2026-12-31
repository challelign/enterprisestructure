import { prisma } from "./prisma";

export async function seedEmployees(tenantId: string, organizationId: string) {
  // Find positions belonging to this tenant.
  const itPosition = await prisma.position.findFirst({
    where: {
      tenantId,
      code: "IT-OFFICER",
      isActive: true,
      isDeleted: false,
    },
  });

  const hrPosition = await prisma.position.findFirst({
    where: {
      tenantId,
      code: "HR-OFFICER",
      isActive: true,
      isDeleted: false,
    },
  });

  const financePosition = await prisma.position.findFirst({
    where: {
      tenantId,
      code: "FIN-OFFICER",
      isActive: true,
      isDeleted: false,
    },
  });

  if (!itPosition || !hrPosition || !financePosition) {
    throw new Error(
      `Required seed positions were not found for tenant ${tenantId}.`,
    );
  }

  const employees = [
    {
      employeeNumber: "SEED-EMP-0001",
      firstName: "Abebe",
      middleName: "Kebede",
      lastName: "Bekele",
      employmentStatus: "ACTIVE" as const,
      hireDate: new Date("2025-01-01T00:00:00.000Z"),
      positionId: itPosition.id,
    },
    {
      employeeNumber: "SEED-EMP-0002",
      firstName: "Almaz",
      middleName: "Tesfaye",
      lastName: "Mekonnen",
      employmentStatus: "ACTIVE" as const,
      hireDate: new Date("2025-03-01T00:00:00.000Z"),
      positionId: hrPosition.id,
    },
    {
      employeeNumber: "SEED-EMP-0003",
      firstName: "Dawit",
      middleName: "Getachew",
      lastName: "Tadesse",
      employmentStatus: "ACTIVE" as const,
      hireDate: new Date("2025-04-15T00:00:00.000Z"),
      positionId: itPosition.id,
    },
    {
      employeeNumber: "SEED-EMP-0004",
      firstName: "Hana",
      middleName: "Mulu",
      lastName: "Worku",
      employmentStatus: "ACTIVE" as const,
      hireDate: new Date("2025-05-01T00:00:00.000Z"),
      positionId: hrPosition.id,
    },
    {
      employeeNumber: "SEED-EMP-0005",
      firstName: "Yohannes",
      middleName: "Abebe",
      lastName: "Alemu",
      employmentStatus: "ACTIVE" as const,
      hireDate: new Date("2025-06-10T00:00:00.000Z"),
      positionId: financePosition.id,
    },
    {
      employeeNumber: "SEED-EMP-0006",
      firstName: "Meron",
      middleName: "Desta",
      lastName: "Haile",
      employmentStatus: "ACTIVE" as const,
      hireDate: new Date("2025-07-01T00:00:00.000Z"),
      positionId: financePosition.id,
    },
  ];

  const createdEmployees = [];

  for (const item of employees) {
    const { positionId, ...employeeData } = item;

    // Find existing employee, including soft-deleted records.
    const existingEmployee = await prisma.employee.findFirst({
      where: {
        tenantId,
        employeeNumber: item.employeeNumber,
      },
    });

    const employee = existingEmployee
      ? await prisma.employee.update({
          where: {
            id: existingEmployee.id,
          },
          data: {
            ...employeeData,
            isDeleted: false,
          },
        })
      : await prisma.employee.create({
          data: {
            tenantId,
            ...employeeData,
          },
        });

    // Create an initial primary assignment if none exists.
    const existingActiveAssignment =
      await prisma.employeeOrganizationAssignment.findFirst({
        where: {
          tenantId,
          employeeId: employee.id,
          isActive: true,
          isDeleted: false,
        },
      });

    if (!existingActiveAssignment) {
      await prisma.employeeOrganizationAssignment.create({
        data: {
          tenantId,
          employeeId: employee.id,
          organizationId,
          positionId,
          isPrimary: true,
          isActive: true,
          startDate: employee.hireDate,
        },
      });
    }

    createdEmployees.push(employee);
  }

  console.log(`✅ Employees seeded: ${createdEmployees.length}`);

  return createdEmployees;
}
