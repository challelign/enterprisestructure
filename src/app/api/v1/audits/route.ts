import { NextRequest } from "next/server";

import { apiHandler } from "@/shared/utils/api-handler";
import { authorize } from "@/core/auth/authorize";
import { Permissions } from "@/core/authorization/permission.constants";

import { AuditService } from "@/modules/audit/services/audit.service";
import { AuditSearchSchema } from "@/modules/audit/dto/audit-search.dto";

const auditService = new AuditService();

/**
 * GET /api/v1/audits
 *
 * Retrieve tenant-scoped audit records.
 * Requires audit.read permission.
 */
export async function GET(request: NextRequest) {
  return apiHandler(async () => {
    const currentUser = await authorize(request, {
      permission: Permissions.AUDIT_READ,
    });

    const searchParams = Object.fromEntries(
      request.nextUrl.searchParams.entries(),
    );

    const filters = AuditSearchSchema.parse(searchParams);

    const result = await auditService.getAll(currentUser.tenantId, filters);

    return {
      message: "Audit records retrieved successfully.",
      ...result,
    };
  });
}
