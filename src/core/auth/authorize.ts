import { NextRequest } from "next/server";
import { authenticate } from "./auth-guard";

import {
  requirePermission,
  requireAnyPermission,
  requireAllPermissions,
} from "@/core/authorization/permission-guard";

import { requireOrganizationScope } from "@/core/authorization/organization-scope-guard";
import { ForbiddenError } from "@/core/errors/forbidden-error";
import { PolicyContext } from "@/modules/authorization/types/policy-context";

export async function authorize(
  request: NextRequest,
  options: {
    permission?: string;
    anyPermissions?: string[];
    allPermissions?: string[];
    organizationId?: string;
    requireOrganization?: boolean;
  },
) {
  const currentUser = await authenticate(request);

  // Reject organization-specific operations without a target organization.
  if (options.requireOrganization && !options.organizationId) {
    throw new ForbiddenError("Organization ID is required.");
  }

  const policyContext: PolicyContext = {
    userId: currentUser.userId,
    tenantId: currentUser.tenantId,
    accessibleOrganizationIds: currentUser.accessibleOrganizationIds,
    organizationId: options.organizationId,
    requireOrganization: options.requireOrganization ?? false,
  };

  const hasPermissionRequirement = Boolean(
    options.permission ||
    options.anyPermissions?.length ||
    options.allPermissions?.length,
  );

  if (options.permission) {
    await requirePermission(currentUser, options.permission, policyContext);
  }

  if (options.anyPermissions?.length) {
    await requireAnyPermission(
      currentUser,
      options.anyPermissions,
      policyContext,
    );
  }

  if (options.allPermissions?.length) {
    await requireAllPermissions(
      currentUser,
      options.allPermissions,
      policyContext,
    );
  }

  // Retain the legacy organization guard for routes without permission checks.
  if (options.organizationId && !hasPermissionRequirement) {
    requireOrganizationScope(currentUser, options.organizationId);
  }

  return currentUser;
}
