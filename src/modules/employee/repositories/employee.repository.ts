import { prisma } from "@/core/database/prisma";
import type {
  CreateEmployeeInput,
  CreateEmployeeWithAssignmentInput,
  UpdateEmployeeInput,
} from "../types/employee.types";
import { Prisma } from "@/generated/prisma/browser";

export class EmployeeRepository {
  /**
   * Find an employee by ID within a tenant.
   * Excludes soft-deleted employees.
   */
  async findById(tenantId: string, employeeId: string) {
    return prisma.employee.findFirst({
      where: {
        id: employeeId,
        tenantId,
        isDeleted: false,
      },
    });
  }

  /**
   * Find an employee by employee number within a tenant.
   */
  async findByEmployeeNumber(tenantId: string, employeeNumber: string) {
    return prisma.employee.findFirst({
      where: {
        tenantId,
        employeeNumber,
        isDeleted: false,
      },
    });
  }

  /**
   * Create an employee.
   * tenantId must come from the authenticated context.
   */
  async create(tenantId: string, data: CreateEmployeeInput) {
    return prisma.employee.create({
      data: {
        tenantId,
        employeeNumber: data.employeeNumber,
        firstName: data.firstName,
        middleName: data.middleName,
        lastName: data.lastName,
        employmentStatus: data.employmentStatus,
        hireDate: data.hireDate,
        terminationDate: data.terminationDate,
        userId: data.userId,
      },
    });
  }

  /**
   * List employees belonging to a tenant.
   */
  async findMany(tenantId: string) {
    return prisma.employee.findMany({
      where: {
        tenantId,
        isDeleted: false,
      },
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  /**
   * Check employee-number uniqueness.
   * Optionally exclude the employee being updated.
   */
  async employeeNumberExists(
    tenantId: string,
    employeeNumber: string,
    excludeEmployeeId?: string,
  ) {
    const employee = await prisma.employee.findFirst({
      where: {
        tenantId,
        employeeNumber,
        ...(excludeEmployeeId ? { id: { not: excludeEmployeeId } } : {}),
      },
      select: {
        id: true,
      },
    });

    return Boolean(employee);
  }

  /**
   * Update an employee within a tenant.
   */
  async update(
    tenantId: string,
    employeeId: string,
    data: UpdateEmployeeInput,
  ) {
    return prisma.employee.update({
      where: {
        id: employeeId,
        tenantId,
      },
      data,
    });
  }

  /**
   * Check whether the employee has active assignments.
   */
  async hasActiveAssignments(tenantId: string, employeeId: string) {
    const assignment = await prisma.employeeOrganizationAssignment.findFirst({
      where: {
        tenantId,
        employeeId,
        isActive: true,
        isDeleted: false,
      },
      select: {
        id: true,
      },
    });

    return Boolean(assignment);
  }

  /**
   * Soft-delete an employee.
   */
  async softDelete(tenantId: string, employeeId: string) {
    return prisma.employee.update({
      where: {
        id: employeeId,
        tenantId,
      },
      data: {
        isDeleted: true,
      },
    });
  }

  async createWithAssignment(
    tx: Prisma.TransactionClient,
    tenantId: string,
    data: CreateEmployeeWithAssignmentInput,
  ) {
    const { organizationId, positionId, ...employeeData } = data;

    const employee = await tx.employee.create({
      data: {
        ...employeeData,
        tenantId,
      },
    });

    if (organizationId && positionId) {
      await tx.employeeOrganizationAssignment.create({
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

    return tx.employee.findUniqueOrThrow({
      where: { id: employee.id },
      include: {
        organizationAssignments: {
          where: {
            isDeleted: false,
          },
        },
      },
    });
  }
}
