import { apiHandler } from "@/shared/utils/api-handler";
import { prisma } from "@/core/database/prisma";

export async function GET() {
  return apiHandler(async () => {
    const [organization, tenant] = await Promise.all([
      prisma.organization.findFirst({include: { tenant: true }}),
      prisma.tenant.findFirst({}),
    ]);

    return { organization, tenant };
  });
}
