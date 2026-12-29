import { AuditRepository } from "../repositories/audit.repository";
import { AuditPayload } from "@/modules/authorization/types/audit-payload";
import { AuditSearchDto } from "../dto/audit-search.dto";

export class AuditService {
  private repository = new AuditRepository();

  async log(data: AuditPayload) {
    return this.repository.create(data);
  }

  async getById(id: string, tenantId: string) {
    return this.repository.findById(id, tenantId);
  }

  async getAll(tenantId: string, filters: AuditSearchDto) {
    const [audits, total] = await Promise.all([
      this.repository.findMany(tenantId, filters),
      this.repository.count(tenantId, filters),
    ]);

    return {
      audits,
      pagination: {
        page: filters.page,
        pageSize: filters.pageSize,
        total,
        totalPages: Math.ceil(total / filters.pageSize),
      },
    };
  }
}
