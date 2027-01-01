import { AuthRepository } from "../repositories/auth.repository";
import { PasswordService } from "./password.service";
import { JwtService } from "./jwt.service";
import { hashToken } from "../utils/token-hash";
import { SessionRepository } from "../repositories/session.repository";
import { SessionContext } from "../types/session-context";
import { GeoLocationService } from "./geo-location.service";
import { parseUserAgent } from "../utils/device-parser";
import { AuthLogger } from "@/core/logging/auth-logger";
import { ErrorLogger } from "@/core/logging/error-logger";
import { AuditPayload } from "@/modules/authorization/types/audit-payload";
import { AccountStatus, AuditActionType } from "@/generated/prisma/enums";
import { AuditService } from "@/modules/audit/services/audit.service";
import { UnauthorizedError } from "@/core/errors/unauthorized-error";

export class AuthService {
  private repo = new AuthRepository();

  private passwordService = new PasswordService();

  private jwtService = new JwtService();

  private sessionRepo = new SessionRepository();
  private geoLocationService = new GeoLocationService();

  private auditService = new AuditService();
  // =====================================
  // SAFE AUDIT HELPER
  // =====================================

  private async safeAudit(payload: AuditPayload) {
    try {
      await this.auditService.log(payload);
    } catch (error) {
      ErrorLogger.error("Audit logging failed", error);
    }
  }

  async login(email: string, password: string, context: SessionContext) {
    // const tenant = await this.repo.findTenantByCode(tenantCode);
    const deviceInfo = parseUserAgent(context.userAgent);

    const location = await this.geoLocationService.lookup(context.ipAddress);

    const user = await this.repo.findUserByEmail(email);
    if (!user) {
      AuthLogger.loginFailed(email, "User not found");

      throw new UnauthorizedError("Invalid credentials");
    }

    if (!user.tenant || !user.tenant.isActive) {
      await this.safeAudit({
        tenantId: user.tenantId,
        userId: user.id,
        actionType: AuditActionType.LOGIN,
        granted: false,
        reason: "Tenant is inactive",
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        metadata: { email },
      });

      throw new UnauthorizedError("Account disabled");
    }

    if (!user.isActive) {
      await this.safeAudit({
        tenantId: user.tenantId,
        userId: user.id,
        actionType: AuditActionType.LOGIN,
        granted: false,
        reason: "User is inactive",
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        metadata: {
          email,
        },
      });
      throw new UnauthorizedError("Account disabled");
    }

    if (user.isDeleted) {
      await this.safeAudit({
        tenantId: user.tenantId,
        userId: user.id,
        actionType: AuditActionType.LOGIN,
        granted: false,
        reason: "User is deleted",
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        metadata: {
          email,
        },
      });
      throw new UnauthorizedError("Account disabled");
    }

    if (user.isLocked) {
      await this.safeAudit({
        tenantId: user.tenantId,
        userId: user.id,
        actionType: AuditActionType.LOGIN,
        granted: false,
        reason: "User is locked",
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        metadata: {
          email,
        },
      });
      throw new UnauthorizedError("Account locked");
    }

    if (user.accountStatus !== AccountStatus.ACTIVE) {
      await this.safeAudit({
        tenantId: user.tenantId,
        userId: user.id,
        actionType: AuditActionType.LOGIN,
        granted: false,
        reason: "Account inactive",
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        metadata: {
          email,
        },
      });
      throw new UnauthorizedError("Account inactive");
    }

    const validPassword = await this.passwordService.verify(
      password,
      user.passwordHash,
    );
    if (!validPassword) {
      AuthLogger.loginFailed(email, "Wrong password");

      await this.safeAudit({
        tenantId: user.tenantId,
        userId: user.id,
        actionType: AuditActionType.LOGIN,
        granted: false,
        reason: "Wrong password",
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        metadata: {
          email: user.email,
          browser: deviceInfo?.browser,
          operatingSystem: deviceInfo?.operatingSystem,
        },
      });
      throw new UnauthorizedError("Invalid credentials");
    }

    const accessToken = await this.jwtService.generateAccessToken({
      userId: user.id,
      tenantId: user.tenantId,
    });

    const refreshToken = await this.jwtService.generateRefreshToken({
      userId: user.id,
      tenantId: user.tenantId,
    });

    // Session Creation
    await this.sessionRepo.create({
      userId: user.id,

      tenantId: user.tenantId,

      sessionTokenHash: hashToken(accessToken),

      refreshTokenHash: hashToken(refreshToken),

      ipAddress: context.ipAddress,

      userAgent: context.userAgent,

      browser: deviceInfo.browser,

      operatingSystem: deviceInfo.operatingSystem,

      deviceName: deviceInfo.deviceName,

      deviceType: deviceInfo.deviceType,

      country: location.country,

      city: location.city,

      lastActivityAt: new Date(),

      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    await this.safeAudit({
      tenantId: user.tenantId,
      userId: user.id,
      actionType: AuditActionType.LOGIN,
      granted: true,
      reason: "Login successful",
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      metadata: {
        browser: deviceInfo.browser,
        operatingSystem: deviceInfo.operatingSystem,
        deviceName: deviceInfo.deviceName,
        deviceType: deviceInfo.deviceType,
        country: location.country,
        city: location.city,
      },
    });

    AuthLogger.loginSuccess(user.id, user.email);
    /*   return {
      accessToken,
      refreshToken,
      user,
    };*/
    // the user object returned here is a simplified version of the user data,
    // excluding sensitive information like passwordHash.
    // It includes the user's basic details and their organization roles, which are mapped to include relevant role and organization information.
    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        tenantId: user.tenantId,
        username: user.username,
        email: user.email,
        phoneNumber: user.phoneNumber,
        userType: user.userType,
        accountStatus: user.accountStatus,
        mustChangePassword: user.mustChangePassword,
        organizationRoles: user.organizationRoles.map((assignment) => ({
          id: assignment.id,
          organizationId: assignment.organizationId,
          roleId: assignment.roleId,
          isPrimary: assignment.isPrimary,
          role: {
            id: assignment.role.id,
            name: assignment.role.name,
            roleKey: assignment.role.roleKey,
          },
          organization: {
            id: assignment.organization.id,
            name: assignment.organization.name,
            code: assignment.organization.code,
          },
        })),
      },
    };
  }

  async refreshToken(refreshToken: string) {
    const payload = await this.jwtService.verifyRefreshToken(refreshToken);

    const hashedToken = hashToken(refreshToken);

    const session = await this.sessionRepo.findValidRefreshSession(
      hashedToken,
      payload.userId,
      payload.tenantId,
    );

    if (!session) {
      await this.safeAudit({
        tenantId: payload.tenantId,
        userId: payload.userId,
        actionType: AuditActionType.TOKEN_REFRESH,
        granted: false,
        reason: "Invalid, expired, or revoked refresh session",
      });

      throw new UnauthorizedError("Session expired");
    }

    // Reject refresh when the account or tenant is inactive.
    const user = await this.repo.findActiveUserForRefresh(
      payload.userId,
      payload.tenantId,
    );

    if (!user) {
      // Revoke the current session.
      await this.sessionRepo.revokeSession(
        session.id,
        payload.userId,
        payload.tenantId,
        "ACCOUNT_DISABLED",
      );

      await this.safeAudit({
        tenantId: payload.tenantId,
        userId: payload.userId,
        actionType: AuditActionType.TOKEN_REFRESH,
        granted: false,
        reason: "User account is no longer active",
      });

      throw new UnauthorizedError("Account is disabled");
    }

    // Generate replacement tokens.
    const newAccessToken = await this.jwtService.generateAccessToken({
      userId: payload.userId,
      tenantId: payload.tenantId,
    });

    const newRefreshToken = await this.jwtService.generateRefreshToken({
      userId: payload.userId,
      tenantId: payload.tenantId,
    });

    // Atomically rotate the refresh token.
    const rotation = await this.sessionRepo.rotateRefreshToken(
      session.id,
      payload.userId,
      payload.tenantId,
      hashedToken,
      hashToken(newRefreshToken),
      hashToken(newAccessToken),
    );

    if (rotation.count !== 1) {
      await this.safeAudit({
        tenantId: session.tenantId,
        userId: session.userId,
        actionType: AuditActionType.TOKEN_REFRESH,
        granted: false,
        reason: "Refresh token rotation failed or token already used",
      });

      throw new UnauthorizedError("Session expired");
    }

    // Record successful token refresh.
    await this.safeAudit({
      tenantId: session.tenantId,
      userId: session.userId,
      actionType: AuditActionType.TOKEN_REFRESH,
      granted: true,
      reason: "Token refreshed",
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
      metadata: {
        browser: session.browser,
        operatingSystem: session.operatingSystem,
        deviceName: session.deviceName,
        deviceType: session.deviceType,
        country: session.country,
        city: session.city,
      },
    });

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  }

  async logout(sessionId: string, userId: string, tenantId: string) {
    const result = await this.sessionRepo.revoke(sessionId, userId, tenantId);

    if (result.count !== 1) {
      throw new UnauthorizedError("Session not found or already revoked");
    }

    await this.safeAudit({
      tenantId,
      userId,
      actionType: AuditActionType.LOGOUT,
      granted: true,
      reason: "User logout",
    });

    return {
      success: true,
      message: "Logged out successfully",
    };
  }

  async logoutAllDevices(userId: string, tenantId: string) {
    const result = await this.sessionRepo.revokeAllUserSessions(
      userId,
      tenantId,
    );

    await this.safeAudit({
      tenantId,
      userId,
      actionType: AuditActionType.LOGOUT,
      granted: true,
      reason: "Logout all devices",
      metadata: {
        revokedSessionCount: result.count,
      },
    });

    return {
      success: true,
      message: "All devices logged out",
      revokedSessionCount: result.count,
    };
  }
}
