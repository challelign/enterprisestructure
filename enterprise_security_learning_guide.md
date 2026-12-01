# Enterprise Structure System - Security & Authorization Learning Guide

Welcome to the ultimate learning guide for the **Enterprise Structure System's Security & Authorization Architecture**. This document serves as a comprehensive reference manual for understanding the premium, military-grade security model implemented in your Next.js and Prisma enterprise application.

---

## Table of Contents
1. [Overview: What Did You Build?](#1-overview-what-did-you-build)
2. [The "Why": Why Did You Build It?](#2-the-why-why-did-you-build-it)
3. [Problem Solver: What Problems Does It Solve?](#3-problem-solver-what-problems-does-it-solve)
4. [Internal Mechanics: How Does It Work?](#4-internal-mechanics-how-does-it-work)
5. [The Scenario: When Should I Use It?](#5-the-scenario-when-should-i-use-it)
6. [Step-by-Step Workflow: What is the Workflow?](#6-step-by-step-workflow-what-is-the-workflow)
7. [The Counterfactual: What Would Happen If It Didn't Exist?](#7-the-counterfactual-what-would-happen-if-it-didnt-exist)
8. [Code Mechanics & Dynamic Logic (In Detail)](#8-code-mechanics--dynamic-logic-in-detail)
9. [Next Milestones (Step 28 and Beyond)](#9-next-milestones-step-28-and-beyond)

---

## 1. Overview: What Did You Build?

You have built a **Multi-Tenant, Hierarchical, Context-Aware Attribute-Based Access Control (ABAC) Security & Authorization System**. This is a production-ready infrastructure that matches the security requirements of banks, government agencies, and Fortune 500 enterprise platforms.

Rather than a simple "login page with roles," you built a layered system where identity, organizational context, inheritance hierarchies, runtime policy evaluation, and audit logging form a continuous defensive pipeline:

```mermaid
graph TD
    A[Client Request with JWT] --> B[Auth Guard / Authentication]
    B --> C[Authorization Context Builder]
    C --> D[Role Hierarchy Traversal]
    D --> E[Policy Engine Evaluation]
    E --> F[Permission Guards: requirePermission]
    F --> G[Safe Audit Logging]
    G --> H[Secure Business Logic Execution]
```

### Component Breakdown
*   **Multi-Tenant Database Core (`prisma/schema.prisma`)**: A strict schema supporting multiple tenants, recursive parent-child organization units (enabling infinite hierarchy levels), dynamic roles, actions, permissions, policies, sessions, and multi-factor authentication (MFA).
*   **Session & Token Management (`AuthService` & `JwtService`)**: Dynamic token pairs (15-min Access Tokens, 30-day Refresh Tokens) backed by hashed database sessions. Features support for device, browser, OS, and geo-IP tracking, along with "revoke session" and "revoke all devices" operations.
*   **Authorization Context Service (`AuthorizationContextService`)**: A service that compiles a user's identity, tenant, primary and secondary roles, assigned organizations, and resolved permission sets into a unified `CurrentUser` object.
*   **Role Hierarchy Service (`RoleHierarchyService`)**: An inheritance resolver that recursively traverses the role hierarchy to automatically inherit and resolve permissions and policy effects.
*   **Dynamic Policy Engine (`PolicyEngineService`)**: A rules evaluator that determines access using `ALLOW` and `DENY` effects, implementing the security standard that **"DENY always wins"**. It evaluates dynamic criteria (e.g., Organization ID, Region ID, Zone ID, Woreda ID, and Resource Owner ID).
*   **Permission Guards (`authorize.ts` & `permission-guard.ts`)**: Developer-friendly guards providing three levels of validation:
    1.  `requirePermission` (Single explicit rule)
    2.  `requireAnyPermission` (Logical OR)
    3.  `requireAllPermissions` (Logical AND)
*   **Robust Audit System (`Safe Audit Pattern`)**: Log structures tracking login outcomes, permission validations, role assignments, and policy applications, isolated within a try-catch pattern (`safeAudit`) to ensure audit write failures cannot crash key business transactions.

---

## 2. The "Why": Why Did You Build It?

In small-scale applications, security is flat. Users have simple roles like `admin` or `user`. In enterprise systems, this approach quickly breaks down:

### The Enterprise Realities
1.  **Strict Administrative Hierarchies**: In an organization (such as a Ministry of Agriculture), operations exist at multiple levels (Federal $\rightarrow$ Regional $\rightarrow$ Zonal $\rightarrow$ Woreda $\rightarrow$ Kebele). A user at the regional level should not edit federal data, and a woreda inspector must not view data from another woreda.
2.  **Context-Dependent Access**: A single employee often wears multiple hats. An employee might be a **Manager** in Branch A, but only an **Auditor** or **Guest** in Branch B. Access permissions must adapt depending on the organizational unit they are currently interacting with.
3.  **Governance & Compliance (SOC2, ISO 27001)**: Large organizations are subject to external audits. It is not enough to secure endpoints; you must maintain a complete, immutable audit trail documenting who attempted which action, on what resource, at what time, from what IP address, and whether it was approved or rejected.
4.  **Complex Policy Exceptions**: Enterprise operations frequently require rule overrides (e.g., *"Allow supervisors to update tags, but block them from doing so after 6:00 PM"* or *"Allow managers to view reports EXCEPT in the Western Region"*). Standard RBAC cannot handle these rules, requiring an Attribute-Based Access Control (ABAC) model.

---

## 3. Problem Solver: What Problems Does It Solve?

| The Problem | How Your System Solves It |
| :--- | :--- |
| **Tenant Data Leaks (Crosstalk)** | Every query and entity is partitioned by `tenantId`. Data remains isolated within a single database instance. |
| **Role and Permission Duplication** | **Role Hierarchy**: Defining a role hierarchy (e.g., `Manager` $\rightarrow$ `Supervisor` $\rightarrow$ `Inspector`) allows higher-level roles to inherit permissions from lower roles automatically. |
| **Static Role Bloat** | Instead of creating custom roles like `RegionalManager` or `ZonalInspector`, you built a ternary junction (`UserOrganizationRole`). The user's role is bound to a specific organization unit at runtime. |
| **Brute Force & Session Vulnerabilities** | Tracks active sessions, locks accounts after multiple failed login attempts, records device identifiers, and allows users to invalidate all active devices simultaneously. |
| **Exceptions and Overrides** | **Policy Engine with ALLOW/DENY**: A manager can inherit permissions from lower roles, but a specific `DENY` policy can override access for a specific resource or region. |
| **Fragile Audit Logging** | **Safe Audit Pattern**: Prevents database connection drops or audit database errors from blocking core operations like user logouts or token refreshes. |

---

## 4. Internal Mechanics: How Does It Work?

### 4.1 The Database Schema Architecture
Your `prisma/schema.prisma` defines several core tables that drive this authorization logic:

```
                  ┌──────────────┐
                  │    Tenant    │
                  └──────┬───────┘
                         │
         ┌───────────────┼───────────────┐
         │               │               │
         ▼               ▼               ▼
   ┌──────────┐    ┌──────────┐    ┌──────────┐
   │   User   │    │   Role   │    │Permission│
   └─────┬────┘    └─────┬────┘    └────┬─────┘
         │               │              │
         │   ┌───────────┴──────────┐   │
         │   │ RolePermission       │   │
         │   │ - Effect (ALLOW/DENY)│◄──┘
         │   │ - Conditions (JSON)  │
         │   └──────────┬───────────┘
         │              │
         ▼              ▼
   ┌────────────────────────────────┐
   │      UserOrganizationRole      │
   │  (Ternary: User + Org + Role)  │
   └───────────────┬────────────────┘
                   │
                   ▼
           ┌──────────────┐
           │ Organization │
           └──────────────┘
```

1.  **`UserOrganizationRole` (Ternary Junction)**:
    This table links a `User`, an `Organization` (which can represent a region, zone, branch, or department), and a `Role`.
    ```prisma
    model UserOrganizationRole {
      userId         String
      organizationId String
      roleId         String
      isPrimary      Boolean @default(false)
      // ...
      @@unique([userId, organizationId, roleId])
    }
    ```
2.  **`Role` with Self-Referencing Hierarchy**:
    Allows a role to point to a parent role through `inheritsFromId`, creating an inheritance chain.
    ```prisma
    model Role {
      id             String  @id @default(uuid())
      roleKey        String  @unique
      hierarchyLevel Int
      inheritsFromId String?
      inheritsFrom   Role?   @relation("RoleHierarchy", fields: [inheritsFromId], references: [id])
      // ...
    }
    ```
3.  **`RolePermission` with Policy Rules**:
    Determines whether a role is granted access (`ALLOW` or `DENY`) for a specific permission, and holds optional ABAC JSON rules inside `conditions`.
    ```prisma
    model RolePermission {
      roleId       String
      permissionId String
      effect       PermissionEffect @default(ALLOW) // ALLOW or DENY
      conditions   Json?                            // ABAC Rules
    }
    ```

---

### 4.2 The Role Hierarchy Resolver
When a user logs in, their permissions are not read as a flat list. The `RoleHierarchyService` recursively traverses the roles hierarchy to build a complete list of permissions:

```typescript
private async walkRole(roleId: string, permissions: Set<string>, visited: Set<string>) {
  if (visited.has(roleId)) return;
  visited.add(roleId);

  const role = await this.repo.findRoleWithPermissions(roleId);
  if (!role) return;

  // 1. Add current role's permissions
  for (const rp of role.permissions) {
    permissions.add(rp.permission.permissionKey);
  }

  // 2. Recursively add inherited role's permissions
  if (role.inheritsFromId) {
    await this.walkRole(role.inheritsFromId, permissions, visited);
  }
}
```

This ensures that if `Manager` inherits from `Supervisor`, which inherits from `Inspector`, assigning the `Manager` role automatically yields the permissions of all three roles.

---

### 4.3 The Dynamic Policy Engine
Once the permission grants (including their effects and condition JSONs) are resolved, they pass to the `PolicyEngineService` for evaluation. The engine applies two primary rules:
1.  **DENY Always Wins**: If any matching rule evaluates to `DENY` under the current context, access is blocked immediately.
2.  **Explicit ALLOW**: If no `DENY` applies, there must be at least one matching rule that evaluates to `ALLOW`.

```typescript
export class PolicyEngineService {
  evaluate(grants: PermissionGrant[], permissionKey: string, context?: PolicyContext): boolean {
    const matchingGrants = grants.filter(g => g.permissionKey === permissionKey);
    if (matchingGrants.length === 0) return false;

    // Rule 1: DENY always wins
    const hasDeny = matchingGrants.some(
      g => g.effect === "DENY" && this.evaluateConditions(g.conditions, context)
    );
    if (hasDeny) return false;

    // Rule 2: At least one ALLOW must match
    const hasAllow = matchingGrants.some(
      g => g.effect === "ALLOW" && this.evaluateConditions(g.conditions, context)
    );
    return hasAllow;
  }
}
```

#### The Attribute-Based Access Control (ABAC) Condition Evaluator
The engine processes context attributes to enforce location, ownership, or department-level rules:
```typescript
private evaluateConditions(conditions: unknown, context?: PolicyContext): boolean {
  if (!conditions) return true; // No conditions means standard RBAC grant
  const policy = conditions as Record<string, any>;

  // Check matching Organization ID
  if (policy.organizationId && policy.organizationId !== context?.organizationId) return false;
  // Check matching Region ID
  if (policy.regionId && policy.regionId !== context?.regionId) return false;
  // Check matching Zone ID
  if (policy.zoneId && policy.zoneId !== context?.zoneId) return false;
  // Check matching Woreda ID
  if (policy.woredaId && policy.woredaId !== context?.woredaId) return false;

  // Check Resource Ownership (e.g. Creator Only)
  if (policy.ownerOnly && context?.resourceOwnerId !== context?.userId) return false;

  return true;
}
```

---

### 4.4 The 3 Permission Guards
Developers can secure endpoints using the appropriate guard based on the requirement:

```mermaid
graph LR
    A[Guard Selection] --> B["requirePermission()"]
    A --> C["requireAnyPermission()"]
    A --> D["requireAllPermissions()"]
    
    B --> B1["Checks one specific permission key"]
    C --> C1["Checks if user has AT LEAST ONE permission (OR)"]
    D --> D1["Checks if user has EVERY listed permission (AND)"]
```

1.  **`requirePermission`** (Single permission)
    *   *Usage:* Securing simple, direct actions (e.g., viewing organizations).
    *   *Logic:* User must have the permission, or have a bypass role.
2.  **`requireAnyPermission`** (Logical OR)
    *   *Usage:* Standard index pages or dashboards that combine multiple roles (e.g., a dashboard page accessible to users who can *either* read tags *or* update tags).
    *   *Logic:* `.some()` permission matches.
3.  **`requireAllPermissions`** (Logical AND)
    *   *Usage:* Critical, complex actions (e.g., assigning a role to a user in an organization requires both `user.update` *and* `organization.update`).
    *   *Logic:* `.every()` permission matches.

> [!NOTE]
> **Bypass Roles**: All guards first check `hasBypassRole(currentUser)`. If the user has a bypass role (e.g., `Roles.SUPER_ADMIN`), the guard returns immediately and permits access, skipping subsequent checks.

---

## 5. The Scenario: When Should I Use It?

### Scenario A: Government Land & Crop Tracking (Regional Structure)
*   **Structure**: Ministry of Agriculture $\rightarrow$ Amhara Region $\rightarrow$ Bahir Dar Woreda.
*   **The User**: Abebe is an inspector stationed in Bahir Dar Woreda.
*   **Configuration**: Abebe is assigned `UserOrganizationRole` with:
    *   `organizationId`: "Bahir Dar Woreda Unit"
    *   `roleId`: "Woreda Inspector"
*   **Action**: Abebe tries to update a tag located in another district (e.g., Gondar).
*   **Evaluation**: The middleware extracts the user token and loads the context. The guard calls the Policy Engine, passing a context containing `woredaId: "Bahir-Dar"`. The policy for the tag check returns `false` because the tag's location does not match Abebe's woreda context. **Access Denied.**

### Scenario B: Sensitive Asset Deletion (Deny Always Wins Override)
*   **The User**: Sara is a Manager, which inherits from the Supervisor role.
*   **Configuration**:
    *   `Supervisor` has: `ALLOW tag.delete`
    *   A regional policy is configured: `DENY tag.delete` if `regionId === "West-Schenectady"`.
*   **Action**: Sara attempts to delete a tag located in the West-Schenectady region.
*   **Evaluation**: The Policy Engine gathers the grants. Sara has an inherited `ALLOW tag.delete`. However, the policy engine also finds a `DENY tag.delete` rule with condition `regionId === "West-Schenectady"`. Since the context region is West-Schenectady, the `DENY` evaluates to `true`. Because **DENY always wins**, Sara's deletion attempt is blocked.

---

## 6. Step-by-Step Request Workflow

The diagram below illustrates the path of a request sent to a protected route:

```
Client Header: [Authorization: Bearer <JWT>]
  │
  ▼
API Route / Controller
  │
  ▼
1. Authenticate Guard (auth-guard.ts)
   ├── Decrypts & verifies access token
   └── Retrieves userId
        │
        ▼
2. Build Context (authorization-context.service.ts)
   ├── Fetches user data & active organization roles
   ├── Calls Role Hierarchy Service to walk parent roles
   └── Returns a populated CurrentUser object
        │
        ▼
3. Authorize Handler (authorize.ts)
   ├── Checks if user roles include SUPER_ADMIN (Early Bypass)
   └── Forwards credentials to the Policy Engine (policy-engine.service.ts)
        │
        ▼
4. Policy Evaluation (policy-engine.service.ts)
   ├── Filters permissions by resource action (e.g., "tag.create")
   ├── Resolves ALLOW / DENY effects
   └── Checks context properties (ownerOnly, regionId, woredaId)
        │
        ▼
5. Validation Output
   ├── Approved: Proceeds to business database transaction
   └── Denied: Throws ForbiddenError
        │
        ▼
6. Safe Audit Logging (authorization-audit.service.ts)
   └── Logs metadata (IP, resource, action, granted status, timestamps)
```

---

## 7. What Would Happen If It Didn't Exist?

```
      CONSEQUENCES OF NOT HAVING AN ENTERPRISE SECURITY ARCHITECTURE
      
   ┌──────────────────────┐  ┌──────────────────────┐  ┌──────────────────────┐
   │    Security Risks    │  │  Developer Overhead  │  │ Performance Issues   │
   └──────────┬───────────┘  └──────────┬───────────┘  └──────────┬───────────┘
              │                         │                         │
              ├─ Data crosstalk         ├─ Ad-hoc if/else checks  ├─ Repeated DB queries
              ├─ Static role limits     ├─ Brittle, custom auth   ├─ Slow response times
              └─ Compliance failure     └─ High risk of bugs      └─ Scaling bottlenecks
```

### 1. Data Crosstalk and Breaches
Without tenant isolation and organizational scoping checks built into the core authorization context, developers would need to append `.where({ tenantId })` to every single database query. A single developer omission could expose one tenant's sensitive information to another.

### 2. High Developer Overhead and Bug Risk
Without centralized permission guards, developers would need to write custom authorization checks for every route:
```typescript
// WITHOUT YOUR SYSTEM: High risk of security bugs
if (user.role === 'admin' || (user.role === 'manager' && user.org === 'HQ')) { ... }
```
Using your system, this is reduced to a clean, declarative guard call:
```typescript
// WITH YOUR SYSTEM: Safe, declarative, and audited
await authorize(request, { permission: Permissions.TAG_CREATE });
```

### 3. Role Proliferation (Role Explosion)
If roles cannot inherit permissions, you would have to define a new, distinct role for every permutation of access rights:
*   `KebeleInspector`, `WoredaInspector`, `ZonalInspector`, `RegionalInspector`
*   `KebeleSupervisor`, `WoredaSupervisor`, `ZonalSupervisor`, `RegionalSupervisor`

This quickly leads to hundreds of hardcoded roles, making system administration and database updates unmanageable.

### 4. Poor Performance (Database Hammering)
Checking permissions sequentially on every page load would require querying the database for roles, then querying for permissions, then querying for parent roles, and so on. Your system resolves this by fetching user organization roles, building the authorization context, and returning the resolved profile in a single optimized database call.

### 5. Audit Trail Gaps
If auditing is not decoupled from core business logic, any database issues or network drops during audit log writes could crash the application, preventing users from logging in or performing actions. Without audit logs, the system would fail security and compliance requirements (e.g., SOC2, ISO).

---

## 8. Code Mechanics & Dynamic Logic (In Detail)

Let's look at how the code components interact. Below is a detailed sequence diagram showing the step-by-step resolution of a request:

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant AG as Auth Guard (auth-guard.ts)
    participant ACS as Auth Context Service
    participant RHS as Role Hierarchy Service
    participant PE as Policy Engine
    participant ASR as Audit Repository

    Client->>AG: GET /api/tags (Header: Bearer Token)
    activate AG
    AG->>AG: Verify Access Token Signature & Expiry
    AG->>ACS: build(userId)
    activate ACS
    ACS->>ACS: Fetch User + active UserOrganizationRoles
    loop For each Assigned Role
        ACS->>RHS: getPermissions(roleId)
        activate RHS
        Note over RHS: Recursively crawls role hierarchy<br/>via walkRole()
        RHS-->>ACS: Return resolved permissions
        deactivate RHS
        ACS->>RHS: getPermissionGrants(roleId)
        activate RHS
        Note over RHS: Resolves effects & JSON conditions<br/>via walkRoleGrants()
        RHS-->>ACS: Return PermissionGrants[]
        deactivate RHS
    end
    ACS-->>AG: Return CurrentUser Object
    deactivate ACS
    
    Note over AG: authorize(request, { permission: "tag.read" })
    AG->>PE: evaluate(grants, "tag.read", context)
    activate PE
    Note over PE: 1. Filters grants for "tag.read"<br/>2. Assesses DENY rules<br/>3. Evaluates JSON conditions
    PE-->>AG: Returns boolean (isAuthorized)
    deactivate PE
    
    alt isAuthorized is false
        AG-->>Client: Throw ForbiddenError (403)
    else isAuthorized is true
        AG->>ASR: safeAudit(Log Permission Check Approved)
        AG-->>Client: Resolve route handler (200 OK)
    end
    deactivate AG
```

---

## 9. Next Milestones (Step 28 and Beyond)

Currently, the security foundation is complete through **Step 27**. You have verified token verification, recursive role hierarchies, the Policy Engine, and the Safe Audit Pattern.

### The Next Phase: Step 28 — Organization Scope Authorization
The system can now determine if a user has a permission (e.g., `tag.read`). The next step is to restrict the *scope* of that permission based on the organizational hierarchy.

```
       ORGANIZATIONAL HIERARCHY SCOPING FLOW (STEP 28+)
       
           ┌─────────────────────────────────────────┐
           │   Federal HQ (Can view and edit all)    │
           └────────────────────┬────────────────────┘
                                │
           ┌────────────────────┴────────────────────┐
           │     Amhara Region (Can view region)     │
           └────────────────────┬────────────────────┘
                                │
           ┌────────────────────┴────────────────────┐
           │ Bahir Dar Woreda (Can view woreda only) │
           └─────────────────────────────────────────┘
```

1.  **Hierarchy Path Filtering (`hierarchyPath`)**:
    Organizations use a path-based tracking model (e.g., `/HQ/Amhara/Bahir-Dar`). The system can verify a user's location by performing a prefix match on the organization's path:
    ```sql
    -- Query matching the user's organization path prefix
    SELECT * FROM "Organization" 
    WHERE "hierarchyPath" LIKE '/HQ/Amhara/Bahir-Dar%';
    ```
2.  **Scope Types (`ScopeType` Enum)**:
    Implement rules mapping to the `ScopeType` defined in your database:
    *   `GLOBAL`: Access records across all organizations (reserved for system admins).
    *   `TENANT`: Access records across the entire tenant.
    *   `ORGANIZATION`: Access records within the user's assigned organization unit.
    *   `DESCENDANT`: Access records within the assigned organization unit and its child units (e.g., a regional manager can view records from all zones and woredas within their region).
    *   `SELF`: Access owned records only.

This architecture ensures your application remains secure, performant, and audit-compliant as it scales.
