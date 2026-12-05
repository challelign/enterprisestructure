import { OrganizationRepository } from "../repositories/organization.repository";

export class OrganizationHierarchyService {
  private repository = new OrganizationRepository();

  /**
   * Build hierarchy information for a new organization.
   *
   * Root organization:
   * /organizationId/
   * Level: 0
   *
   * Child organization:
   * /parentId/organizationId/
   * Level: parent level + 1
   * Calculates parent, path and level
   */
  async buildHierarchy(
    tenantId: string,
    organizationId: string,
    parentId?: string | null,
  ) {
    // Root organization
    if (!parentId) {
      return {
        parentId: null,
        hierarchyPath: `/${organizationId}/`,
        hierarchyLevel: 0,
      };
    }

    // Prevent an organization from being its own parent
    if (organizationId === parentId) {
      throw new Error("An organization cannot be its own parent.");
    }

    const parent = await this.repository.findById(tenantId, parentId);

    if (!parent) {
      throw new Error("Parent organization not found.");
    }

    if (!parent.isActive) {
      throw new Error(
        "Cannot create an organization under an inactive parent.",
      );
    }

    // Ensure parent path ends with a separator
    const parentPath = parent.hierarchyPath.endsWith("/")
      ? parent.hierarchyPath
      : `${parent.hierarchyPath}/`;

    return {
      parentId: parent.id,
      hierarchyPath: `${parentPath}${organizationId}/`,
      hierarchyLevel: parent.hierarchyLevel + 1,
    };
  }
  /**
   * Get an organization and its descendants.
   * Retrieves an organization and its children at every descendant level
   */
  async getOrganizationAndDescendants(
    tenantId: string,
    organizationId: string,
  ) {
    const organization = await this.repository.findById(
      tenantId,
      organizationId,
    );

    if (!organization || !organization.isActive) {
      throw new Error("Organization not found or inactive.");
    }

    const descendants = await this.repository.findDescendants(
      tenantId,
      organizationId,
    );

    return {
      organization,
      descendants,
    };
  }
}
