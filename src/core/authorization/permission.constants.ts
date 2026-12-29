export const Permissions = {
  // User
  USER_CREATE: "user.create",
  USER_READ: "user.read",
  USER_UPDATE: "user.update",
  USER_DELETE: "user.delete",

  // Role
  ROLE_CREATE: "role.create",
  ROLE_READ: "role.read",
  ROLE_UPDATE: "role.update",
  ROLE_DELETE: "role.delete",

  // Permission
  PERMISSION_READ: "permission.read",

  // Organization
  ORGANIZATION_CREATE: "organization.create",
  ORGANIZATION_READ: "organization.read",
  ORGANIZATION_UPDATE: "organization.update",
  ORGANIZATION_DELETE: "organization.delete",

  // Tag
  TAG_CREATE: "tag.create",
  TAG_READ: "tag.read",
  TAG_UPDATE: "tag.update",
  TAG_DELETE: "tag.delete",

  // Employee
  EMPLOYEE_CREATE: "employee.create",
  EMPLOYEE_READ: "employee.read",
  EMPLOYEE_UPDATE: "employee.update",
  EMPLOYEE_DELETE: "employee.delete",
  EMPLOYEE_MANAGE_UNASSIGNED: "employee.manage_unassigned",

  EMPLOYEE_ASSIGNMENT_CREATE: "employee_assignment.create",
  EMPLOYEE_ASSIGNMENT_READ: "employee_assignment.read",
  EMPLOYEE_ASSIGNMENT_UPDATE: "employee_assignment.update",
  EMPLOYEE_ASSIGNMENT_END: "employee_assignment.end",
  // Audit
  AUDIT_READ: "audit.read",
} as const;
