import { NextRequest } from "next/server";

import { apiHandler } from "@/shared/utils/api-handler";
import { authorize } from "@/core/auth/authorize";
import { Permissions } from "@/core/authorization/permission.constants";

import { EmployeeAssignmentService } from "@/modules/employee-assignment/services/employee-assignment.service";

import {
  createEmployeeAssignmentSchema,
  endEmployeeAssignmentSchema,
} from "@/modules/employee-assignment/validators/employee-assignment.schema";

const assignmentService = new EmployeeAssignmentService();

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

/**
 * PATCH /api/v1/employee-assignments/:id
 *
 * {
  "organizationId": "NEW_ORGANIZATION_UUID",
  "positionId": "NEW_POSITION_UUID",
  "startDate": "2026-12-10",
  "isPrimary": true
}
 * Transfer an employee to a new primary assignment.
 */
export async function PATCH(request: NextRequest, context: RouteContext) {
  return apiHandler(async () => {
    const currentUser = await authorize(request, {
      permission: Permissions.EMPLOYEE_ASSIGNMENT_UPDATE,
    });

    const { id: assignmentId } = await context.params;

    const body = await request.json();

    const data = createEmployeeAssignmentSchema.parse(body);

    const assignment = await assignmentService.transferAssignmentById(
      currentUser.tenantId,
      assignmentId,
      data,
      currentUser.accessibleOrganizationIds,
    );

    return {
      message: "Employee transferred successfully.",
      assignment,
    };
  });
}

/**
 * DELETE /api/v1/employee-assignments/:id
 *
 * End an active assignment without deleting its history.
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  return apiHandler(async () => {
    const currentUser = await authorize(request, {
      permission: Permissions.EMPLOYEE_ASSIGNMENT_END,
    });

    const { id: assignmentId } = await context.params;

    const body = await request.json();

    const data = endEmployeeAssignmentSchema.parse(body);

    const assignment = await assignmentService.endAssignment(
      currentUser.tenantId,
      assignmentId,
      data,
      currentUser.accessibleOrganizationIds,
    );

    return {
      message: "Employee assignment ended successfully.",
      assignment,
    };
  });
}
