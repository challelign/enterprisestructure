import { z } from "zod";

export const createEmployeeAssignmentSchema = z.object({
  organizationId: z.string().uuid(),
  positionId: z.string().uuid(),
  startDate: z.coerce.date(),
  isPrimary: z.boolean().optional().default(true),
});

export const endEmployeeAssignmentSchema = z.object({
  endDate: z.coerce.date(),
});
