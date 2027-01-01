import { NextRequest } from "next/server";

import { apiHandler } from "@/shared/utils/api-handler";
import { authorize } from "@/core/auth/authorize";
import { Permissions } from "@/core/authorization/permission.constants";
import { ForbiddenError } from "@/core/errors/forbidden-error";

import { EmployeeService } from "@/modules/employee/services/employee.service";
import { updateEmployeeSchema } from "@/modules/employee/validators/employee.schema";
import { hasPermission } from "@/core/authorization/permission-guard";
const employeeService = new EmployeeService();

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

/**
 * Verify employee access within the authenticated user's scope.
 */
async function ensureEmployeeAccess(
  tenantId: string,
  employeeId: string,
  accessibleOrganizationIds: string[],
  includeUnassigned: boolean,
) {
  const hasAccess = await employeeService.canAccessEmployee(
    tenantId,
    employeeId,
    accessibleOrganizationIds,
    includeUnassigned,
  );

  if (!hasAccess) {
    throw new ForbiddenError("You do not have access to this employee.");
  }
}

/**
 * GET /api/v1/employees/:id
 */
export async function GET(request: NextRequest, context: RouteContext) {
  return apiHandler(async () => {
    const currentUser = await authorize(request, {
      permission: Permissions.EMPLOYEE_READ,
    });

    const { id } = await context.params;

    const includeUnassigned = await hasPermission(
      currentUser,
      Permissions.EMPLOYEE_MANAGE_UNASSIGNED,
    );

    await ensureEmployeeAccess(
      currentUser.tenantId,
      id,
      currentUser.accessibleOrganizationIds,
      includeUnassigned,
    );

    const employee = await employeeService.getEmployeeById(
      currentUser.tenantId,
      id,
    );

    return {
      message: "Employee retrieved successfully.",
      employee,
    };
  });
}

/**
 * PATCH /api/v1/employees/:id
 */
export async function PATCH(request: NextRequest, context: RouteContext) {
  return apiHandler(async () => {
    const currentUser = await authorize(request, {
      permission: Permissions.EMPLOYEE_UPDATE,
    });

    const { id } = await context.params;

    const includeUnassigned = await hasPermission(
      currentUser,
      Permissions.EMPLOYEE_MANAGE_UNASSIGNED,
    );
    await ensureEmployeeAccess(
      currentUser.tenantId,
      id,
      currentUser.accessibleOrganizationIds,
      includeUnassigned,
    );

    const body = await request.json();
    const data = updateEmployeeSchema.parse(body);

    const employee = await employeeService.updateEmployee(
      currentUser.tenantId,
      id,
      data,
    );

    return {
      message: "Employee updated successfully.",
      employee,
    };
  });
}

/**
 * DELETE /api/v1/employees/:id
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  return apiHandler(async () => {
    const currentUser = await authorize(request, {
      permission: Permissions.EMPLOYEE_DELETE,
    });

    const { id } = await context.params;

    const includeUnassigned = await hasPermission(
      currentUser,
      Permissions.EMPLOYEE_MANAGE_UNASSIGNED,
    );

    await ensureEmployeeAccess(
      currentUser.tenantId,
      id,
      currentUser.accessibleOrganizationIds,
      includeUnassigned,
    );

    const employee = await employeeService.deleteEmployee(
      currentUser.tenantId,
      id,
    );

    return {
      message: "Employee deleted successfully.",
      employee,
    };
  });
}
