import { prisma } from "@/core/database/prisma";
/*
Login
 ↓
Create UserSession
 ↓
Issue Access Token
 ↓
Issue Refresh Token
 ↓
Refresh Access Token
 ↓
Rotate Refresh Token
 ↓
Update Session
 ↓
Logout
 ↓
Revoke Session
*/
export class SessionRepository {
  async create(data: any) {
    return prisma.userSession.create({
      data,
    });
  }

  async revoke(sessionId: string, userId: string, tenantId: string) {
    return prisma.userSession.updateMany({
      where: {
        id: sessionId,
        userId,
        tenantId,
        isActive: true,
        revokedAt: null,
      },
      data: {
        isActive: false,
        revokedAt: new Date(),
        revokedReason: "USER_LOGOUT",
      },
    });
  }
  async revokeAllUserSessions(userId: string, tenantId: string) {
    return prisma.userSession.updateMany({
      where: {
        userId,
        tenantId,
        isActive: true,
        revokedAt: null,
      },
      data: {
        isActive: false,
        revokedAt: new Date(),
        revokedReason: "LOGOUT_ALL_DEVICES",
      },
    });
  }

  async findValidRefreshSession(
    refreshTokenHash: string,
    userId: string,
    tenantId: string,
  ) {
    return prisma.userSession.findFirst({
      where: {
        refreshTokenHash,
        userId,
        tenantId,
        isActive: true,
        expiresAt: {
          gt: new Date(),
        },
        revokedAt: null,
      },
    });
  }

  async rotateRefreshToken(
    sessionId: string,
    userId: string,
    tenantId: string,
    oldRefreshTokenHash: string,
    newRefreshTokenHash: string,
    newAccessTokenHash: string,
  ) {
    return prisma.userSession.updateMany({
      where: {
        id: sessionId,
        userId,
        tenantId,
        refreshTokenHash: oldRefreshTokenHash,
        isActive: true,
        expiresAt: {
          gt: new Date(),
        },
        revokedAt: null,
      },
      data: {
        refreshTokenHash: newRefreshTokenHash,
        sessionTokenHash: newAccessTokenHash,
        lastActivityAt: new Date(),
      },
    });
  }

  async findActiveAccessSession(
    accessTokenHash: string,
    userId: string,
    tenantId: string,
  ) {
    return prisma.userSession.findFirst({
      where: {
        sessionTokenHash: accessTokenHash,
        userId,
        tenantId,
        isActive: true,
        expiresAt: {
          gt: new Date(),
        },
        revokedAt: null,
      },
      select: {
        id: true,
      },
    });
  }
}
