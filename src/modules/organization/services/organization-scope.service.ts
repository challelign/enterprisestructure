import { OrganizationRepository } from "../repositories/organization.repository";

export class OrganizationScopeService {
  private repository = new OrganizationRepository();

  /**
   * Resolve all organizations accessible to a user.
   *
   * An organization assignment grants access to:
   * 1. The assigned organization itself.
   * 2. All active descendants of that organization.
   */
  async getAccessibleOrganizationIds(
    tenantId: string,
    assignedOrganizationIds: string[],
  ): Promise<string[]> {
    const accessibleOrganizationIds = new Set<string>();

    // Remove duplicate assignments
    const uniqueAssignments = [...new Set(assignedOrganizationIds)];

    for (const organizationId of uniqueAssignments) {
      // Find the assigned organization within this tenant
      const organization = await this.repository.findById(
        tenantId,
        organizationId,
      );

      // Ignore missing or inactive organizations
      if (!organization || !organization.isActive) {
        continue;
      }

      // Include the assigned organization itself
      accessibleOrganizationIds.add(organization.id);

      // Find all active descendants
      const descendants = await this.repository.findDescendants(
        tenantId,
        organizationId,
      );

      // Include descendant organization IDs
      for (const descendant of descendants) {
        accessibleOrganizationIds.add(descendant.id);
      }
    }

    return [...accessibleOrganizationIds];
  }
}
