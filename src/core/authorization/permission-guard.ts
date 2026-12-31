import { CurrentUser } from "@/core/auth/types/current-user";
import { ForbiddenError } from "@/core/errors/forbidden-error";
import { PolicyEngineService } from "@/modules/authorization/services/policy-engine.service";
import { PolicyContext } from "@/modules/authorization/types/policy-context";
import { Roles } from "./roles.constants";

const policyEngine = new PolicyEngineService();

function hasBypassRole(currentUser: CurrentUser): boolean {
  return currentUser.roles.includes(Roles.SUPER_ADMIN);
}

export async function hasPermission(
  currentUser: CurrentUser,
  permission: string,
  context?: PolicyContext,
): Promise<boolean> {
  const policyContext: PolicyContext = {
    ...context,
    userId: currentUser.userId,
    tenantId: currentUser.tenantId,
    accessibleOrganizationIds: currentUser.accessibleOrganizationIds,
  };

  // Explicit DENY blocks everyone, including super_admin.
  const hasDeny = await policyEngine.hasApplicableDeny(
    currentUser.permissionGrants,
    permission,
    policyContext,
  );

  if (hasDeny) {
    return false;
  }

  // Only super_admin bypasses missing ALLOW permissions.
  if (hasBypassRole(currentUser)) {
    return true;
  }

  // Other users require an applicable ALLOW.
  return policyEngine.evaluate(
    currentUser.permissionGrants,
    permission,
    policyContext,
  );
}

export async function requirePermission(
  currentUser: CurrentUser,
  permission: string,
  context?: PolicyContext,
): Promise<void> {
  if (!(await hasPermission(currentUser, permission, context))) {
    throw new ForbiddenError(`Missing permission: ${permission}`);
  }
}

export async function requireAnyPermission(
  currentUser: CurrentUser,
  permissions: string[],
  context?: PolicyContext,
): Promise<void> {
  const results = await Promise.all(
    permissions.map((permission) =>
      hasPermission(currentUser, permission, context),
    ),
  );

  if (!results.some(Boolean)) {
    throw new ForbiddenError("Missing required permissions");
  }
}

export async function requireAllPermissions(
  currentUser: CurrentUser,
  permissions: string[],
  context?: PolicyContext,
): Promise<void> {
  const results = await Promise.all(
    permissions.map((permission) =>
      hasPermission(currentUser, permission, context),
    ),
  );

  if (!results.every(Boolean)) {
    throw new ForbiddenError("Missing required permissions");
  }
}
