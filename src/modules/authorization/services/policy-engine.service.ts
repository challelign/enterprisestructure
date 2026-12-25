
import { PermissionGrant } from "../types/permission-grant";
import { PolicyContext } from "../types/policy-context";

export class PolicyEngineService {
  hasApplicableDeny(
    grants: PermissionGrant[],
    permissionKey: string,
    context?: PolicyContext,
  ): boolean {
    return grants.some(
      (grant) =>
        grant.permissionKey === permissionKey &&
        grant.effect === "DENY" &&
        this.evaluateConditions(grant.conditions, context),
    );
  }

  evaluate(
    grants: PermissionGrant[],
    permissionKey: string,
    context?: PolicyContext,
  ): boolean {
    // An applicable DENY always overrides every ALLOW.
    if (this.hasApplicableDeny(grants, permissionKey, context)) {
      return false;
    }

    // At least one applicable ALLOW is required.
    return grants.some(
      (grant) =>
        grant.permissionKey === permissionKey &&
        grant.effect === "ALLOW" &&
        this.evaluateConditions(grant.conditions, context),
    );
  }

  private evaluateConditions(
    conditions: unknown,
    context?: PolicyContext,
  ): boolean {
    if (!conditions) {
      return true;
    }

    const policy = conditions as Record<string, any>;

    if (
      policy.organizationId &&
      policy.organizationId !== context?.organizationId
    ) {
      return false;
    }

    if (policy.regionId && policy.regionId !== context?.regionId) {
      return false;
    }

    if (policy.zoneId && policy.zoneId !== context?.zoneId) {
      return false;
    }

    if (policy.woredaId && policy.woredaId !== context?.woredaId) {
      return false;
    }

    if (
      policy.ownerOnly &&
      context?.resourceOwnerId !== context?.userId
    ) {
      return false;
    }

    return true;
  }
}
