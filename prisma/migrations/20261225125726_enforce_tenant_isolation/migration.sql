-- DropForeignKey
ALTER TABLE "Organization" DROP CONSTRAINT "Organization_parentId_tenantId_fkey";

-- AddForeignKey
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_parentId_tenantId_fkey" FOREIGN KEY ("parentId", "tenantId") REFERENCES "Organization"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE;
