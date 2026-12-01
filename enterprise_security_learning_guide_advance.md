# Advanced Enterprise Structure System - Security & Authorization Reference Manual

This document provides a highly detailed architectural blueprint, code review, and learning manual for the **Enterprise Structure System**. It serves as an authoritative guide on how identity, organizational contexts, hierarchical roles, attribute-based policy engines, and audit logs are resolved at runtime.

---

## 1. Core Architectural Paradigms (Design Patterns)

Your security architecture avoids ad-hoc validation in favor of five core design patterns:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        ARCHITECTURAL LAYER FLOW                        │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
    ┌───────────────────────────────┼───────────────────────────────┐
    │                               │                               │
    ▼                               ▼                               ▼
┌──────────────────────┐        ┌──────────────────────┐        ┌──────────────────────┐
│  Repository Pattern  │        │  Safe Audit Pattern  │        │ Token Rotation & Hash│
│  - Decouples Prisma  │        │  - Failure Isolation │        │  - Hashed sessions   │
│  - Optimizes Joins   │        │  - Non-blocking logs │        │  - SHA-256 tokens    │
└──────────────────────┘        └──────────────────────┘        └──────────────────────┘
    │                               │                               │
    └───────────────────────┬───────┴───────────────────────┬───────┘
                            │                               │
                            ▼                               ▼
                        ┌──────────────────────┐        ┌──────────────────────┐
                        │ Recursive Traversal  │        │ Declarative Guards   │
                        │  - Graph resolution  │        │  - Single line checks│
                        │  - Inheritance path  │        │  - Controller safety │
                        └──────────────────────┘        └──────────────────────┘
```

### 1.1 Repository Pattern
*   **Purpose**: Decouples query execution from service layer business logic. 
*   **Implementation**: Files like [AuthRepository](file:///d:/projects/2025/enterprisestructure/src/modules/auth/repositories/auth.repository.ts) and [SessionRepository](file:///d:/projects/2025/enterprisestructure/src/modules/auth/repositories/session.repository.ts) encapsulate all database access through Prisma.
*   **Key Advantage**: Allows optimization of join relationships in a single location (e.g., eager-loading nested roles, permissions, and organizations in `findUserForAuthorization`), ensuring that the service layer is decoupled from database schema structures.

### 1.2 Safe Audit Pattern
*   **Purpose**: Ensures system resilience.
*   **Implementation**: Decoupled try-catch wrappers wrap all database logging calls:
    ```typescript
    private async safeAudit(payload: AuditPayload) {
      try {
        await this.auditService.log(payload);
      } catch (error) {
        ErrorLogger.error("Audit logging failed", error);
      }
    }
    ```
*   **Key Advantage**: If the database experiences a transient connection timeout or audit-table locking issue, the logging failure is caught and logged, preventing the main transaction (such as a user logging in or out) from crashing.

### 1.3 Token Rotation & Cryptographic Isolation
*   **Purpose**: Secures session tokens and mitigates token hijacking.
*   **Implementation**:
    *   **Short Access Tokens**: 15-minute access tokens issued for API operations.
    *   **Rotating Refresh Tokens**: 30-day tokens rotated on every renewal request.
    *   **Cryptographic Isolation**: Access and refresh tokens are hashed using SHA-256 via [hashToken](file:///d:/projects/2025/enterprisestructure/src/modules/auth/utils/token-hash.ts) before database storage.
*   **Key Advantage**: If the database is compromised, the stored hashes cannot be reversed back into valid bearer tokens by an attacker. Additionally, rotating refresh tokens limits the utility of intercepted tokens.

### 1.4 Recursive Hierarchy Traversal
*   **Purpose**: Resolves inheritance chains without database duplication.
*   **Implementation**: [RoleHierarchyService](file:///d:/projects/2025/enterprisestructure/src/modules/authorization/services/role-hierarchy.service.ts) recursively resolves permission lists and policy grants up the role hierarchy chain.
*   **Key Advantage**: Prevents database duplication. New permissions added to lower-level roles are instantly inherited by parent roles without manual role updates.

### 1.5 Declarative Multi-Tiered Guards
*   **Purpose**: Simplifies route protection.
*   **Implementation**: Provides a unified authorization gateway via [authorize.ts](file:///d:/projects/2025/enterprisestructure/src/core/auth/authorize.ts) with three assertion functions: `requirePermission`, `requireAnyPermission`, and `requireAllPermissions`.
*   **Key Advantage**: Developers can protect routes with a single declarative line, ensuring authorization checks are simple, robust, and readable.

---

## 2. Full Module and File Catalog

Below is a detailed analysis of the core security modules, services, and repositories in the codebase.

```
src
├── core
│   ├── auth
│   │   ├── auth-guard.ts          <-- Authentication entry point (JWT verify)
│   │   ├── authenticated-user.ts  <-- User type representation
│   │   ├── authorize.ts           <-- API route gateway
│   │   └── current-user.ts        <-- Core current user type definition
│   │
│   └── authorization
│       ├── permission-guard.ts    <-- Assertion engine (requirePermission)
│       └── roles.constants.ts     <-- System roles & bypass configurations
│
└── modules
    ├── auth
    │   ├── repositories
    │   │   ├── auth.repository.ts     <-- User & tenant query queries
    │   │   └── session.repository.ts  <-- Session DB operations (rotation/revoke)
    │   │
    │   └── services
    │       ├── auth.service.ts        <-- Authentication workflows (login/refresh)
    │       └── jwt.service.ts         <-- JWT generation & verification
    │
    └── authorization
        └── services
            ├── authorization-context.service.ts  <-- Builds runtime user context
            ├── role-hierarchy.service.ts         <-- Traverses role hierarchy
            └── policy-engine.service.ts          <-- Evaluates ALLOW/DENY rules
```

---

### 2.1 Core System Files

#### 📂 [auth-guard.ts](file:///d:/projects/2025/enterprisestructure/src/core/auth/auth-guard.ts)
*   **Role**: Handles request authentication.
*   **API**: `authenticate(request: NextRequest)`
*   **Logic**:
    1. Extracts the Bearer token from the `Authorization` header.
    2. Calls `jwtService.verifyAccessToken(token)`.
    3. Triggers `authorizationContextService.build(payload.userId)` to load the user's active permissions, roles, and organizations.
*   **Exceptions**: Throws `UnauthorizedError` if the header is missing, the token is invalid, or the corresponding user no longer exists in the database.

#### 📂 [authorize.ts](file:///d:/projects/2025/enterprisestructure/src/core/auth/authorize.ts)
*   **Role**: Serves as the API route authorization gateway.
*   **API**: `authorize(request: NextRequest, options: { permission?, anyPermissions?, allPermissions? })`
*   **Logic**: 
    1. Authenticates the user via `authenticate(request)`.
    2. Runs assertions based on the provided configuration:
        *   Checks `requirePermission(currentUser, option)` if `permission` is defined.
        *   Checks `requireAnyPermission(currentUser, option)` if `anyPermissions` are defined.
        *   Checks `requireAllPermissions(currentUser, option)` if `allPermissions` are defined.
    3. Returns the resolved `CurrentUser` object.

#### 📂 [permission-guard.ts](file:///d:/projects/2025/enterprisestructure/src/core/authorization/permission-guard.ts)
*   **Role**: Performs assertion checks on the validated `CurrentUser` context.
*   **Logic**:
    *   **Bypass Check**: Evaluates if `hasBypassRole(currentUser)` is true by checking if the user has a role listed in `ADMIN_BYPASS_ROLES` (e.g., `super_admin`). If matched, the checks succeed immediately.
    *   **`requirePermission`**: Instantiates a temporary `PolicyEngineService` instance and evaluates the user's permission grants:
        ```typescript
        const hasPermission = policyEngine.evaluate(currentUser.permissionGrants, permission);
        if (!hasPermission) throw new ForbiddenError(`Missing permission: ${permission}`);
        ```
    *   **`requireAnyPermission`**: Uses `.some()` to check if the user has at least one of the required permissions.
    *   **`requireAllPermissions`**: Uses `.every()` to verify that the user has all of the required permissions.

#### 📂 [roles.constants.ts](file:///d:/projects/2025/enterprisestructure/src/core/authorization/roles.constants.ts)
*   **Role**: Defines system roles and permissions bypass logic.
*   **Design**:
    *   Defines key roles (`SUPER_ADMIN`, `SYSTEM_ADMIN`, `TENANT_ADMIN`, `ORGANIZATION_ADMIN`) as read-only constants.
    *   Configures `ADMIN_BYPASS_ROLES` to grant automatic access bypass for users with the `SUPER_ADMIN` role.

---

### 2.2 Auth Module Services and Repositories

#### 📂 [auth.service.ts](file:///d:/projects/2025/enterprisestructure/src/modules/auth/services/auth.service.ts)
*   **Role**: Coordinates authentication workflows.
*   **Workflows**:
    *   **`login(email, password, context)`**:
        1.  Validates user status flags: `isActive`, `isDeleted`, `isLocked`, and `accountStatus === ACTIVE`.
        2.  Verifies the password using `passwordService.verify(password, hash)`.
        3.  Generates access and refresh tokens.
        4.  Creates an active database session with geo-IP location data and parsed user-agent details.
        5.  Logs the event to the audit table using `safeAudit`.
    *   **`refreshToken(token)`**:
        1.  Verifies the refresh token.
        2.  Hashes the token using SHA-256 and searches the database for a matching active session.
        3.  Generates a new token pair.
        4.  Saves the new refresh token hash to rotate the session and logs the event to the audit table.
    *   **`logout(sessionId)`**: Sets `isActive = false` on the session record and records the logout in the audit logs.
    *   **`logoutAllDevices(userId)`**: Revokes all active sessions for the user and logs the logout event.

#### 📂 [jwt.service.ts](file:///d:/projects/2025/enterprisestructure/src/modules/auth/services/jwt.service.ts)
*   **Role**: Handles JWT signature generation and verification.
*   **Design**: Uses the lightweight `jose` library with HS256 HMAC-SHA256 signature validation.
*   **Configuration**:
    *   **Access Token**: Signed with `JWT_ACCESS_SECRET`, expires in 15 minutes.
    *   **Refresh Token**: Signed with `JWT_REFRESH_SECRET`, expires in 30 days.

#### 📂 [session.repository.ts](file:///d:/projects/2025/enterprisestructure/src/modules/auth/repositories/session.repository.ts)
*   **Role**: Handles session-specific database operations.
*   **Prisma Mapping**:
    *   `create(data)`: Inserts a new `UserSession` record.
    *   `findByRefreshTokenHash(hash)`: Searches for active sessions matching a specific refresh token hash.
    *   `revoke(id)`: Updates a session status to `isActive: false` and sets `revokedReason: "USER_LOGOUT"`.
    *   `revokeAllUserSessions(userId)`: Batch updates a user's active sessions to `isActive: false` with `revokedReason: "LOGOUT_ALL_DEVICES"`.
    *   `updateRefreshToken(id, hash)`: Updates a session record with a rotated refresh token hash.

#### 📂 [auth.repository.ts](file:///d:/projects/2025/enterprisestructure/src/modules/auth/repositories/auth.repository.ts)
*   **Role**: Handles user and tenant lookup queries.
*   **Key Query (`findUserForAuthorization`)**:
    Executes a single, optimized database fetch to retrieve a user's authorization profile:
    ```typescript
    return prisma.user.findUnique({
      where: { id: userId },
      include: {
        tenant: true,
        profile: true,
        organizationRoles: {
          where: { isActive: true },
          include: {
            organization: true,
            role: {
              include: {
                permissions: {
                  include: { permission: true }
                }
              }
            }
          }
        }
      }
    });
    ```
    This fetches the user's primary/secondary organizations, roles, and directly assigned role permissions in a single transaction.

---

### 2.3 Authorization Module Services

#### 📂 [authorization-context.service.ts](file:///d:/projects/2025/enterprisestructure/src/modules/authorization/services/authorization-context.service.ts)
*   **Role**: Builds the runtime user authorization context.
*   **Logic**:
    1.  Calls `authRepository.findUserForAuthorization(userId)`.
    2.  Resolves unique lists of role keys and organization IDs.
    3.  Iterates over the user's active organization roles, invoking `RoleHierarchyService` to resolve inherited permissions and policy grants:
        ```typescript
        for (const orgRole of user.organizationRoles) {
          const inheritedPermissions = await this.hierarchyService.getPermissions(orgRole.roleId);
          inheritedPermissions.forEach(p => permissionSet.add(p));

          const grants = await this.hierarchyService.getPermissionGrants(orgRole.roleId);
          permissionGrants.push(...grants);
        }
        ```
    4.  Returns the populated `CurrentUser` object.

#### 📂 [role-hierarchy.service.ts](file:///d:/projects/2025/enterprisestructure/src/modules/authorization/services/role-hierarchy.service.ts)
*   **Role**: Traverses the role inheritance tree.
*   **Logic**:
    *   Provides two entry points: `getPermissions(roleId)` and `getPermissionGrants(roleId)`.
    *   Utilizes a deep first traversal strategy. It tracks visited nodes in a local `visited` set to prevent infinite loops in cyclic role definitions:
        ```typescript
        private async walkRole(roleId: string, permissions: Set<string>, visited: Set<string>) {
          if (visited.has(roleId)) return;
          visited.add(roleId);
          const role = await this.repo.findRoleWithPermissions(roleId);
          if (!role) return;

          for (const rp of role.permissions) {
            permissions.add(rp.permission.permissionKey);
          }

          if (role.inheritsFromId) {
            await this.walkRole(role.inheritsFromId, permissions, visited);
          }
        }
        ```

#### 📂 [policy-engine.service.ts](file:///d:/projects/2025/enterprisestructure/src/modules/authorization/services/policy-engine.service.ts)
*   **Role**: Evaluates runtime access policies.
*   **Logic**:
    1.  Filters the user's permission grants for the target permission.
    2.  Checks for an active `DENY` override. If a matching rule evaluates to `DENY` and its conditions match the current context, access is blocked.
    3.  Checks for an active `ALLOW` grant. If a matching rule evaluates to `ALLOW` and its conditions match the current context, access is permitted.
    4.  Evaluates conditions against attributes like `organizationId`, `regionId`, `zoneId`, `woredaId`, and resource ownership (`ownerOnly`).

---

## 3. Request-Response Logic & Execution Trace

The sequence diagram below shows how the system processes a request to a protected API endpoint (e.g., `PUT /api/tags/456`):

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant AG as Auth Guard (auth-guard.ts)
    participant ACS as Auth Context Service
    participant RHS as Role Hierarchy Service
    participant PE as Policy Engine
    participant DB as Postgres Database
    participant ASR as Audit Service

    Client->>AG: PUT /api/tags/456 (Authorization: Bearer <Access_Token>)
    activate AG
    AG->>AG: Verify Access Token signature and expiration
    Note right of AG: Token Decrypted:<br/>{ userId: "user-123", tenantId: "tenant-abc" }
    
    AG->>ACS: build("user-123")
    activate ACS
    ACS->>DB: Query user, tenant, profile, and organization roles
    DB-->>ACS: Return user data record
    
    loop For each UserOrganizationRole
        ACS->>RHS: getPermissionGrants("role-mgr")
        activate RHS
        RHS->>DB: Fetch Role + permissions (traverse inheritsFromId)
        DB-->>RHS: Return role records
        Note over RHS: Recursively resolves hierarchy:<br/>Manager inherits Supervisor,<br/>Supervisor inherits Inspector
        RHS-->>ACS: Return resolved PermissionGrants[]
        deactivate RHS
    end
    ACS-->>AG: Return CurrentUser object
    deactivate ACS

    Note over AG: authorize(request, { permission: "tag.update" })
    AG->>PE: evaluate(grants, "tag.update", context)
    activate PE
    Note over PE: Context contains:<br/>{ userId: "user-123", organizationId: "org-north", regionId: "region-1" }
    PE->>PE: Check for matching DENY rules
    PE->>PE: Check for matching ALLOW rules
    PE-->>AG: Return validation result (true/false)
    deactivate PE

    alt validation result is false
        AG-->>Client: Throw ForbiddenError (403)
    else validation result is true
        AG->>ASR: safeAudit(log SUCCESS)
        activate ASR
        ASR->>DB: Write AuthorizationAudit record
        deactivate ASR
        AG-->>Client: Proceed to Controller Route Handler (200 OK)
    end
    deactivate AG
```

---

## 4. Threat Mitigation Analysis

This architecture mitigates several common enterprise security risks:

### 4.1 Brute Force Attacks
*   **Vulnerability**: Attackers guessing passwords using dictionary attacks.
*   **Mitigation**: The `User` table contains attributes to track failed login attempts:
    *   `failedLoginAttempts`: Increments on failed login attempts.
    *   `isLocked` & `lockedUntil`: Temporarily locks accounts when a threshold of failed attempts is reached.
    *   `accountStatus`: Can be updated to `LOCKED` or `SUSPENDED` by administrators to disable compromised accounts.

### 4.2 Multi-Tenant Crosstalk
*   **Vulnerability**: An authorized user in Tenant A attempting to access data belonging to Tenant B by guessing entity IDs (Insecure Direct Object Reference - IDOR).
*   **Mitigation**: 
    *   All queries filter by the user's validated `tenantId`.
    *   The database schema enforces data partitioning by foreign keys linked to the `Tenant` model.
    *   The `tenantId` is signed within the verified JWT payload, preventing users from tampering with tenant identifiers.

### 4.3 Privilege Escalation
*   **Vulnerability**: A standard user attempting to bypass guards or assign themselves administrative roles.
*   **Mitigation**:
    *   The `RoleHierarchyService` resolves roles on-demand, preventing users from modifying active permissions within their local session.
    *   Bypass rules are locked to verified role keys (e.g., `SUPER_ADMIN`).
    *   The ternary `UserOrganizationRole` table requires permissions check for both user and organization updates.

### 4.4 Session Hijacking & Token Replay
*   **Vulnerability**: Attackers intercepting access or refresh tokens to bypass authentication.
*   **Mitigation**:
    *   **Token Rotation**: Refresh tokens are rotated on every reuse request. The old token is invalidated immediately.
    *   **Cryptographic Hashing**: Sessions store SHA-256 hashes of tokens, preventing database compromises from exposing active credentials.
    *   **Session Revocation**: API support for `logout` and `logoutAllDevices` allows users to terminate active sessions across all devices.

---

## 5. Preparing for Step 28: Organizational Scope & Hierarchy Scopes

The next milestone is **Step 28 - Organization Scope Authorization**, which restricts user permissions based on their location in the organizational hierarchy.

### 5.1 The Scoping Strategy
When checking a permission (e.g., `tag.read`), the system must also evaluate *where* the action is occurring based on the user's organization scope:

```
                      GLOBAL (System Admin)
                         │
                      TENANT (Tenant Admin)
                         │
             ┌───────────┴───────────┐
             ▼                       ▼
      ORGANIZATION              DESCENDANT
     (Assigned Unit)       (Assigned + Children)
             │                       │
             └───────────┬───────────┘
                         ▼
                       SELF
                  (Creator Only)
```

### 5.2 Implementing Organization Scopes
To implement organization-scoped access control:
1.  **Define Organization Tree Paths**:
    The `Organization` table stores a materialized path in `hierarchyPath` (e.g., `/HQ/RegionNorth/Zone1`). This allows you to query child units using prefix matches:
    ```sql
    -- Query matching the organization and all its descendant units
    SELECT * FROM "Organization"
    WHERE "hierarchyPath" LIKE '/HQ/RegionNorth%';
    ```
2.  **Map the Scope Types**:
    Use the `ScopeType` enum to determine which filter to apply to database queries:
    ```typescript
    switch (scopeType) {
      case ScopeType.GLOBAL:
        // No filters applied
        break;
      case ScopeType.TENANT:
        query.where({ tenantId });
        break;
      case ScopeType.ORGANIZATION:
        query.where({ organizationId });
        break;
      case ScopeType.DESCENDANT:
        query.where({
          organization: {
            hierarchyPath: { startsWith: userAssignedOrgPath }
          }
        });
        break;
      case ScopeType.SELF:
        query.where({ createdBy: userId });
        break;
    }
    ```

This architecture ensures the application remains secure, performant, and audit-compliant as it scales.
