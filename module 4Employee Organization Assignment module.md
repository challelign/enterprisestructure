Employee Organization Assignment module. This is an important part of the enterprise structure because it manages employee placement, transfers, assignment history, and reporting relationships through your organization hierarchy.

We'll keep assignment lifecycle separate from employee lifecycle.
Step 4.0 — Define the assignment module
Our API structure will be:

src/
├── modules/
│---└── employee-assignment/
│-------├── types/
│-------│----└── employee-assignment.types.ts
│-------├── repositories/
|-------│----└── employee-assignment.repository.ts
│-------│── services/
|-------│----└── employee-assignment.service.ts
|-------│── validators/
│-----------└── employee-assignment.schema.ts
│
└── app/api/v1/
----├── employees/
----│-----└── [id]/
----│-------└── assignments/
----│--------------└── route.ts
----└── employee-assignments/
------------└── [id]/
------------------└── route.ts

Assignment lifecycle rules

1. An employee can have historical assignments.
2. An employee can have only one primary active assignment.
3. A transfer ends the previous primary assignment and creates the new assignment in one transaction.
4. Ending an assignment preserves its history.
5. Every assignment must belong to the same tenant as its employee, organization, and position.
6. Assignment operations must respect the user's organization scope.

Step 4.1 — Create assignment types
Create:

src/modules/employee-assignment/types/employee-assignment.types.ts

Step 4.3 — Create EmployeeAssignmentRepository
Create:

src/modules/employee-assignment/repositories/employee-assignment.repository.ts

Why we use transaction clients
Transfers involve multiple database changes:

1. End the existing primary assignment.
2. Create the new assignment.
3. Commit both changes together.
   If the new assignment fails, the old assignment must remain active.

Our repository therefore accepts Prisma.TransactionClient for operations that participate in a transaction

Step 4.4 — EmployeeAssignmentService.

This is where we enforce the assignment business rules rather than trusting API input.

Keep this type in your TypeScript file:

# data: Prisma.EmployeeOrganizationAssignmentUpdateManyMutationInput,

2. Run the actual TypeScript compilation command in PowerShell:
   pnpm exec tsc --noEmit
   We'll support three operations initially:
1. Create an assignment.
1. Transfer an employee to another organization or position.
1. End an assignment while preserving its history.
   A transfer will run in one Prisma transaction. The previous primary assignment will be ended before the new primary assignment is created.

Step 4.5 — Employee Assignment History & Creation API
Create:

src/app/api/v1/employees/[id]/assignments/route.ts

We'll implement:

- GET — retrieve assignment history.
- POST — create an additional assignment.

3. Expected API requests
   GET
   GET /api/v1/employees/EMPLOYEE_UUID/assignments

POST
POST /api/v1/employees/EMPLOYEE_UUID/assignments
Content-Type: application/json

{
"organizationId": "ORGANIZATION_UUID",
"positionId": "POSITION_UUID",
"startDate": "2026-12-04",
"isPrimary": true
}

Remember: if the employee already has a primary active assignment, this operation rejects another primary assignment. Use the transfer operation instead.
Let's finish the assignment API with

Step 4.6 — Transfer and End Assignment.

We'll create:

src/app/api/v1/employee-assignments/[id]/route.ts

This endpoint will support:

- PATCH — transfer an employee to a new organization and position.
- DELETE — end an active assignment while preserving its history.
  One important distinction: ending an assignment is not deleting its database record. We retain the record and update its status and end date.

1. Add a safe transfer-by-assignment method
   Before creating the route, let's make sure the API transfers the exact assignment identified by [id], rather than accidentally transferring a different active assignment.

Open:

src/modules/employee-assignment/services/employee-assignment.service.ts

Step 4.8 — API testing.

We'll test these scenarios in order:

1. Create an employee with an initial organization assignment.
2. Create an employee without an assignment (with the required permission).
3. Add a secondary assignment.
4. Transfer the primary assignment to another organization.
5. End an assignment and verify its history is preserved.
6. Verify that users cannot access employees or assignments outside their organization scope

Step 4.8.4 — Create an employee without an organization assignment
This tests whether your HR/admin user can create an employee before assigning them to an organization.

Test 3
POST employee without assignment.

Step 4.8.5 — Add a secondary organization assignment
Now we'll assign an existing employee to a second organization, while preserving their current primary assignment.

Step 4.8.5 — Create the second organization
We'll create MOA-IT as a child of MOA-HQ, using an idempotent seed script.

Step 4.8.6 — Transfer primary assignment

Now we'll transfer the employee's primary assignment from MOA-HQ to MOA-IT.

Important: The existing secondary assignment in MOA-IT will remain active. The transfer will create a new primary assignment in MOA-IT and close the old primary assignment in MOA-HQ.

1. Request details
   PATCH
   {{baseUrl}}/api/v1/employee-assignments/eb3de5b1-c402-448c-91ea-9890d960870d

Permission required: employee_assignment.update

Body:
{
"organizationId": "2952ea35-9a75-4489-869e-935afc89f39d",
"positionId": "7db6b6ac-61e1-4500-a35a-b83afaa45e57",
"startDate": "2026-12-05",
"isPrimary": true
}

2. Expected behavior
   The service should:
1. Find the current primary assignment in MOA-HQ.
1. Close that assignment with endDate = 2026-12-05.
1. Set its isActive and isPrimary to false.
1. Create a new active primary assignment in MOA-IT.
1. Preserve the existing secondary assignment.

Step 4.8.7 — End an assignment
Next, let's test ending an assignment without deleting its history.

We'll end the exis

Step 4.8.8 — Organization Scope & Access Control
This is an important security test. We will verify that:

1. An admin assigned to MOA-HQ can access MOA-IT because it is a descendant.
2. An organization outside the admin's scope cannot be accessed.
3. Employees outside the user's organization scope cannot be retrieved or modified.
4. Assignment history does not expose records outside the user's permitted scope.
5. Cross-tenant employee and assignment access is rejected.

Step 8.8.2 — Create an isolated organization
Let's create a second root organization in the same MOA tenant.

It must have:

- No parent organization.
- A separate hierarchy path.
- No UserOrganizationRole assigned to the admin.

Step 4.8 — Employee and Assignment API testing
Scope tests passed
Test Result
Create employee within scope Passed
Create employee outside scope Denied
Read employee within scope Passed
Read employee outside scope Denied
List employees with scope filtering Passed
Update employee outside scope Denied
Delete employee outside scope Denied
Create secondary assignment Passed
Transfer primary assignment Passed
End assignment Passed

Important: These tests confirm the expected API behavior. We should still verify that the external employee remains in the database after the rejected DELETE.

Step 4.8 — Employee & Employee Assignment API testing completed
All tested scope checks passed
We've verified the following security boundaries:

1. Employees can only be created in accessible organizations.
2. Employees outside the organization scope cannot be read.
3. Employee lists exclude out-of-scope employees.
4. Employees outside the scope cannot be updated or deleted.
5. Unassigned employee visibility is permission-controlled.
6. Assignment creation, transfer, and ending work correctly.
7. Assignment history is preserved.
