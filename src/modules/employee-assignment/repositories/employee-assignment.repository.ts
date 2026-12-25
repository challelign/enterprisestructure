import { prisma } from "@/core/database/prisma";
import type { Prisma } from "@/generated/prisma/client";

export class EmployeeAssignmentRepository {
  /**
   * Find an employee assignment by ID within a tenant.
   */
  async findById(tenantId: string, assignmentId: string) {
    return prisma.employeeOrganizationAssignment.findFirst({
      where: {
        id: assignmentId,
        tenantId,
        isDeleted: false,
      },
      include: {
        employee: true,
        organization: true,
        position: true,
      },
    });
  }

  /**
   * Retrieve assignment history for one employee.
   */
  async findByEmployee(tenantId: string, employeeId: string) {
    return prisma.employeeOrganizationAssignment.findMany({
      where: {
        tenantId,
        employeeId,
        isDeleted: false,
      },
      include: {
        organization: true,
        position: true,
      },
      orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
    });
  }

  /**
   * Find the current primary active assignment.
   */
  async findPrimaryActive(
    tenantId: string,
    employeeId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = tx ?? prisma;

    return client.employeeOrganizationAssignment.findFirst({
      where: {
        tenantId,
        employeeId,
        isPrimary: true,
        isActive: true,
        isDeleted: false,
      },
    });
  }

  /**
   * Create an assignment using a transaction client.
   */
  async create(
    tx: Prisma.TransactionClient,
    data: {
      tenantId: string;
      employeeId: string;
      organizationId: string;
      positionId: string;
      startDate: Date;
      isPrimary: boolean;
    },
  ) {
    return tx.employeeOrganizationAssignment.create({
      data: {
        ...data,
        isActive: true,
      },
      include: {
        employee: true,
        organization: true,
        position: true,
      },
    });
  }

  /**
   * Update an assignment using a transaction client.
   */
  async update(
    tx: Prisma.TransactionClient,
    tenantId: string,
    assignmentId: string,
    data: Prisma.EmployeeOrganizationAssignmentUpdateManyMutationInput,
  ) {
    const result = await tx.employeeOrganizationAssignment.updateMany({
      where: {
        id: assignmentId,
        tenantId,
        isDeleted: false,
      },
      data,
    });

    if (result.count !== 1) {
      throw new Error("Assignment not found or could not be updated.");
    }

    return tx.employeeOrganizationAssignment.findFirstOrThrow({
      where: {
        id: assignmentId,
        tenantId,
        isDeleted: false,
      },
      include: {
        employee: true,
        organization: true,
        position: true,
      },
    });
  }

  /**
   * Retrieve all active assignments for an employee.
   */
  async findActiveByEmployee(
    tenantId: string,
    employeeId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = tx ?? prisma;

    return client.employeeOrganizationAssignment.findMany({
      where: {
        tenantId,
        employeeId,
        isActive: true,
        isDeleted: false,
      },
    });
  }
}
