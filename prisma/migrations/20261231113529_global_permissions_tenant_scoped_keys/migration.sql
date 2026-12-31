/*
  Warnings:

  - You are about to drop the column `tenantId` on the `Permission` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[tenantId,code]` on the table `Organization` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[tenantId,roleKey]` on the table `Role` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "Permission" DROP CONSTRAINT "Permission_tenantId_fkey";

-- DropForeignKey
ALTER TABLE "RolePermission" DROP CONSTRAINT "RolePermission_permissionId_tenantId_fkey";

-- DropIndex
DROP INDEX "Organization_code_key";

-- DropIndex
DROP INDEX "Permission_id_tenantId_key";

-- DropIndex
DROP INDEX "Permission_permissionKey_idx";

-- DropIndex
DROP INDEX "Permission_tenantId_idx";

-- DropIndex
DROP INDEX "Role_inheritsFromId_idx";

-- DropIndex
DROP INDEX "Role_roleKey_idx";

-- DropIndex
DROP INDEX "Role_roleKey_key";

-- DropIndex
DROP INDEX "Role_tenantId_idx";

-- AlterTable
ALTER TABLE "Permission" DROP COLUMN "tenantId";

-- CreateIndex
CREATE UNIQUE INDEX "Organization_tenantId_code_key" ON "Organization"("tenantId", "code");

-- CreateIndex
CREATE INDEX "Role_inheritsFromId_tenantId_idx" ON "Role"("inheritsFromId", "tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Role_tenantId_roleKey_key" ON "Role"("tenantId", "roleKey");

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
