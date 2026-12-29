import { prisma } from "@/core/database/prisma";
import { AuditPayload } from "@/modules/authorization/types/audit-payload";
import { AuditSearchDto } from "../dto/audit-search.dto";

export class AuditRepository {
  async create(data: AuditPayload) {
    return prisma.authorizationAudit.create({
      data,
    });
  }

  async findById(id: string, tenantId: string) {
    return prisma.authorizationAudit.findFirst({
      where: {
        id,
        tenantId,
      },
    });
  }

  async findMany(tenantId: string, filters: AuditSearchDto) {
    return prisma.authorizationAudit.findMany({
      where: {
        tenantId,
        ...(filters.userId && {
          userId: filters.userId,
        }),
        ...(filters.resourceType && {
          resourceType: filters.resourceType,
        }),
        ...(filters.actionType && {
          actionType: filters.actionType,
        }),
      },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  async count(tenantId: string, filters: AuditSearchDto) {
    return prisma.authorizationAudit.count({
      where: {
        tenantId,
        ...(filters.userId && {
          userId: filters.userId,
        }),
        ...(filters.resourceType && {
          resourceType: filters.resourceType,
        }),
        ...(filters.actionType && {
          actionType: filters.actionType,
        }),
      },
    });
  }
}
