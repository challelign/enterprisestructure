Step 3.1 — Define Employee types
Your existing architecture uses a clean Repository–Service pattern:

- Repository: handles Prisma database queries.
- Service: handles business rules and validation.
- Tenant isolation: every organization lookup includes tenantId.
- Soft deletion: queries exclude deleted records.

Before implementing database operations, let's define the data accepted when creating an employee.

The initial employee creation operation should support:

- Employee number.
- First, middle, and last name.
- Employment status.
- Hire date.
- Optional linked user account.
  Organization assignments will be handled separately so employee creation and assignment changes remain independent operations.

Create this file:

src/modules/employee/types/employee.types.ts

Step 3.2 — Create EmployeeRepository

The repository is responsible for all direct database operations involving employees.

Create:

src/modules/employee/repositories/employee.repository.ts

Understand the important decisions

1. Tenant isolation: Every query requires tenantId.
2. Soft deletion: Deleted employees are excluded from normal lookups.
3. Unique employee numbers: The repository checks existing numbers before creation. The database unique constraint remains the final protection.
4. Authenticated tenant: The client cannot choose which tenant owns the employee.

Step 3.3 — Build EmployeeService

The service will sit between your API/controller and repository. It will ensure that invalid employee records cannot be created simply because the database accepts the input.

We'll implement four checks:

1. Employee number must be unique within the tenant.
2. A linked user must belong to the same tenant.
3. Hire and termination dates must be valid.
4. A terminated employee cannot be created with an active employment status.

Step 3.3.2 — Implement EmployeeService
src/modules/employee/services/employee.service.ts

import { prisma } from "@/core/database/prisma";

import { EmployeeRepository } from "../repositories/employee.repository";

import type {
CreateEmployeeInput,
} from "../types/employee.types";

import { ValidationError } from "@/core/errors/validation-error";
import { ConflictError } from "@/core/errors/conflict-error";

export class EmployeeService {
private repository = new EmployeeRepository();

/\*\*

- Create a new employee.
-
- Business rules:
- 1.  Employee number must be unique within the tenant.
- 2.  Linked user must belong to the same tenant.
- 3.  Hire date must be valid.
- 4.  Termination date cannot precede hire date.
- 5.  Terminated employees must have a termination date.
      \*/
      async createEmployee(
      tenantId: string,
      data: CreateEmployeeInput,
      ) {
      // ------------------------------------------
      // 1. Validate required fields
      // ------------------------------------------

  const employeeNumber = data.employeeNumber?.trim();
  const firstName = data.firstName?.trim();
  const lastName = data.lastName?.trim();

  if (!employeeNumber) {
  throw new ValidationError("Employee number is required.");
  }

  if (!firstName || !lastName) {
  throw new ValidationError(
  "First name and last name are required.",
  );
  }

  // ------------------------------------------
  // 2. Validate dates
  // ------------------------------------------

  if (
  !(data.hireDate instanceof Date) ||
  Number.isNaN(data.hireDate.getTime())
  ) {
  throw new ValidationError("A valid hire date is required.");
  }

  const terminationDate = data.terminationDate ?? null;

  if (
  terminationDate !== null &&
  (
  !(terminationDate instanceof Date) ||
  Number.isNaN(terminationDate.getTime())
  )
  ) {
  throw new ValidationError("Invalid termination date.");
  }

  if (
  terminationDate &&
  terminationDate < data.hireDate
  ) {
  throw new ValidationError(
  "Termination date cannot precede hire date.",
  );
  }

  // ------------------------------------------
  // 3. Validate employment status
  // ------------------------------------------

  const employmentStatus = data.employmentStatus ?? "ACTIVE";

  if (
  employmentStatus === "TERMINATED" &&
  !terminationDate
  ) {
  throw new ValidationError(
  "A termination date is required for terminated employees.",
  );
  }

  if (
  terminationDate &&
  employmentStatus !== "TERMINATED"
  ) {
  throw new ValidationError(
  "An employee with a termination date must have TERMINATED status.",
  );
  }

  // ------------------------------------------
  // 4. Check employee number uniqueness
  // ------------------------------------------

  const employeeNumberExists =
  await this.repository.employeeNumberExists(
  tenantId,
  employeeNumber,
  );

  if (employeeNumberExists) {
  throw new ConflictError(
  "This employee number is already registered in this tenant.",
  );
  }

  // ------------------------------------------
  // 5. Validate linked user account
  // ------------------------------------------

  if (data.userId) {
  const linkedUser = await prisma.user.findFirst({
  where: {
  id: data.userId,
  tenantId,
  },
  select: {
  id: true,
  },
  });

      if (!linkedUser) {
        throw new ValidationError(
          "The linked user account does not exist in this tenant.",
        );
      }

  }

  // ------------------------------------------
  // 6. Create employee
  // ------------------------------------------

  try {
  return await this.repository.create(tenantId, {
  ...data,
  employeeNumber,
  firstName,
  middleName: data.middleName?.trim() || null,
  lastName,
  employmentStatus,
  terminationDate,
  });
  } catch (error: unknown) {
  // Handle database-level unique constraint violations.
  // This also protects against concurrent requests.
  if (
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "P2002"
  ) {
  throw new ConflictError(
  "An employee with this employee number or linked user already exists.",
  );
  }

      throw error;

  }

}

/\*\*

- Get one employee within a tenant.
  \*/
  async getEmployeeById(
  tenantId: string,
  employeeId: string,
  ) {
  const employee = await this.repository.findById(
  tenantId,
  employeeId,
  );

  if (!employee) {
  throw new ValidationError("Employee not found.");
  }

  return employee;

}

/\*\*

- List all non-deleted employees in a tenant.
  \*/
  async getEmployees(tenantId: string) {
  return this.repository.findMany(tenantId);
  }
  }

Step 3.3.3 — Understand the implementation
The important separation is:
API / Controller
-----------|
-----------v
EmployeeService
-----------|
-----------|-- Validate employee data
-----------|-- Check employee number
-----------|-- Validate linked user
-----------|-- Enforce business rules
-----------|
-----------|v
EmployeeRepository
-----------|
-----------|v
PostgreSQL

A few important design decisions:

- The tenant ID comes from the authenticated context, never from the request body.
- A linked user is checked against the same tenant.
- A terminated employee must have a termination date.
- Database error P2002 is translated into a conflict response.
- We do not automatically create a user account when registering an employee.

Step 3.5 — Employee Update and Soft Delete
We'll now add two operations:

1. Update employee: change employee details while preserving tenant isolation and validating the complete employee record.
2. Soft delete employee: mark an employee as deleted without permanently removing their database record or assignment history.
   An important rule: we won't allow deleting an employee while they still have active organization assignments. Those assignments must be ended first.

Step 3.5.1 — Extend EmployeeRepository
Open:

src/modules/employee/repositories/employee.repository.ts

Add the following methods inside EmployeeRepository:

Step 3.5.2 — Extend EmployeeService
Open:

src/modules/employee/services/employee.service.ts

Add this import:

Step 3.6 — Employee API Controller and Routes
We'll build these endpoints:
Method --------> Endpoint -------->Purpose
POST -------->/api/employees --------> Create employee
GET --------> /api/employees --------> List employees
GET --------> /api/employees/:id -------->Get employee details
PATCH -------->/api/employees/:id -------->Update employee
DELETE -------->/api/employees/:id -------->Soft-delete employee

# Architecture

HTTP Request
|
v
Authentication
|
v
Authorization / Permission Check
|
v
Employee Routes
|
v
Employee Controller (Next.js route handlers)
|
v
Employee Service
|
v
Employee Repository
|
v
PostgreSQL
We'll keep the controller logic in Next.js route handlers and delegate all business operations to EmployeeService.

Step 3.6.3 — Define the organization access rules
Our Employee API will follow these rules:

1. Every request must pass authentication.
2. Every operation must check its required permission.
3. Every database query must include the authenticated tenantId.
4. Employees can only be accessed through active, non-deleted assignments to organizations within accessibleOrganizationIds.
5. Update and delete operations mu
   Recommended approach: Employee lifecycle + assignment lifecycle

hink of these as two separate business concepts:

- Employee: The person employed by the organization.
- EmployeeOrganizationAssignment: Where that person works and what position they hold.
  An employee can exist without an active assignment, for example, during onboarding or while waiting for placement.
  Recommended architecture
  Atomic onboarding with independent assignment management

1. Register employee

   Create the employee record.

2. Create initial assignment

   Assign the employee to an organization and position in the same database transaction.

3. Manage subsequent assignments independently

   Support transfers, promotions, additional responsibilities, and changes in primary assignment.

4. Preserve history

   End previous assignments instead of overwriting or deleting them.

Why this is better
Scenario --------> Recommended behavior
New employee--------> Create employee and initial assignment atomically
Employee awaiting placement--------> Allow an unassigned employee record
Transfer to another branch -------->End old assignment and create new one
Additional responsibility -------->Create another active assignment
Promotion -------->Create a new assignment with the updated position
Employee termination--------> End active assignments and update employment status
API structure we'll eventually implement

/api/v1/employees
POST Create employee + initial assignment
GET List accessible employees

/api/v1/employees/[id]
GET Get employee
PATCH Update employee
DELETE Soft-delete employee

/api/v1/employees/[id]/assignments
GET Assignment history
POST Create additional assignment

/api/v1/employee-assignments/[id]
PATCH Update or end assignment
Two critical safeguards:

- Employee creation and initial assignment must succeed or fail together using prisma.$transaction.
- Assignment transfers must preserve historical records and enforce the one-primary-active-assignment rule.
  For unassigned employees, we'll define a separate HR-level access rule so organization-scoped users cannot accidentally see records outside their scope.

Step 3.6.4 — Prepare the Employee onboarding API
The onboarding request will look like this:
{
"employeeNumber": "EMP-0001",
"firstName": "Abebe",
"middleName": "Kebede",
"lastName": "Tadesse",
"employmentStatus": "ACTIVE",
"hireDate": "2026-12-03T00:00:00.000Z",
"organizationId": "organization-id",
"positionId": "position-id"
}

Both organizationId and positionId will be optional together. If supplied, the employee and initial assignment will be created in one transaction.
First task — Update the input types
Open:

src/modules/employee/types/employee.types.ts

Add this interface:
export interface CreateEmployeeWithAssignmentInput
extends CreateEmployeeInput {
organizationId?: string;
positionId?: string;
}

Step 3.6 — Update the Employee Repository

First, let's make the repository support Prisma transactions. This keeps database operations inside the same transaction.

Open:

src/modules/employee/repositories/employee.repository.ts
async createWithAssignment(
tx: Prisma.TransactionClient,
tenantId: string,
data: CreateEmployeeWithAssignmentInput,
) {
const {
organizationId,
positionId,
...employeeData
} = data;

const employee = await tx.employee.create({
data: {
...employeeData,
tenantId,
},
});

if (organizationId && positionId) {
await tx.employeeOrganizationAssignment.create({
data: {
tenantId,
employeeId: employee.id,
organizationId,
positionId,
isPrimary: true,
isActive: true,
startDate: employee.hireDate,
},
});
}

return tx.employee.findUniqueOrThrow({
where: { id: employee.id },
include: {
organizationAssignments: {
where: {
isDeleted: false,
},
},
},
});
}

Why this matters:

- Creates the employee first.
- Creates the initial assignment when both IDs are provided.
- Returns the employee with its assignments.
- Uses the transaction client, allowing the service to roll back both operations if anything fails.
  Important: The service will validate that organizationId and positionId are either both provided or both omitted. We won't silently accept an incomplete assignment.

1. Add organization-scoped employee listing to the service
   Add this method before getEmployeeById():

/\*\*

- List employees accessible through the user's organizations.
- Optionally include employees without active assignments for HR users.
  \*/
  async getEmployeesByScope(
  tenantId: string,
  accessibleOrganizationIds: string[],
  includeUnassigned: boolean,
  ) {
  const assignmentScope = {
  some: {
  tenantId,
  organizationId: {
  in: accessibleOrganizationIds,
  },
  isActive: true,
  isDeleted: false,
  },
  };

return prisma.employee.findMany({
where: {
tenantId,
isDeleted: false,
OR: [
{
organizationAssignments: assignmentScope,
},
...(includeUnassigned
? [
{
organizationAssignments: {
none: {
tenantId,
isActive: true,
isDeleted: false,
},
},
},
]
: []),
],
},
include: {
organizationAssignments: {
where: {
isActive: true,
isDeleted: false,
},
include: {
organization: true,
position: true,
},
},
},
orderBy: {
createdAt: "desc",
},
});
}

This means:

- Organization users see employees with active assignments in their accessible organizations.
- HR users with EMPLOYEE_MANAGE_UNASSIGNED can also see employees without active assignments.
- Employees from unrelated organizations are not exposed.

Step 3.9 — Employee detail API

We'll create:

src/app/api/v1/employees/[id]/route.ts

This route will support:
Method Responsibility Permission
GET Retrieve employee details EMPLOYEE_READ
PATCH Update employee information EMPLOYEE_UPDATE
DELETE Soft-delete employee EMPLOYEE_DELETE

Security rule: An employee must be accessible through at least one of the user's active organization assignments. HR users with EMPLOYEE_MANAGE_UNASSIGNED can also manage unassigned employees.
