import { ForbiddenError } from "@/core/errors/forbidden-error";
import { CurrentUser } from "../auth/types/current-user";

export function requireOrganizationScope(
  currentUser: CurrentUser,
  organizationId: string,
): void {
  if (!organizationId) {
    throw new ForbiddenError("Organization ID is required.");
  }

  const hasAccess =
    currentUser.accessibleOrganizationIds.includes(organizationId);

  if (!hasAccess) {
    throw new ForbiddenError("You do not have access to this organization.");
  }
}
