-- DropForeignKey
ALTER TABLE "UserSession" DROP CONSTRAINT "UserSession_userId_fkey";

-- DropIndex
DROP INDEX "UserSession_isActive_idx";

-- DropIndex
DROP INDEX "UserSession_tenantId_idx";

-- DropIndex
DROP INDEX "UserSession_userId_idx";

-- CreateIndex
CREATE INDEX "UserSession_userId_tenantId_idx" ON "UserSession"("userId", "tenantId");

-- CreateIndex
CREATE INDEX "UserSession_tenantId_isActive_expiresAt_idx" ON "UserSession"("tenantId", "isActive", "expiresAt");

-- CreateIndex
CREATE INDEX "UserSession_sessionTokenHash_idx" ON "UserSession"("sessionTokenHash");

-- CreateIndex
CREATE INDEX "UserSession_refreshTokenHash_idx" ON "UserSession"("refreshTokenHash");

-- AddForeignKey
ALTER TABLE "UserSession" ADD CONSTRAINT "UserSession_userId_tenantId_fkey" FOREIGN KEY ("userId", "tenantId") REFERENCES "User"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE;
