# Relationships and cardinality

Relationship -------------> Rule
Tenant → -------------> Employee One tenant has many employees
Tenant → -------------> Position One tenant has many positions
Employee → -------------> User An employee has zero or one login account
User → ----------------> Employee A user account links to at most one employee
Employee →-------------> Assignment One employee has many assignments
Organization →-------------> Assignment One organization has many assignments
Position →-------------> Assignment One position can appear in many assignments
Employee →-------------> Assignment Multiple active and historical assignments are allowed

![alt text](<src/doc-image/RELATION AND CARDINALITY.png>)

4. Business rules we must enforce

These rules are important for data integrity:

1. Employee numbers must be unique within a tenant.
2. Position codes must be unique within a tenant.
3. An employee cannot be assigned to an organization belonging to another tenant.
4. An employee cannot be assigned to a position belonging to another tenant.
5. Multiple active assignments are permitted.
6. Only one active assignment per employee can be primary.
7. An inactive assignment cannot be primary.
8. Historical assignments must be retained rather than overwritten.
9. An assignment's end date cannot precede its start date.
10. A terminated employee cannot receive a new active assignment.

Updating UserProfile
Your existing UserProfile contains employee-related information such as employeeId, jobTitle, and personal name fields.

We should establish a clear source of truth:
Information-------------> Source of truth
Official employee number-------------> Employee
Employee name ------------->Employee
Employee job position-------------> EmployeeOrganizationAssignment
Organization placement ------------->EmployeeOrganizationAssignment
Login email and username------------->User
Profile photo-------------> UserProfile
Preferred language ------------->UserProfile
Timezone ------------->UserProfile
Bio-------------> UserProfile
For users who are not employees, UserProfile can still support a display name.
We should inspect usage before removing existing fields, so existing authentication and profile functionality is not broken.

Domain model decisions
Agreed

- Organization remains the organizational hierarchy model.
- Department is represented using OrganizationType.DEPARTMENT.
- Employee and Position are separate models.
- Employee can optionally link to User.
- Employees can have multiple active assignments.
- Each employee has at most one active primary assignment.
- Position is reusable across organizations within a tenant.
- Historical assignments are preserved.
- Authorization roles remain separate from job positions.

Step 2.1 — Add custom PostgreSQL constraints
At the bottom of your generated migration.sql, append:

-- Ensure an employee has at most one active, non-deleted primary assignment
CREATE UNIQUE INDEX "one_primary_active_assignment_per_employee"
ON "EmployeeOrganizationAssignment" ("employeeId")
WHERE "isActive" = true
AND "isPrimary" = true
AND "isDeleted" = false;

-- An inactive or deleted assignment cannot be primary
ALTER TABLE "EmployeeOrganizationAssignment"
ADD CONSTRAINT "assignment_primary_must_be_active"
CHECK (
NOT ("isPrimary" = true AND ("isActive" = false OR "isDeleted" = true))
);

-- Assignment end date cannot precede start date
ALTER TABLE "EmployeeOrganizationAssignment"
ADD CONSTRAINT "assignment_end_date_valid"
CHECK (
"endDate" IS NULL OR "endDate" >= "startDate"
);

-- Employee termination date cannot precede hire date
ALTER TABLE "Employee"
ADD CONSTRAINT "employee_termination_date_valid"
CHECK (
"terminationDate" IS NULL OR "terminationDate" >= "hireDate"
);

Why these safeguards?

1. An employee can have multiple active assignments, but only one can be primary.
2. An inactive or deleted assignment cannot remain primary.
3. Assignment dates must be valid.
4. Employee termination cannot precede hiring.
