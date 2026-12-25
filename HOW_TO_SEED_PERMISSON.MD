# Update permission-groups.ts

EXAMPLE LIKE THIS, WANT TO ADD THIS

<!-- PERMISSION_GROUPS -->

EMPLOYEES: [
"employee.create",
"employee.read",
"employee.update",
"employee.delete",
"employee.manage_unassigned",
],

# ROLE_PERMISSION_MATRIX -ADD THOSE TO SOME ONE FOR ADIM OR USER OR MANAGER LIKE THIS

<!-- ROLE_PERMISSION_MATRIX -->

admin: [

...PERMISSION_GROUPS.EMPLOYEES,
],

# Update seed-permissions.ts

Inside the existing permissions array, add these entries:

// Employees
["Employee Create", "employee.create", "employee", "create"],
["Employee Read", "employee.read", "employee", "read"],
["Employee Update", "employee.update", "employee", "update"],
["Employee Delete", "employee.delete", "employee", "delete"],

# RUN THIS

<!-- THIS RUNS prisma/seed/seed-permissions-only.ts -->

npm run perm-seed
