import { prisma } from "./prisma";

export async function seedEmployees(tenantId: string, organizationId: string) {
  // Find the positions created by seedPositions()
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

  if (!itPosition || !hrPosition) {
    throw new Error("Required seed positions were not found.");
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
      hasInitialAssignment: true,
    },
    {
      employeeNumber: "SEED-EMP-0002",
      firstName: "Almaz",
      middleName: "Tesfaye",
      lastName: "Mekonnen",
      employmentStatus: "ACTIVE" as const,
      hireDate: new Date("2025-03-01T00:00:00.000Z"),
      positionId: hrPosition.id,
      hasInitialAssignment: false,
    },
  ];

  const createdEmployees = [];

  for (const item of employees) {
    const { positionId, hasInitialAssignment, ...employeeData } = item;

    // Find employee, including a previously soft-deleted record.
    const existingEmployee = await prisma.employee.findFirst({
      where: {
        tenantId,
        employeeNumber: item.employeeNumber,
      },
    });

    const employee = existingEmployee
      ? await prisma.employee.update({
          where: { id: existingEmployee.id },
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

    // Create an initial primary assignment only for the first employee.
    if (hasInitialAssignment) {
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
    }

    createdEmployees.push(employee);
  }

  console.log(`✅ Employees seeded: ${createdEmployees.length}`);

  return createdEmployees;
}
