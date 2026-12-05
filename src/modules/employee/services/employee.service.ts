import { prisma } from "@/core/database/prisma";

import { EmployeeRepository } from "../repositories/employee.repository";

import type {
  CreateEmployeeInput,
  CreateEmployeeWithAssignmentInput,
  UpdateEmployeeInput,
} from "../types/employee.types";
import { ValidationError } from "@/core/errors/validation-error";
import { ConflictError } from "@/core/errors/conflict-error";

export class EmployeeService {
  private repository = new EmployeeRepository();

  /**
   * Create a new employee.
   *
   * Business rules:
   * 1. Employee number must be unique within the tenant.
   * 2. Linked user must belong to the same tenant.
   * 3. Hire date must be valid.
   * 4. Termination date cannot precede hire date. የሥራ መልቀቂያ ቀን ከቅጥር ቀን በፊት መሆን አይችልም
   * 5. Terminated employees must have a termination date. የተባረሩ ሠራተኞች የሥራ መልቀቂያ ቀን ሊኖራቸው ይገባል።
   */
  async createEmployee(tenantId: string, data: CreateEmployeeInput) {
    // ------------------------------------------
    // 1. Validate required fields
    // ------------------------------------------

    const employeeNumber = data.employeeNumber?.trim();
    const firstName = data.firstName?.trim();
    const lastName = data.lastName?.trim();

    if (!employeeNumber) {
      throw new ValidationError("Employee number is required.");
    }

    if (!firstName || !lastName) {
      throw new ValidationError("First name and last name are required.");
    }

    // ------------------------------------------
    // 2. Validate dates
    // ------------------------------------------

    if (
      !(data.hireDate instanceof Date) ||
      Number.isNaN(data.hireDate.getTime())
    ) {
      throw new ValidationError("A valid hire date is required.");
    }

    const terminationDate = data.terminationDate ?? null;

    if (
      terminationDate !== null &&
      (!(terminationDate instanceof Date) ||
        Number.isNaN(terminationDate.getTime()))
    ) {
      throw new ValidationError("Invalid termination date.");
    }

    if (terminationDate && terminationDate < data.hireDate) {
      throw new ValidationError("Termination date cannot precede hire date.");
    }

    // ------------------------------------------
    // 3. Validate employment status
    // ------------------------------------------

    const employmentStatus = data.employmentStatus ?? "ACTIVE";

    if (employmentStatus === "TERMINATED" && !terminationDate) {
      throw new ValidationError(
        "A termination date is required for terminated employees.",
      );
    }

    if (terminationDate && employmentStatus !== "TERMINATED") {
      throw new ValidationError(
        "An employee with a termination date must have TERMINATED status.",
      );
    }

    // ------------------------------------------
    // 4. Check employee number uniqueness
    // ------------------------------------------

    const employeeNumberExists = await this.repository.employeeNumberExists(
      tenantId,
      employeeNumber,
    );

    if (employeeNumberExists) {
      throw new ConflictError(
        "This employee number is already registered in this tenant.",
      );
    }

    // ------------------------------------------
    // 5. Validate linked user account
    // ------------------------------------------

    if (data.userId) {
      const linkedUser = await prisma.user.findFirst({
        where: {
          id: data.userId,
          tenantId,
        },
        select: {
          id: true,
        },
      });

      if (!linkedUser) {
        throw new ValidationError(
          "The linked user account does not exist in this tenant.",
        );
      }
    }

    // ------------------------------------------
    // 6. Create employee
    // ------------------------------------------

    try {
      return await this.repository.create(tenantId, {
        ...data,
        employeeNumber,
        firstName,
        middleName: data.middleName?.trim() || null,
        lastName,
        employmentStatus,
        terminationDate,
      });
    } catch (error: unknown) {
      // Handle database-level unique constraint violations.
      // This also protects against concurrent requests.
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        throw new ConflictError(
          "An employee with this employee number or linked user already exists.",
        );
      }

      throw error;
    }
  }

  /**
   * Create an employee and optionally their initial organization assignment.
   *
   * Both records are created in one transaction.
   */
  async createEmployeeWithAssignment(
    tenantId: string,
    data: CreateEmployeeWithAssignmentInput,
    accessibleOrganizationIds: string[],
  ) {
    // 1. Validate assignment input
    const hasOrganization = Boolean(data.organizationId);
    const hasPosition = Boolean(data.positionId);

    if (hasOrganization !== hasPosition) {
      throw new ValidationError(
        "Organization ID and position ID must be provided together.",
      );
    }

    // 2. Normalize employee data
    const employeeNumber = data.employeeNumber?.trim();
    const firstName = data.firstName?.trim();
    const lastName = data.lastName?.trim();

    if (!employeeNumber) {
      throw new ValidationError("Employee number is required.");
    }

    if (!firstName || !lastName) {
      throw new ValidationError("First name and last name are required.");
    }

    const hireDate = data.hireDate;
    const terminationDate = data.terminationDate ?? null;
    const employmentStatus = data.employmentStatus ?? "ACTIVE";

    if (!(hireDate instanceof Date) || Number.isNaN(hireDate.getTime())) {
      throw new ValidationError("A valid hire date is required.");
    }

    if (
      terminationDate !== null &&
      (!(terminationDate instanceof Date) ||
        Number.isNaN(terminationDate.getTime()))
    ) {
      throw new ValidationError("Invalid termination date.");
    }

    if (terminationDate && terminationDate < hireDate) {
      throw new ValidationError("Termination date cannot precede hire date.");
    }

    if (employmentStatus === "TERMINATED" && !terminationDate) {
      throw new ValidationError(
        "A termination date is required for terminated employees.",
      );
    }

    if (terminationDate && employmentStatus !== "TERMINATED") {
      throw new ValidationError(
        "An employee with a termination date must have TERMINATED status.",
      );
    }

    if (hasOrganization && employmentStatus === "TERMINATED") {
      throw new ValidationError(
        "A terminated employee cannot receive an active initial assignment.",
      );
    }

    const normalizedData: CreateEmployeeWithAssignmentInput = {
      ...data,
      employeeNumber,
      firstName,
      middleName: data.middleName?.trim() || null,
      lastName,
      employmentStatus,
      hireDate,
      terminationDate,
    };

    try {
      return await prisma.$transaction(async (tx) => {
        // 3. Check employee number uniqueness
        const existingEmployee = await tx.employee.findFirst({
          where: {
            tenantId,
            employeeNumber,
          },
          select: { id: true },
        });

        if (existingEmployee) {
          throw new ConflictError(
            "This employee number is already registered in this tenant.",
          );
        }

        // 4. Validate linked user
        if (data.userId) {
          const linkedUser = await tx.user.findFirst({
            where: {
              id: data.userId,
              tenantId,
            },
            select: { id: true },
          });

          if (!linkedUser) {
            throw new ValidationError(
              "The linked user account does not exist in this tenant.",
            );
          }

          const alreadyLinked = await tx.employee.findFirst({
            where: {
              userId: data.userId,
            },
            select: { id: true },
          });

          if (alreadyLinked) {
            throw new ConflictError(
              "This user account is already linked to another employee.",
            );
          }
        }

        // 5. Validate organization and position
        if (data.organizationId && data.positionId) {
          if (!accessibleOrganizationIds.includes(data.organizationId)) {
            throw new ValidationError(
              "You do not have access to the selected organization.",
            );
          }

          const organization = await tx.organization.findFirst({
            where: {
              id: data.organizationId,
              tenantId,
              isActive: true,
              isDeleted: false,
            },
            select: { id: true },
          });

          if (!organization) {
            throw new ValidationError(
              "The selected organization does not exist or is inactive.",
            );
          }

          const position = await tx.position.findFirst({
            where: {
              id: data.positionId,
              tenantId,
              isActive: true,
              isDeleted: false,
            },
            select: { id: true },
          });

          if (!position) {
            throw new ValidationError(
              "The selected position does not exist or is inactive.",
            );
          }
        }

        // 6. Create employee and optional initial assignment
        return this.repository.createWithAssignment(
          tx,
          tenantId,
          normalizedData,
        );
      });
    } catch (error: unknown) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        throw new ConflictError(
          "Employee number or linked user is already in use.",
        );
      }

      throw error;
    }
  }

  /**
   * List employees accessible through the user's organizations.
   * Optionally include employees without active assignments for HR users.
   */
  async getEmployeesByScope(
    tenantId: string,
    accessibleOrganizationIds: string[],
    includeUnassigned: boolean,
  ) {
    const assignmentScope = {
      some: {
        tenantId,
        organizationId: {
          in: accessibleOrganizationIds,
        },
        isActive: true,
        isDeleted: false,
      },
    };

    return prisma.employee.findMany({
      where: {
        tenantId,
        isDeleted: false,
        OR: [
          {
            organizationAssignments: assignmentScope,
          },
          ...(includeUnassigned
            ? [
                {
                  organizationAssignments: {
                    none: {
                      tenantId,
                      isActive: true,
                      isDeleted: false,
                    },
                  },
                },
              ]
            : []),
        ],
      },
      include: {
        organizationAssignments: {
          where: {
            isActive: true,
            isDeleted: false,
          },
          include: {
            organization: true,
            position: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  /**
   * Check whether an employee is accessible within the user's scope.
   */
  async canAccessEmployee(
    tenantId: string,
    employeeId: string,
    accessibleOrganizationIds: string[],
    includeUnassigned: boolean,
  ) {
    const employee = await prisma.employee.findFirst({
      where: {
        id: employeeId,
        tenantId,
        isDeleted: false,
        OR: [
          {
            organizationAssignments: {
              some: {
                tenantId,
                organizationId: {
                  in: accessibleOrganizationIds,
                },
                isActive: true,
                isDeleted: false,
              },
            },
          },
          ...(includeUnassigned
            ? [
                {
                  organizationAssignments: {
                    none: {
                      tenantId,
                      isActive: true,
                      isDeleted: false,
                    },
                  },
                },
              ]
            : []),
        ],
      },
      select: {
        id: true,
      },
    });

    return Boolean(employee);
  }

  /**
   * Get one employee within a tenant.
   */
  async getEmployeeById(tenantId: string, employeeId: string) {
    const employee = await this.repository.findById(tenantId, employeeId);

    if (!employee) {
      throw new ValidationError("Employee not found.");
    }

    return employee;
  }

  /**
   * List all non-deleted employees in a tenant.
   */
  async getEmployees(tenantId: string) {
    return this.repository.findMany(tenantId);
  }

  /**
   * Update an existing employee.
   */
  async updateEmployee(
    tenantId: string,
    employeeId: string,
    data: UpdateEmployeeInput,
  ) {
    // 1. Find existing employee
    const existingEmployee = await this.repository.findById(
      tenantId,
      employeeId,
    );

    if (!existingEmployee) {
      throw new ValidationError("Employee not found.");
    }

    // 2. Normalize provided fields
    const normalizedData: UpdateEmployeeInput = {
      ...data,
      ...(data.employeeNumber !== undefined && {
        employeeNumber: data.employeeNumber.trim(),
      }),
      ...(data.firstName !== undefined && {
        firstName: data.firstName.trim(),
      }),
      ...(data.middleName !== undefined && {
        middleName: data.middleName?.trim() || null,
      }),
      ...(data.lastName !== undefined && {
        lastName: data.lastName.trim(),
      }),
    };

    // 3. Validate required names
    const firstName = normalizedData.firstName ?? existingEmployee.firstName;
    const lastName = normalizedData.lastName ?? existingEmployee.lastName;

    if (!firstName || !lastName) {
      throw new ValidationError("First name and last name are required.");
    }

    if (
      normalizedData.employeeNumber !== undefined &&
      !normalizedData.employeeNumber
    ) {
      throw new ValidationError("Employee number is required.");
    }

    // 4. Validate the complete date and status combination
    const hireDate = normalizedData.hireDate ?? existingEmployee.hireDate;

    const terminationDate =
      normalizedData.terminationDate !== undefined
        ? normalizedData.terminationDate
        : existingEmployee.terminationDate;

    const employmentStatus =
      normalizedData.employmentStatus ?? existingEmployee.employmentStatus;

    if (terminationDate && terminationDate < hireDate) {
      throw new ValidationError("Termination date cannot precede hire date.");
    }

    if (employmentStatus === "TERMINATED" && !terminationDate) {
      throw new ValidationError(
        "A termination date is required for terminated employees.",
      );
    }

    if (terminationDate && employmentStatus !== "TERMINATED") {
      throw new ValidationError(
        "An employee with a termination date must have TERMINATED status.",
      );
    }

    // 5. Check employee number uniqueness
    if (normalizedData.employeeNumber !== undefined) {
      const exists = await this.repository.employeeNumberExists(
        tenantId,
        normalizedData.employeeNumber,
        employeeId,
      );

      if (exists) {
        throw new ConflictError("This employee number is already registered.");
      }
    }

    // 6. Validate linked user if userId is being changed
    if (normalizedData.userId !== undefined && normalizedData.userId !== null) {
      const linkedUser = await prisma.user.findFirst({
        where: {
          id: normalizedData.userId,
          tenantId,
        },
        select: {
          id: true,
        },
      });

      if (!linkedUser) {
        throw new ValidationError(
          "The linked user account does not exist in this tenant.",
        );
      }

      const alreadyLinked = await prisma.employee.findFirst({
        where: {
          userId: normalizedData.userId,
          id: { not: employeeId },
        },
        select: {
          id: true,
        },
      });

      if (alreadyLinked) {
        throw new ConflictError(
          "This user account is already linked to another employee.",
        );
      }
    }

    // 7. Update employee
    try {
      return await this.repository.update(tenantId, employeeId, normalizedData);
    } catch (error: unknown) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        throw new ConflictError(
          "Employee number or linked user is already in use.",
        );
      }

      throw error;
    }
  }

  /**
   * Soft-delete an employee.
   */
  async deleteEmployee(tenantId: string, employeeId: string) {
    // 1. Confirm employee exists
    const employee = await this.repository.findById(tenantId, employeeId);

    if (!employee) {
      throw new ValidationError("Employee not found.");
    }

    // 2. Prevent deletion while active assignments exist
    const hasActiveAssignments = await this.repository.hasActiveAssignments(
      tenantId,
      employeeId,
    );

    if (hasActiveAssignments) {
      throw new ConflictError(
        "Cannot delete an employee with active organization assignments. End the assignments first.",
      );
    }

    // 3. Soft-delete employee
    return this.repository.softDelete(tenantId, employeeId);
  }
}
