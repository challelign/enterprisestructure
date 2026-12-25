## STEP 28-Organization Scope Authorization.md

28.1 — First, understand what we are building
So far, we have built a system that can answer two questions:

Question 1: Who is the user?

Authentication answers this.

Example:
{
"userId": "user-001",
"email": "manager@moa.gov.et"
}

Question 2: What is the user allowed to do?

Authorization answers this.

Example:
{
"roles": ["manager"],
"permissions": [
"organization.read",
"tag.read",
"tag.create"
]
}

But we have one important question remaining.

Question 3: WHERE is the user allowed to perform these actions?

This is what Organization Scope Authorization solves.
A practical example
Imagine your government organizational structure:
Ministry of Agriculture

Amhara Region

Bahir Dar Zone

Bahir Dar Woreda

Zenzelima Woreda

Gondar Zone

Oromia Region

Suppose a user has:
Role: Zone Manager

Organization: Bahir Dar Zone

Permission: tag.read

Should this user read tags belonging to Gondar Zone?

No.

Even though the user has tag.read, the user should only access resources within their authorized organizational scope.

This is the difference between permission and organization scope.
Security layer Question
Authentication Who are you?
Authorization What can you do?
Organization scope Where can you do it?
Policy Engine Under what conditions can you do it?

28.2 — Review of your actual Prisma schema
Your schema already contains most of what we need.

I identified four important models.

1. Organization
   Your existing model:

model Organization {
id String @id @default(uuid())

          tenantId String
          tenant Tenant @relation(fields: [tenantId], references: [id])

          name String
          code String @unique

          // Hierarchy
          parentId String?

          parent Organization? @relation(
          "OrganizationHierarchy",
          fields: [parentId],
          references: [id]
          )

          children Organization[] @relation(
          "OrganizationHierarchy"
          )

          hierarchyPath String
          hierarchyLevel Int @default(0)

          organizationType OrganizationType

          isActive Boolean @default(true)
          isDeleted Boolean @default(false)

          // Other fields...

}

This is excellent for hierarchical organization management.

You already have:

- parentId: identifies the parent organization.
- children: identifies child organizations.
- hierarchyPath: stores the organization's position in the hierarchy.
- hierarchyLevel: identifies its depth.
- tenantId: separates organizations belonging to different tenants.
  We will reuse these fields. We do not need another Organization model.

2.  UserOrganizationRole
    This is especially important:

    model UserOrganizationRole {
    id String @id @default(uuid())

                tenantId String

        userId String
        user User @relation(fields: [userId], references: [id])

        organizationId String
        organization Organization @relation(
        fields: [organizationId],
        references: [id]
        )

        roleId String
        role Role @relation(fields: [roleId], references: [id])

        isPrimary Boolean @default(false)
        isActive Boolean @default(true)

        assignedAt DateTime @default(now())
        expiresAt DateTime?

        @@unique([userId, organizationId, roleId])

    }

This determines which organization and role are assigned to a user.

For example:
User Organization Role
User A Amhara Region Regional Manager
User B Bahir Dar Zone Zone Manager
User C Bahir Dar Woreda Inspector

One user can also have multiple organization-role assignments.

3.  UserClaim
    You also have: 3. UserClaim
    You also have:
    You also have:
    model UserClaim {
    id String @id @default(uuid())

    tenantId String

    userId String

    organizationId String?

    claimType String
    claimValue String

    isActive Boolean @default(true)

    expiresAt DateTime?

    }

This will be useful later for attribute-based authorization (ABAC).

For example, claims can represent additional user attributes such as regional assignments or other organizational restrictions.

We won't mix claims into the initial organization scope implementation without defining their semantics first.

4.  AuthorizationPolicy
    Your schema also contains:
    model AuthorizationPolicy {
    id String @id @default(uuid())

                        tenantId String

                name String
                policyKey String @unique

                resource String
                action String

                effect PermissionEffect

                priority Int @default(0)

                conditions Json?

                isActive Boolean @default(true)

            }

    28.3 — Architecture we are going to implement

        Here is our target workflow:

(![28.3 — Architecture we are going to implement](src/doc-image/image-2.png))

28.4 — Implementation roadmap
We will complete Step 28 in smaller steps.
Step Implementation Purpose
28.1 Organization scope concepts Understand the security requirement
28.2 Organization Repository Retrieve organization hierarchy
28.3 OrganizationHierarchyService Calculate parent/child relationships
28.4 OrganizationScopeService Calculate accessible organizations
28.5 Extend CurrentUser Include accessible organization IDs
28.6 Organization Scope Guard Protect individual organization access
28.7 Data Filtering Restrict database queries
28.8 Policy Engine Integration Combine permission and scope checks
28.9 Testing Test different roles and organizations

We'll use organization-level access with automatic descendant access.

That means a user assigned to an organization can access that organization and all active organizations underneath it.

Step 28.1 — Define the organization access rules
Let's establish the rules before writing code.

(![Step 28.1 — Define the organization access rules](![alt text](src/doc-image/image.png)))

2. Access rules
   Assignment scope Accessible organizations
   ORGANIZATION Assigned organization only
   DESCENDANT Assigned organization and all descendants
   TENANT All organizations in the tenant
   GLOBAL All organizations, subject to the super-admin system rules

Your Prisma schema already defines ScopeType with these values, and both Role and Permission have a scopeType field. We can reuse these instead of creating another scope model. Pasted text(1).txt
Pasted text(1).txt

Important: The user's organization assignment determines the starting point. The role and permission scopes determine how far access extends. We will make sure these rules work together without accidentally granting broader access.

3. What we will implement
   Our next components will be:

1. OrganizationRepository — retrieve organizations from Prisma.
1. OrganizationHierarchyService — find parent and descendant organizations.
1. OrganizationScopeService — calculate which organizations a user can access.
1. Update AuthorizationContextService — include accessible organization IDs in the current user context.
1. OrganizationScopeGuard — verify access to a requested organization.

Before Step 28.2
current AuthRepository and AuthorizationContextService files.

Step 28.2 — Create OrganizationRepository

1. What are we building?
   The OrganizationRepository will handle database queries related to organization hierarchy.

For this step, it needs only two responsibilities:

1. Find an organization by its ID within a tenant.
2. Find all descendants of an organization within the same tenant.
   We'll use a separate repository rather than adding organization queries to AuthRepository. This keeps authentication queries and organization queries organized.

# 2. Create the file

Create:
src/
└── modules/ └── organization/ └── repositories/ └── organization.repository.ts

3. Complete code

import { prisma } from "@/core/database/prisma";

export class OrganizationRepository {
/\*\*

- Find one organization belonging to a specific tenant.
  \*/
  async findById(tenantId: string, organizationId: string) {
  return prisma.organization.findFirst({
  where: {
  id: organizationId,
  tenantId,
  isDeleted: false,
  },
  });
  }

/\*\*

- Find all active descendants of an organization.
-
- hierarchyPath includes the organization's own ID.
- Example:
- Parent: /ministry-id/region-id/zone-id/
- Child: /ministry-id/region-id/zone-id/woreda-id/
  \*/
  async findDescendants(tenantId: string, organizationId: string) {
  const organization = await this.findById(tenantId, organizationId);

  if (!organization) {
  return [];
  }

  return prisma.organization.findMany({
  where: {
  tenantId,
  isDeleted: false,
  isActive: true,
  id: {
  not: organizationId,
  },
  hierarchyPath: {
  startsWith: organization.hierarchyPath,
  },
  },
  orderBy: {
  hierarchyLevel: "asc",
  },
  });

}
}

4. Understand the important query
   This is the key part:
   hierarchyPath: {
   startsWith: organization.hierarchyPath,
   }

Suppose the assigned organization has this path:
/ministry-id/region-id/zone-id/

The query finds organizations whose paths begin with that value:
/ministry-id/region-id/zone-id/woreda-1-id/
/ministry-id/region-id/zone-id/woreda-2-id/
/ministry-id/region-id/zone-id/woreda-1-id/kebele-id/

It won't match another zone:
/ministry-id/region-id/gondar-zone-id/

We exclude the assigned organization itself using id: { not: organizationId }, because this method returns descendants only.

Important: This implementation assumes every hierarchyPath includes its own ID and ends with /. We will maintain that convention when creating or moving organizations.

Important: This implementation assumes every hierarchyPath includes its own ID and ends with /. We will maintain that convention when creating or moving organizations.

What comes next?
Step 28.3 — OrganizationHierarchyService

We'll build the service that combines the repository methods and calculates the complete organization hierarchy.

Step 28.3 — OrganizationHierarchyService
Next, we'll create the service responsible for understanding and managing the organization hierarchy.

It will handle:

1. Finding an organization and its parent.
2. Retrieving all descendants of an organization.
3. Building the correct hierarchyPath.
4. Calculating hierarchyLevel.
5. Preparing for hierarchy updates when an organization moves.

Goal: Build and validate the hierarchical relationship between organizations.

For example, when creating a new organization:
![alt text](<src/doc-image/Step 28.3 — OrganizationHierarchyService.png>)

Each organization needs two automatically calculated values:

- hierarchyPath: identifies its complete position in the hierarchy.
- hierarchyLevel: identifies its depth.

1. Create the service file
   Create:

src/modules/organization/services/organization-hierarchy.service.ts

2. Add the following code

import { OrganizationRepository } from "../repositories/organization.repository";

export class OrganizationHierarchyService {
private repository = new OrganizationRepository();

/\*\*

- Build hierarchy information for a new organization.
-
- Root organization:
- /organizationId/
- Level: 0
-
- Child organization:
- /parentId/organizationId/
- Level: parent level + 1
  \*/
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

  // Find the parent organization
  const parent = await this.repository.findById(
  tenantId,
  parentId,
  );

  if (!parent) {
  throw new Error("Parent organization not found.");
  }

  // Parent must be active
  if (!parent.isActive) {
  throw new Error("Cannot create an organization under an inactive parent.");
  }

  // Build hierarchy path and level
  return {
  parentId: parent.id,
  hierarchyPath: `${parent.hierarchyPath}${organizationId}/`,
  hierarchyLevel: parent.hierarchyLevel + 1,
  };

}

/\*\*

- Get an organization and its descendants.
  \*/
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

3. Understand how buildHierarchy() works
   Suppose you create a new Woreda under Bahir Dar Zone.

The parent organization already has:
{
id: "org_003",
hierarchyPath: "/org_001/org_002/org_003/",
hierarchyLevel: 2
}

You call:
const hierarchy = await organizationHierarchyService.buildHierarchy(
tenantId,
"org_004",
"org_003",
);

The result will be:
{
parentId: "org_003",
hierarchyPath: "/org_001/org_002/org_003/org_004/",
hierarchyLevel: 3
}

Notice that the service calculates the path and level automatically. You don't need to calculate them manually when creating an organization.

4. Why are we using this design?
   Method-----------------------------> Responsibility
   buildHierarchy() -------------->Calculates parent, path and level
   getOrganizationAndDescendants()-----------> Retrieves an organization and its children at every descendant level

We are keeping hierarchy logic separate from database operations. The repository handles database queries; the service handles business rules.

Important: This is the initial hierarchy service. Moving an existing organization and recalculating all descendant paths will be handled separately before we allow organization moves.

Step 28.4 — OrganizationScopeService.
In this step, we'll determine which organizations a user can access based on their organization assignments.

1. Understand the access rule
   We agreed on this rule:

When a user is assigned to an organization, they can access that organization and all its descendants.

For example, if a user is assigned to Bahir Dar Zone:
Bahir Dar Zone ---->Accessible

      Bahir Dar Woreda---->Accessible

      Other Woreda---->Accessible

      Another descendant---->Accessible

Another Zone ---->Not accessible

The service will calculate this automatically.

2. Create the service file
   Create:

src/modules/organization/services/organization-scope.service.ts

3. Add the code

import { OrganizationRepository } from "../repositories/organization.repository";

export class OrganizationScopeService {
private repository = new OrganizationRepository();

/\*\*

- Resolve all organizations accessible to a user.
-
- An organization assignment grants access to:
- 1.  The assigned organization itself.
- 2.  All active descendants of that organization.
      \*/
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

4. Understand the important parts
   A. Remove duplicate assignments
   const uniqueAssignments = [...new Set(assignedOrganizationIds)];

A user might have multiple roles in the same organization. We only need to calculate its accessible organizations once.

B. Validate the assigned organization
const organization = await this.repository.findById(
tenantId,
organizationId,
);

This ensures that the organization belongs to the user's tenant and has not been deleted.

We also check isActive before granting access.

C. Include the assigned organization
accessibleOrganizationIds.add(organization.id);

The user must have access to the organization they were assigned to, not just its descendants.

D. Include descendants
const descendants = await this.repository.findDescendants(
tenantId,
organizationId,
);

This uses the hierarchyPath implementation from Step 28.2.

E. Prevent duplicate results

The Set ensures that if multiple assignments lead to the same descendant, its ID appears only once. 5. Example usage
Suppose the user's assignments are:
const assignedOrganizationIds = [
"org_003", // Bahir Dar Zone
"org_005", // Another assigned organization
];

You can use the service like this:
import { OrganizationScopeService } from
"@/modules/organization/services/organization-scope.service";

const organizationScopeService = new OrganizationScopeService();

const accessibleOrganizationIds =
await organizationScopeService.getAccessibleOrganizationIds(
tenantId,
assignedOrganizationIds,
);

console.log(accessibleOrganizationIds);

The result contains the IDs of the assigned organizations and their active descendants, without duplicates.

Important: Our current authorization context only filters assignments using isActive. Later, we'll also account for expired assignments (expiresAt), inactive roles, and inactive organizations when integrating the scope service

Step 28.5 — Extend AuthorizationContextService

Let's connect the OrganizationScopeService to your existing AuthorizationContextService.

This is an important step because, until now, your authorization context knows which organizations a user is assigned to, but it does not yet know all the organizations that user can access.

1. Understand what we're changing
   Previously, your authorization context returned:
   {
   userId,
   tenantId,
   email,
   profile,
   roles,
   organizations,
   permissions,
   permissionGrants
   }

We're adding:
accessibleOrganizationIds

The difference is:
Property --------------> Meaning
organizations --------------> Organizations directly assigned to the user
accessibleOrganizationIds -------------->Assigned organizations plus all their active descendants

We'll preserve organizations so existing code that uses it won't unexpectedly break.

2. Update AuthorizationContextService
   Open:

src/modules/auth/services/authorization-context.service.ts

Replace its existing code with:

import { AuthRepository } from "@/modules/auth/repositories/auth.repository";
import { OrganizationScopeService } from "@/modules/organization/services/organization-scope.service";
import { RoleHierarchyService } from "./role-hierarchy.service";

export class AuthorizationContextService {
private repo = new AuthRepository();
private hierarchyService = new RoleHierarchyService();
private organizationScopeService = new OrganizationScopeService();

async build(userId: string) {
const user = await this.repo.findUserForAuthorization(userId);

    if (!user) {
      return null;
    }

    // 1. Get the user's assigned roles
    const roles = [
      ...new Set(user.organizationRoles.map((x) => x.role.roleKey)),
    ];

    // 2. Get directly assigned organization IDs
    const organizations = [
      ...new Set(user.organizationRoles.map((x) => x.organizationId)),
    ];

    // 3. Resolve all organizations the user can access
    const accessibleOrganizationIds =
      await this.organizationScopeService.getAccessibleOrganizationIds(
        user.tenantId,
        organizations,
      );

    // 4. Collect permissions and permission grants
    const permissionSet = new Set<string>();
    const permissionGrants = [];

    for (const orgRole of user.organizationRoles) {
      const inheritedPermissions =
        await this.hierarchyService.getPermissions(orgRole.roleId);

      inheritedPermissions.forEach((permission) =>
        permissionSet.add(permission),
      );

      const grants =
        await this.hierarchyService.getPermissionGrants(orgRole.roleId);

      permissionGrants.push(...grants);
    }

    const permissions = [...permissionSet];

    // 5. Return the complete authorization context
    return {
      userId: user.id,
      tenantId: user.tenantId,
      email: user.email,
      profile: user.profile,
      roles,
      organizations,
      accessibleOrganizationIds,
      permissions,
      permissionGrants,
    };

}
}

3. Understand the new integration
   This is the main addition:

const accessibleOrganizationIds =
await this.organizationScopeService.getAccessibleOrganizationIds(
user.tenantId,
organizations,
);

Here's what happens:

1. AuthRepository retrieves the user and organization assignments.
2. AuthorizationContextService extracts the assigned organization IDs.
3. OrganizationScopeService finds each assigned organization and its descendants.
4. The resulting IDs are included in the authorization context.
5. Example result
   Suppose a user has one assignment:
   organizations: ["org_003"]
   That organization is Bahir Dar Zone, and it has two active descendant organizations.

The context will contain:
{
organizations: ["org_003"],

accessibleOrganizationIds: [
"org_003",
"org_004",
"org_005"
]
}

The user is directly assigned to one organization but can access three.
Step 28.6 — Organization Scope Guard.
Next: Step 28.6 — Organization Scope Guard. This will allow protected API routes to check whether a requested organization belongs to the authenticated user's accessible organization IDs.

The purpose of this guard is to ensure that an authenticated user can only access an organization included in their accessibleOrganizationIds.

1. Understand the rule
   Suppose the authorization context contains:
   {
   userId: "user_001",
   tenantId: "tenant_001",
   organizations: ["org_003"],
   accessibleOrganizationIds: [
   "org_003",
   "org_004",
   "org_005"
   ]
   }

If the user requests data belonging to:

- org_003: allow.
- org_004: allow.
- org_005: allow.
- org_006: deny.
  The guard will check the requested organization against the user's accessible organization IDs.

2. What we're going to build
   We'll create a reusable guard with this responsibility:
   requireOrganizationScope(currentUser, organizationId);
   requireOrganizationScope(currentUser, organizationId);

It will:

1. Check that an organization ID was provided.
2. Check whether the user has access to that organization.
3. Reject unauthorized access.
4. What we are adding

Step 28.6 — Organization Scope Guard

1. What we are adding
   We'll create a reusable guard:
   requireOrganizationScope(currentUser, organizationId);
   It checks whether the requested organization is included in:
   currentUser.accessibleOrganizationIds
   If not, it rejects the request.
2. Create the guard
   Create:

src/core/authorization/organization-scope-guard.ts

import { ForbiddenError } from "@/core/errors/forbidden-error";

type OrganizationScopedUser = {
accessibleOrganizationIds: string[];
};

export function requireOrganizationScope(
currentUser: OrganizationScopedUser,
organizationId: string,
): void {
if (!organizationId) {
throw new ForbiddenError("Organization ID is required.");
}

const hasAccess =
currentUser.accessibleOrganizationIds.includes(organizationId);

if (!hasAccess) {
throw new ForbiddenError(
"You do not have access to this organization.",
);
}
}

Why ForbiddenError?

- 401 Unauthorized: The user is not authenticated.
- 403 Forbidden: The user is authenticated but lacks permission or organization access.

3. Extend your existing authorize() helper
   We can add an optional organizationId parameter to your existing helper.

Update the file containing authorize():

4. Example API route usage
   Suppose you have an API endpoint that retrieves employees belonging to an organization.
   import { NextRequest, NextResponse } from "next/server";

import { authorize } from "@/core/auth/authorize";

export async function GET(request: NextRequest) {
try {
const organizationId = request.nextUrl.searchParams.get(
"organizationId",
);

    if (!organizationId) {
      return NextResponse.json(
        { message: "Organization ID is required." },
        { status: 400 },
      );
    }

    const currentUser = await authorize(request, {
      permission: "employee.read",
      organizationId,
    });

    return NextResponse.json({
      message: "Access granted.",
      userId: currentUser.userId,
      organizationId,
    });

} catch (error) {
// Use your existing centralized error handler here.
throw error;
}
}

28.7 — Organization-Level Data Filtering

we'll ensure that database queries only return records belonging to organizations the authenticated user can access.

We'll cover:

1. Filtering records by tenantId.
2. Filtering records by accessibleOrganizationIds.
3. Preventing cross-tenant data access.
4. Creating reusable organization-scoped query conditions.
5. Integrating the filtering approach with Prisma.

The schema has an important distinction:

- Organization defines the organizational hierarchy.
- UserOrganizationRole defines which organizations a user is assigned to.
- tenantId provides tenant isolation.
- hierarchyPath and hierarchyLevel support descendant access.

Step 28.7 — Organization-Level Data Filtering

1. Our filtering rule
   Every organization-scoped business query must satisfy:
1. The record belongs to the authenticated user's tenant.
1. The record belongs to an organization in accessibleOrganizationIds.
1. The record itself is not deleted, where the model supports soft deletion.

# Authenticated user

tenantId: tenant_001
accessibleOrganizationIds: org_003, org_004, org_005

# Database filtering

Tenant matches ----------> Required
Organization is accessible ---------->Required
Record is not deleted ---------->When supported
