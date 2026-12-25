# Enterprise Structure System - Security Foundation Progress

## Current Status

Completed up to:

```text
STEP 27
```

Next starting point:

```text
STEP 28 — Organization Scope Authorization
```

---

# Big Picture

The security architecture is built in layers.

```text
Request
 ↓
Authentication
 ↓
Authorization Context
 ↓
Role Hierarchy
 ↓
Permission Inheritance
 ↓
Policy Engine
 ↓
Permission Guards
 ↓
Audit Logging
 ↓
Business Module
```

---

# Module 1 — Authentication

## Goal

Identify WHO is making the request.

Without authentication:

```text
Unknown User
```

After authentication:

```text
User #123
Tenant #ABC
```

---

## Components Built

### JwtService

Responsible for:

```text
Generate Access Token
Generate Refresh Token
Verify Access Token
Verify Refresh Token
```

Flow:

```text
Login
 ↓
Generate JWT
 ↓
Client Stores Token
 ↓
Client Sends Token
 ↓
Verify Token
```

---

### AuthService

Responsible for:

```text
Login
Refresh Token
Logout
Logout All Devices
```

Flow:

```text
Email + Password
 ↓
Validate User
 ↓
Validate Password
 ↓
Create Session
 ↓
Issue Tokens
```

---

### SessionRepository

Responsible for:

```text
Store Sessions
Update Sessions
Revoke Sessions
Revoke All Sessions
```

Purpose:

```text
Track active devices
Track login history
Support logout
Support logout all devices
```

---

# Module 2 — Authorization

## Goal

Determine WHAT the user can do.

Authentication answers:

```text
Who are you?
```

Authorization answers:

```text
What are you allowed to do?
```

---

## Permission Model

Example:

```text
tag.read
tag.create
tag.update
tag.delete

user.read
user.create
user.update
user.delete
```

---

# Role Based Access Control (RBAC)

Instead of assigning permissions directly:

```text
User
 ↓
Role
 ↓
Permissions
```

Example:

```text
Manager
 ├─ tag.read
 ├─ tag.create
 └─ tag.update
```

---

# AuthorizationContextService

Purpose:

Build complete user authorization information.

Output:

```ts
{
  userId,
  tenantId,
  email,

  roles,

  organizations,

  permissions,

  permissionGrants
}
```

This becomes:

```text
CurrentUser
```

used everywhere.

---

# Permission Guards

## requirePermission()

Use when ONE permission is required.

Example:

```text
organization.read
```

---

## requireAnyPermission()

Use when ANY permission is acceptable.

Example:

```text
tag.read
OR
tag.update
```

---

## requireAllPermissions()

Use when ALL permissions are required.

Example:

```text
user.update
AND
organization.update
```

---

# Role Hierarchy

Purpose:

Higher roles inherit lower roles.

Hierarchy:

```text
Super Admin
 ↓
Admin
 ↓
Manager
 ↓
Sub Manager
 ↓
Supervisor
 ↓
Inspector
 ↓
Auditor
 ↓
User
 ↓
Public User
```

Example:

```text
Manager
```

inherits:

```text
Sub Manager
Supervisor
Inspector
Auditor
User
Public User
```

---

# Permission Inheritance

Without inheritance:

```text
Manager
  only gets Manager permissions
```

With inheritance:

```text
Manager
  gets Manager permissions
  gets Sub Manager permissions
  gets Supervisor permissions
  gets Inspector permissions
  gets Auditor permissions
  gets User permissions
  gets Public User permissions
```

---

# Policy Engine

Most important authorization component.

Purpose:

Evaluate permissions.

Example:

```text
Can user perform:
tag.create ?
```

---

## Permission Effects

### ALLOW

```text
Grant Access
```

### DENY

```text
Block Access
```

Rule:

```text
DENY ALWAYS WINS
```

Example:

```text
Supervisor
  ALLOW inspection.approve

Manager inherits Supervisor

Manager
  DENY inspection.approve
```

Result:

```text
DENY
```

---

# PermissionGrant

Represents actual permission evaluation unit.

Example:

```ts
{
  permissionKey: "tag.read",

  effect: "ALLOW",

  roleKey: "manager"
}
```

---

# Conditional Policies (ABAC Foundation)

Policy Engine now supports conditions.

Examples:

```ts
{
  organizationId: "ORG-001"
}
```

```ts
{
  regionId: "AMHARA"
}
```

```ts
{
  ownerOnly: true
}
```

Future capability:

```text
Region Based Access
Zone Based Access
Woreda Based Access
Owner Based Access
Organization Based Access
```

---

# Audit Module

Purpose:

Record every important security action.

---

## Audited Events

Login

Logout

Refresh Token

Permission Checks

Role Assignment

Policy Evaluation

Future Business Events

---

# Safe Audit Pattern

Purpose:

Prevent audit failures from crashing business logic.

Example:

```text
Audit fails
 ↓
Business still works
```

Implementation:

```ts
safeAudit(...)
```

---

# Route Security

Current approach:

```ts
const currentUser =
  await authorize(request, {
    permission:
      Permissions.ORGANIZATION_READ,
  });
```

Benefits:

```text
Authenticate User
Check Permissions
Return Current User
```

Single line.

---

# Permission Groups

Purpose:

Avoid repeating permissions.

Example:

```ts
USERS
ROLES
ORGANIZATIONS
TAGS
AUDIT
INSPECTION
```

Instead of:

```text
user.create
user.read
user.update
user.delete
```

everywhere.

---

# Role Permission Matrix

Purpose:

Centralized role definition.

Example:

```ts
ROLE_PERMISSION_MATRIX
```

Controls:

```text
Public User
User
Auditor
Inspector
Supervisor
Sub Manager
Manager
Admin
Super Admin
```

in one location.

---

# Seed Data Built

## Roles

```text
Super Admin
Admin
Manager
Sub Manager
Supervisor
Inspector
Auditor
User
Public User
```

---

## Test Users

Created for each role.

Purpose:

```text
Permission Testing
Hierarchy Testing
Policy Engine Testing
```

---

# Architecture Achieved

Current architecture:

```text
Authentication
    ↓
Authorization Context
    ↓
Role Hierarchy
    ↓
Permission Inheritance
    ↓
Policy Engine
    ↓
Permission Guards
    ↓
Audit Logging
    ↓
Business Logic
```

This is already suitable for:

```text
Government Systems
Enterprise ERP
Banking Systems
Large Multi-Tenant Applications
GIS Platforms
Digital Tag Tracking Systems
```

---

# Next Step

Resume from:

```text
STEP 28
```

Topic:

```text
Organization Scope Authorization
```

Goal:

Restrict users to their assigned organizations and organizational hierarchy.

Example:

Region User
can access Region resources

cannot access
other Region resources

```
```
