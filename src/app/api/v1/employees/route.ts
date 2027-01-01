import { NextRequest } from "next/server";
import { z } from "zod";

import { apiHandler } from "@/shared/utils/api-handler";
import { authorize } from "@/core/auth/authorize";
import { hasPermission } from "@/core/authorization/permission-guard";
import { Permissions } from "@/core/authorization/permission.constants";
import { ForbiddenError } from "@/core/errors/forbidden-error";

import { EmployeeService } from "@/modules/employee/services/employee.service";
import { createEmployeeSchema } from "@/modules/employee/validators/employee.schema";

const employeeService = new EmployeeService();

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
 * List employees visible within the authenticated user's scope.
 GET /api/v1/employees
        |
        v
apiHandler()
        |
        v
authorize()
        |
        v
authenticate()
        |
        v
Read Authorization header
        |
        v
Validate Bearer format
 */
export async function GET(request: NextRequest) {
  return apiHandler(async () => {
    const currentUser = await authorize(request, {
      permission: Permissions.EMPLOYEE_READ,
    });
    //     For example, an API route can now do:
    //     const currentUser = await authorize(request, {
    //   permission: Permissions.EMPLOYEE_READ,
    //   organizationId: employeeOrganizationId,
    // });

    const canManageUnassigned = await hasPermission(
      currentUser,
      Permissions.EMPLOYEE_MANAGE_UNASSIGNED,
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
 * Create an employee with an optional initial assignment.
 */
export async function POST(request: NextRequest) {
  return apiHandler(async () => {
    const currentUser = await authorize(request, {
      permission: Permissions.EMPLOYEE_CREATE,
    });

    console.log(
      "AUTHORIZATION DEBUG",
      JSON.stringify(
        {
          roles: currentUser.roles,
          permissions: currentUser.permissions,
          employeeReadGrants: currentUser.permissionGrants.filter(
            (grant) => grant.permissionKey === "employee.read",
          ),
        },
        null,
        2,
      ),
    );
    const body = await request.json();
    const data = createEmployeeWithAssignmentSchema.parse(body);

    const hasInitialAssignment = Boolean(
      data.organizationId && data.positionId,
    );

    const canManageUnassigned = await hasPermission(
      currentUser,
      Permissions.EMPLOYEE_MANAGE_UNASSIGNED,
    );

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
