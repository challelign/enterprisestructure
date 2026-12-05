import { NextRequest } from "next/server";

import { apiHandler } from "@/shared/utils/api-handler";
import { authorize } from "@/core/auth/authorize";
import { Permissions } from "@/core/authorization/permission.constants";

import { EmployeeAssignmentService } from "@/modules/employee-assignment/services/employee-assignment.service";

import { createEmployeeAssignmentSchema } from "@/modules/employee-assignment/validators/employee-assignment.schema";

const assignmentService = new EmployeeAssignmentService();

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

/**
 * GET /api/v1/employees/:id/assignments
 *
 * Retrieve assignment history for an employee.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  return apiHandler(async () => {
    const currentUser = await authorize(request, {
      permission: Permissions.EMPLOYEE_ASSIGNMENT_READ,
    });

    const { id: employeeId } = await context.params;

    const assignments = await assignmentService.getAssignmentHistory(
      currentUser.tenantId,
      employeeId,
      currentUser.accessibleOrganizationIds,
    );

    return {
      message: "Employee assignment history retrieved successfully.",
      assignments,
    };
  });
}

/**
 * POST /api/v1/employees/:id/assignments
 *
 * {
  "organizationId": "ORGANIZATION_UUID",
  "positionId": "POSITION_UUID",
  "startDate": "2026-12-04",
  "isPrimary": true
}
 * Create an additional assignment.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  return apiHandler(async () => {
    const currentUser = await authorize(request, {
      permission: Permissions.EMPLOYEE_ASSIGNMENT_CREATE,
    });

    const { id: employeeId } = await context.params;

    const body = await request.json();

    const data = createEmployeeAssignmentSchema.parse(body);

    const assignment = await assignmentService.createAssignment(
      currentUser.tenantId,
      employeeId,
      data,
      currentUser.accessibleOrganizationIds,
    );

    return {
      message: "Employee assignment created successfully.",
      assignment,
    };
  });
}
