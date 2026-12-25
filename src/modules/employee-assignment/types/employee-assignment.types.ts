export interface CreateEmployeeAssignmentInput {
  organizationId: string;
  positionId: string;
  startDate: Date;
  isPrimary?: boolean;
}

export interface UpdateEmployeeAssignmentInput {
  organizationId?: string;
  positionId?: string;
  startDate?: Date;
  endDate?: Date | null;
  isPrimary?: boolean;
}

export interface EndEmployeeAssignmentInput {
  endDate: Date;
}
