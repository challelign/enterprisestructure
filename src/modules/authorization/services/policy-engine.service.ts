import { OrganizationType, ScopeType } from "@/generated/prisma/enums";
import { OrganizationRepository } from "@/modules/organization/repositories/organization.repository";
import { PermissionGrant } from "../types/permission-grant";
import { PolicyContext } from "../types/policy-context";

export class PolicyEngineService {
  private organizationRepository = new OrganizationRepository();

  async hasApplicableDeny(
    grants: PermissionGrant[],
    permissionKey: string,
    context?: PolicyContext,
  ): Promise<boolean> {
    for (const grant of grants) {
      if (grant.permissionKey !== permissionKey || grant.effect !== "DENY") {
        continue;
      }

      if (await this.isGrantApplicable(grant, context)) {
        return true;
      }
    }

    return false;
  }

  async evaluate(
    grants: PermissionGrant[],
    permissionKey: string,
    context?: PolicyContext,
  ): Promise<boolean> {
    if (await this.hasApplicableDeny(grants, permissionKey, context)) {
      return false;
    }

    for (const grant of grants) {
      if (grant.permissionKey !== permissionKey || grant.effect !== "ALLOW") {
        continue;
      }

      if (await this.isGrantApplicable(grant, context)) {
        return true;
      }
    }

    return false;
  }

  private async isGrantApplicable(
    grant: PermissionGrant,
    context?: PolicyContext,
  ): Promise<boolean> {
    if (!context?.tenantId || !context.userId) {
      return false;
    }

    if (!(await this.matchesScope(grant, context))) {
      return false;
    }

    return this.evaluateConditions(grant.conditions, context);
  }

  private async matchesScope(
    grant: PermissionGrant,
    context: PolicyContext,
  ): Promise<boolean> {
    const targetOrganizationId = context.organizationId;

    // Organization-specific operations must have a target organization.
    if (context.requireOrganization && !targetOrganizationId) {
      return false;
    }

    switch (grant.permissionScopeType) {
      case ScopeType.GLOBAL:
      case ScopeType.TENANT: {
        if (!targetOrganizationId) {
          return true;
        }

        const target = await this.organizationRepository.findById(
          context.tenantId,
          targetOrganizationId,
        );

        return !!target && target.isActive;
      }

      case ScopeType.SELF: {
        if (targetOrganizationId) {
          const target = await this.organizationRepository.findById(
            context.tenantId,
            targetOrganizationId,
          );

          if (!target || !target.isActive) {
            return false;
          }
        }

        return context.resourceOwnerId === context.userId;
      }

      case ScopeType.ORGANIZATION:
      case ScopeType.DESCENDANT:
      case ScopeType.DEPARTMENT: {
        if (!targetOrganizationId) {
          return false;
        }

        if (
          !context.accessibleOrganizationIds.includes(
            grant.assignmentOrganizationId,
          )
        ) {
          return false;
        }

        const [assignment, target] = await Promise.all([
          this.organizationRepository.findById(
            context.tenantId,
            grant.assignmentOrganizationId,
          ),
          this.organizationRepository.findById(
            context.tenantId,
            targetOrganizationId,
          ),
        ]);

        if (
          !assignment ||
          !assignment.isActive ||
          !target ||
          !target.isActive
        ) {
          return false;
        }

        if (grant.permissionScopeType === ScopeType.ORGANIZATION) {
          return target.id === assignment.id;
        }

        const isWithinAssignmentHierarchy =
          target.id === assignment.id ||
          target.hierarchyPath.startsWith(assignment.hierarchyPath);

        if (!isWithinAssignmentHierarchy) {
          return false;
        }

        if (grant.permissionScopeType === ScopeType.DEPARTMENT) {
          return target.organizationType === OrganizationType.DEPARTMENT;
        }

        return true;
      }

      default:
        return false;
    }
  }

  private evaluateConditions(
    conditions: unknown,
    context: PolicyContext,
  ): boolean {
    if (conditions == null) {
      return true;
    }

    if (typeof conditions !== "object" || Array.isArray(conditions)) {
      return false;
    }

    const policy = conditions as Record<string, unknown>;

    if (
      policy.organizationId !== undefined &&
      policy.organizationId !== context.organizationId
    ) {
      return false;
    }

    if (policy.regionId !== undefined && policy.regionId !== context.regionId) {
      return false;
    }

    if (policy.zoneId !== undefined && policy.zoneId !== context.zoneId) {
      return false;
    }

    if (policy.woredaId !== undefined && policy.woredaId !== context.woredaId) {
      return false;
    }

    if (
      policy.ownerOnly === true &&
      context.resourceOwnerId !== context.userId
    ) {
      return false;
    }

    return true;
  }
}
