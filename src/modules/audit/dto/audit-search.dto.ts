import { z } from "zod";
import { AuditActionType } from "@/generated/prisma/enums";

export const AuditSearchSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),

  pageSize: z.coerce.number().int().min(1).max(100).default(20),

  userId: z.string().uuid().optional(),

  resourceType: z.string().trim().min(1).optional(),

  actionType: z.nativeEnum(AuditActionType).optional(),
});

export type AuditSearchDto = z.infer<typeof AuditSearchSchema>;
