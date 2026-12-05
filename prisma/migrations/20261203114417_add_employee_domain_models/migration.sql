-- CreateEnum
CREATE TYPE "EmploymentStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'TERMINATED', 'RETIRED');

-- CreateTable
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "employeeNumber" TEXT NOT NULL,
    "userId" TEXT,
    "firstName" TEXT NOT NULL,
    "middleName" TEXT,
    "lastName" TEXT NOT NULL,
    "employmentStatus" "EmploymentStatus" NOT NULL DEFAULT 'ACTIVE',
    "hireDate" TIMESTAMP(3) NOT NULL,
    "terminationDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Position" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "grade" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Position_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeOrganizationAssignment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "positionId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "EmployeeOrganizationAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Employee_userId_key" ON "Employee"("userId");

-- CreateIndex
CREATE INDEX "Employee_tenantId_idx" ON "Employee"("tenantId");

-- CreateIndex
CREATE INDEX "Employee_tenantId_employmentStatus_isDeleted_idx" ON "Employee"("tenantId", "employmentStatus", "isDeleted");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_tenantId_employeeNumber_key" ON "Employee"("tenantId", "employeeNumber");

-- CreateIndex
CREATE INDEX "Position_tenantId_idx" ON "Position"("tenantId");

-- CreateIndex
CREATE INDEX "Position_tenantId_isActive_isDeleted_idx" ON "Position"("tenantId", "isActive", "isDeleted");

-- CreateIndex
CREATE UNIQUE INDEX "Position_tenantId_code_key" ON "Position"("tenantId", "code");

-- CreateIndex
CREATE INDEX "EmployeeOrganizationAssignment_tenantId_idx" ON "EmployeeOrganizationAssignment"("tenantId");

-- CreateIndex
CREATE INDEX "EmployeeOrganizationAssignment_tenantId_employeeId_isActive_idx" ON "EmployeeOrganizationAssignment"("tenantId", "employeeId", "isActive");

-- CreateIndex
CREATE INDEX "EmployeeOrganizationAssignment_tenantId_organizationId_isAc_idx" ON "EmployeeOrganizationAssignment"("tenantId", "organizationId", "isActive");

-- CreateIndex
CREATE INDEX "EmployeeOrganizationAssignment_tenantId_positionId_idx" ON "EmployeeOrganizationAssignment"("tenantId", "positionId");

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Position" ADD CONSTRAINT "Position_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeOrganizationAssignment" ADD CONSTRAINT "EmployeeOrganizationAssignment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeOrganizationAssignment" ADD CONSTRAINT "EmployeeOrganizationAssignment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeOrganizationAssignment" ADD CONSTRAINT "EmployeeOrganizationAssignment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeOrganizationAssignment" ADD CONSTRAINT "EmployeeOrganizationAssignment_positionId_fkey" FOREIGN KEY ("positionId") REFERENCES "Position"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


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