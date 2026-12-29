import { NextRequest } from "next/server";
import { apiHandler } from "@/shared/utils/api-handler";
import { authorize } from "@/core/auth/authorize";
import { Permissions } from "@/core/authorization/permission.constants";
import { AuditService } from "@/modules/audit/services/audit.service";
import { NotFoundError } from "@/core/errors/not-found-error";

const auditService = new AuditService();

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiHandler(async () => {
    const currentUser = await authorize(request, {
      permission: Permissions.AUDIT_READ,
    });

    const { id } = await params;

    const audit = await auditService.getById(id, currentUser.tenantId);

    if (!audit) {
      throw new NotFoundError("Audit record not found.");
    }

    return {
      message: "Audit record retrieved successfully.",
      audit,
    };
  });
}
