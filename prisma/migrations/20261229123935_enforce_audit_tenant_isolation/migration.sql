-- DropForeignKey
ALTER TABLE "AuthorizationAudit" DROP CONSTRAINT "AuthorizationAudit_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "AuthorizationAudit" DROP CONSTRAINT "AuthorizationAudit_userId_fkey";

-- DropIndex
DROP INDEX "AuthorizationAudit_createdAt_idx";

-- DropIndex
DROP INDEX "AuthorizationAudit_resourceType_idx";

-- DropIndex
DROP INDEX "AuthorizationAudit_tenantId_idx";

-- DropIndex
DROP INDEX "AuthorizationAudit_userId_idx";

-- CreateIndex
CREATE INDEX "AuthorizationAudit_tenantId_createdAt_idx" ON "AuthorizationAudit"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "AuthorizationAudit_tenantId_userId_createdAt_idx" ON "AuthorizationAudit"("tenantId", "userId", "createdAt");

-- CreateIndex
CREATE INDEX "AuthorizationAudit_tenantId_resourceType_createdAt_idx" ON "AuthorizationAudit"("tenantId", "resourceType", "createdAt");

-- CreateIndex
CREATE INDEX "AuthorizationAudit_tenantId_actionType_createdAt_idx" ON "AuthorizationAudit"("tenantId", "actionType", "createdAt");

-- AddForeignKey
ALTER TABLE "AuthorizationAudit" ADD CONSTRAINT "AuthorizationAudit_userId_tenantId_fkey" FOREIGN KEY ("userId", "tenantId") REFERENCES "User"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuthorizationAudit" ADD CONSTRAINT "AuthorizationAudit_organizationId_tenantId_fkey" FOREIGN KEY ("organizationId", "tenantId") REFERENCES "Organization"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE;
