import { prisma } from "@/core/database/prisma";
import { EmployeeAssignmentRepository } from "../repositories/employee-assignment.repository";

import { ValidationError } from "@/core/errors/validation-error";
import { ConflictError } from "@/core/errors/conflict-error";
import { ForbiddenError } from "@/core/errors/forbidden-error";

import type {
  CreateEmployeeAssignmentInput,
  EndEmployeeAssignmentInput,
} from "../types/employee-assignment.types";

export class EmployeeAssignmentService {
  private repository = new EmployeeAssignmentRepository();

  /**
   * Validate that the organization and position belong
   * to the same tenant and are active.
   */
  private async validateOrganizationAndPosition(
    tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
    tenantId: string,
    organizationId: string,
    positionId: string,
  ) {
    const organization = await tx.organization.findFirst({
      where: {
        id: organizationId,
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
        id: positionId,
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

  /**
   * Create an additional employee assignment.
   */
  async createAssignment(
    tenantId: string,
    employeeId: string,
    data: CreateEmployeeAssignmentInput,
    accessibleOrganizationIds: string[],
    canManageUnassigned: boolean,
  ) {
    if (!accessibleOrganizationIds.includes(data.organizationId)) {
      throw new ForbiddenError(
        "You do not have access to the selected organization.",
      );
    }

    if (
      !(data.startDate instanceof Date) ||
      Number.isNaN(data.startDate.getTime())
    ) {
      throw new ValidationError("A valid assignment start date is required.");
    }

    try {
      return await prisma.$transaction(async (tx) => {
        const employee = await tx.employee.findFirst({
          where: {
            id: employeeId,
            tenantId,
            isDeleted: false,
          },
        });

        if (!employee) {
          throw new ValidationError("Employee not found.");
        }
        // Check whether the employee has any active assignments.
        const activeAssignments =
          await tx.employeeOrganizationAssignment.findMany({
            where: {
              tenantId,
              employeeId,
              isActive: true,
              isDeleted: false,
            },
            select: {
              organizationId: true,
            },
          });

        // Employees with existing assignments must have at least
        // one active assignment within the user's organization scope.
        if (activeAssignments.length > 0) {
          const hasAccessibleAssignment = activeAssignments.some((assignment) =>
            accessibleOrganizationIds.includes(assignment.organizationId),
          );

          if (!hasAccessibleAssignment) {
            throw new ForbiddenError(
              "You do not have access to this employee.",
            );
          }
        } else if (!canManageUnassigned) {
          // Employees without active assignments require this permission.
          throw new ForbiddenError(
            "You do not have permission to assign an unassigned employee.",
          );
        }
        if (
          employee.employmentStatus === "TERMINATED" ||
          employee.employmentStatus === "RETIRED"
        ) {
          throw new ValidationError(
            "A terminated or retired employee cannot receive a new assignment.",
          );
        }

        if (data.startDate < employee.hireDate) {
          throw new ValidationError(
            "Assignment start date cannot precede the employee's hire date.",
          );
        }

        await this.validateOrganizationAndPosition(
          tx,
          tenantId,
          data.organizationId,
          data.positionId,
        );

        if (data.isPrimary !== false) {
          const currentPrimary = await this.repository.findPrimaryActive(
            tenantId,
            employeeId,
            tx,
          );

          if (currentPrimary) {
            throw new ConflictError(
              "The employee already has a primary active assignment. Use the transfer operation instead.",
            );
          }
        }

        return this.repository.create(tx, {
          tenantId,
          employeeId,
          organizationId: data.organizationId,
          positionId: data.positionId,
          startDate: data.startDate,
          isPrimary: data.isPrimary ?? true,
        });
      });
    } catch (error: unknown) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        throw new ConflictError(
          "The employee already has a primary active assignment.",
        );
      }

      throw error;
    }
  }

  /**
   * Transfer an employee to a new primary organization assignment.
   *
   * Ends the previous primary assignment and creates the new one
   * atomically.
   */
  async transferAssignment(
    tenantId: string,
    employeeId: string,
    data: CreateEmployeeAssignmentInput,
    accessibleOrganizationIds: string[],
    expectedCurrentAssignmentId?: string,
  ) {
    if (!accessibleOrganizationIds.includes(data.organizationId)) {
      throw new ForbiddenError(
        "You do not have access to the destination organization.",
      );
    }

    if (
      !(data.startDate instanceof Date) ||
      Number.isNaN(data.startDate.getTime())
    ) {
      throw new ValidationError("A valid transfer date is required.");
    }

    try {
      return await prisma.$transaction(
        async (tx) => {
          const employee = await tx.employee.findFirst({
            where: {
              id: employeeId,
              tenantId,
              isDeleted: false,
            },
          });

          if (!employee) {
            throw new ValidationError("Employee not found.");
          }

          if (
            employee.employmentStatus === "TERMINATED" ||
            employee.employmentStatus === "RETIRED"
          ) {
            throw new ValidationError(
              "A terminated or retired employee cannot be transferred.",
            );
          }

          if (data.startDate < employee.hireDate) {
            throw new ValidationError(
              "Transfer date cannot precede the employee's hire date.",
            );
          }

          await this.validateOrganizationAndPosition(
            tx,
            tenantId,
            data.organizationId,
            data.positionId,
          );

          const currentPrimary = await this.repository.findPrimaryActive(
            tenantId,
            employeeId,
            tx,
          );

          if (!currentPrimary) {
            throw new ValidationError(
              "The employee has no primary active assignment to transfer.",
            );
          }

          if (
            !accessibleOrganizationIds.includes(currentPrimary.organizationId)
          ) {
            throw new ForbiddenError(
              "You do not have access to the employee's current organization.",
            );
          }

          if (data.startDate < currentPrimary.startDate) {
            throw new ValidationError(
              "Transfer date cannot precede the current assignment start date.",
            );
          }
          if (
            expectedCurrentAssignmentId &&
            currentPrimary.id !== expectedCurrentAssignmentId
          ) {
            throw new ConflictError(
              "The assignment has changed. Refresh the assignment before transferring.",
            );
          }
          // End the old primary assignment.
          await this.repository.update(tx, tenantId, currentPrimary.id, {
            isActive: false,
            isPrimary: false,
            endDate: data.startDate,
          });

          // Create the new primary assignment.
          return this.repository.create(tx, {
            tenantId,
            employeeId,
            organizationId: data.organizationId,
            positionId: data.positionId,
            startDate: data.startDate,
            isPrimary: true,
          });
        },
        {
          isolationLevel: "Serializable",
        },
      );
    } catch (error: unknown) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        throw new ConflictError(
          "Another primary assignment already exists for this employee.",
        );
      }

      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2034"
      ) {
        throw new ConflictError(
          "The assignment changed during this operation. Please retry.",
        );
      }

      throw error;
    }
  }

  /**
   * End an active employee assignment.
   */
  async endAssignment(
    tenantId: string,
    assignmentId: string,
    data: EndEmployeeAssignmentInput,
    accessibleOrganizationIds: string[],
  ) {
    if (
      !(data.endDate instanceof Date) ||
      Number.isNaN(data.endDate.getTime())
    ) {
      throw new ValidationError("A valid assignment end date is required.");
    }

    return prisma.$transaction(async (tx) => {
      const assignment = await tx.employeeOrganizationAssignment.findFirst({
        where: {
          id: assignmentId,
          tenantId,
          isDeleted: false,
          isActive: true,
        },
      });

      if (!assignment) {
        throw new ValidationError("Active employee assignment not found.");
      }

      if (!accessibleOrganizationIds.includes(assignment.organizationId)) {
        throw new ForbiddenError(
          "You do not have access to this assignment's organization.",
        );
      }

      if (data.endDate < assignment.startDate) {
        throw new ValidationError(
          "Assignment end date cannot precede its start date.",
        );
      }

      return this.repository.update(tx, tenantId, assignmentId, {
        isActive: false,
        isPrimary: false,
        endDate: data.endDate,
      });
    });
  }

  /**
   * Retrieve an employee's assignment history.
   */

  async getAssignmentHistory(
    tenantId: string,
    employeeId: string,
    accessibleOrganizationIds: string[],
    canManageUnassigned: boolean,
  ) {
    const employee = await prisma.employee.findFirst({
      where: {
        id: employeeId,
        tenantId,
        isDeleted: false,
      },
      select: { id: true },
    });

    if (!employee) {
      throw new ValidationError("Employee not found.");
    }

    // Check the employee's current active assignments.
    const activeAssignments = await this.repository.findActiveByEmployee(
      tenantId,
      employeeId,
    );

    if (activeAssignments.length > 0) {
      const hasAccessibleAssignment = activeAssignments.some((assignment) =>
        accessibleOrganizationIds.includes(assignment.organizationId),
      );

      if (!hasAccessibleAssignment) {
        throw new ForbiddenError("You do not have access to this employee.");
      }
    } else if (!canManageUnassigned) {
      throw new ForbiddenError(
        "You do not have permission to access an unassigned employee.",
      );
    }

    // Return only history belonging to accessible organizations.
    const assignments = await this.repository.findByEmployee(
      tenantId,
      employeeId,
    );

    return assignments.filter((assignment) =>
      accessibleOrganizationIds.includes(assignment.organizationId),
    );
  }

  /**
   * Transfer using a specific existing assignment ID.
   */
  async transferAssignmentById(
    tenantId: string,
    assignmentId: string,
    data: CreateEmployeeAssignmentInput,
    accessibleOrganizationIds: string[],
  ) {
    const assignment = await this.repository.findById(tenantId, assignmentId);

    if (!assignment || !assignment.isActive || !assignment.isPrimary) {
      throw new ValidationError("Active primary assignment not found.");
    }

    return this.transferAssignment(
      tenantId,
      assignment.employeeId,
      data,
      accessibleOrganizationIds,
      assignmentId,
    );
  }
}
