import { NextRequest } from "next/server";
import { z } from "zod";

import { apiHandler } from "@/shared/utils/api-handler";
import { authorize } from "@/core/auth/authorize";
import { Permissions } from "@/core/authorization/permission.constants";
import { ForbiddenError } from "@/core/errors/forbidden-error";

import { EmployeeService } from "@/modules/employee/services/employee.service";
import { createEmployeeSchema } from "@/modules/employee/validators/employee.schema";

const employeeService = new EmployeeService();

/**
 * Extend the existing employee schema with optional
 * initial organization assignment fields.
 */
const createEmployeeWithAssignmentSchema = createEmployeeSchema
  .and(
    z.object({
      organizationId: z.string().uuid().optional(),
      positionId: z.string().uuid().optional(),
    }),
  )
  .superRefine((data, ctx) => {
    const hasOrganization = Boolean(data.organizationId);
    const hasPosition = Boolean(data.positionId);

    if (hasOrganization !== hasPosition) {
      ctx.addIssue({
        code: "custom",
        message: "Organization ID and position ID must be provided together.",
        path: ["organizationId"],
      });
    }
  });

/**
 * GET /api/v1/employees
 *
 * List employees visible within the authenticated user's scope.
 */
export async function GET(request: NextRequest) {
  return apiHandler(async () => {
    const currentUser = await authorize(request, {
      permission: Permissions.EMPLOYEE_READ,

      // anyPermissions: [
      //   Permissions.EMPLOYEE_READ,
      //   Permissions.TAG_READ,
      //   Permissions.TAG_UPDATE,
      // ],
    });

    const canManageUnassigned = currentUser.permissions.includes(
      // Permissions.EMPLOYEE_MANAGE_UNASSIGNED,
      Permissions.TAG_READ,
    );

    const employees = await employeeService.getEmployeesByScope(
      currentUser.tenantId,
      currentUser.accessibleOrganizationIds,
      canManageUnassigned,
    );

    return {
      message: "Employees retrieved successfully.",
      employees,
    };
  });
}

/**
 * POST /api/v1/employees
 *
 * Create an employee with an optional initial assignment.
 */
export async function POST(request: NextRequest) {
  return apiHandler(async () => {
    const currentUser = await authorize(request, {
      // permission: Permissions.EMPLOYEE_CREATE,
      anyPermissions: [
        Permissions.TAG_READ,
        Permissions.TAG_UPDATE,
        Permissions.EMPLOYEE_CREATE,
        Permissions.EMPLOYEE_READ,
      ],
    });

    console.log("Current user:", currentUser); // Log the current user for debugging

    const body = await request.json();
    console.log("Request body:", body); // Log the request body for debugging

    // const data = body;
    const data = createEmployeeWithAssignmentSchema.parse(body);

    const hasInitialAssignment = Boolean(
      data.organizationId && data.positionId,
    );

    const canManageUnassigned = currentUser.permissions.includes(
      Permissions.EMPLOYEE_MANAGE_UNASSIGNED,
    );

    // An employee without an initial assignment requires HR-level permission.
    // Example without an initial assignment (requires EMPLOYEE_MANAGE_UNASSIGNED):
    if (!hasInitialAssignment && !canManageUnassigned) {
      throw new ForbiddenError(
        "You need permission to create employees without an organization assignment.",
      );
    }

    const employee = await employeeService.createEmployeeWithAssignment(
      currentUser.tenantId,
      data,
      currentUser.accessibleOrganizationIds,
    );

    return {
      message: "Employee created successfully.",
      employee,
    };
  });
}
