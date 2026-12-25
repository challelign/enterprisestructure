# code review — Employee & Employee Assignment
API Route → Authorization → Employee/Assignment Service → Repository → PostgreSQL

File: src/app/api/v1/employees/route.ts
This means a user with tag.read, tag.update, or even just employee.read can pass the authorization check and create employees.

Required correction: Employee creation must require employee.create, not unrelated permissions

Finding 2 — Unassigned employee permission bypass
File: src/app/api/v1/employees/route.ts
const canManageUnassigned = currentUser.permissions.includes(
  Permissions.TAG_READ,
);
This is incorrect. tag.read should not grant access to unassigned employees.

It should use employee.manage_unassigned, but there is another issue: your flat permissions array does not correctly represent DENY decisions. We need to correct the permission evaluation itself before relying on this check.

Finding 3 — Permission guard inconsistency

File: src/core/authorization/permission-guard.ts

Your single-permission check uses:
policyEngine.evaluate(
  currentUser.permissionGrants,
  permission,
);


But requireAnyPermission() and requireAllPermissions() use:
currentUser.permissions.includes(permission);


These methods can return different authorization decisions.

For example, a user might have an inherited ALLOW and a DENY grant. The single-permission check rejects access, but the any/all checks may still allow it.

Required correction: All permission checks should use a consistent policy evaluation mechanism.


Finding 4 — Assignment creation does not verify employee scope
Critical

File: src/modules/employee-assignment/services/employee-assignment.service.ts

createAssignment() checks whether the destination organization is accessible:
if (!accessibleOrganizationIds.includes(data.organizationId)) {
  throw new ForbiddenError(...);
}

However, it does not check whether the employee being assigned is already accessible to the current user.

This could allow a user to take an employee from an unrelated organization and create a new assignment for that employee in an organization they control.

Required correction: Verify access to the employee before allowing assignment creation. Handle genuinely unassigned employees through an explicit permission.


Step 1 — Centralize permission evaluation
Good news: roles.constants.ts already has only super_admin in ADMIN_BYPASS_ROLES. The other admin roles are not included. We can preserve that design.
1. Replace src/modules/authorization/services/policy-engine.service.ts
This adds a reusable DENY check while preserving your existing condition evaluation.

2. Replace src/core/authorization/permission-guard.ts
This is the central rule:
- Check explicit DENY first.
- If there is no applicable DENY, allow super_admin.
- Otherwise require an applicable ALLOW.



