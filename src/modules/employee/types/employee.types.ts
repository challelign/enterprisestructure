import type { EmploymentStatus } from "@/generated/prisma/client";

export interface CreateEmployeeInput {
  employeeNumber: string;

  firstName: string;
  middleName?: string | null;
  lastName: string;

  employmentStatus?: EmploymentStatus;

  hireDate: Date;
  terminationDate?: Date | null;

  userId?: string | null;
}

export interface UpdateEmployeeInput {
  employeeNumber?: string;

  firstName?: string;
  middleName?: string | null;
  lastName?: string;

  employmentStatus?: EmploymentStatus;

  hireDate?: Date;
  terminationDate?: Date | null;

  userId?: string | null;
}

export interface CreateEmployeeWithAssignmentInput extends CreateEmployeeInput {
  organizationId?: string;
  positionId?: string;
}
