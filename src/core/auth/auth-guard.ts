import { NextRequest } from "next/server";

import { JwtService } from "@/modules/auth/services/jwt.service";
import { AuthRepository } from "@/modules/auth/repositories/auth.repository";
import { SessionRepository } from "@/modules/auth/repositories/session.repository";
import { AuthorizationContextService } from "@/modules/authorization/services/authorization-context.service";

import { AuthLogger } from "../logging/auth-logger";
import { UnauthorizedError } from "@/core/errors/unauthorized-error";
import { hashToken } from "@/modules/auth/utils/token-hash";

const jwtService = new JwtService();
const authRepository = new AuthRepository();
const sessionRepository = new SessionRepository();
const authorizationContextService = new AuthorizationContextService();

export async function authenticate(request: NextRequest) {
  const authorization = request.headers.get("authorization");

  if (!authorization) {
    AuthLogger.loginFailed("authorization", "Authorization header missing");
    throw new UnauthorizedError("Authorization header missing");
  }

  const match = authorization.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    // console.log("MALFORMED HEADER DETECTED Chalie");
    throw new UnauthorizedError("Invalid authorization header");
  }

  const token = match[1];

  const payload = await jwtService.verifyAccessToken(token);

  // Verify that the user and tenant still exist and are active.
  const activeUser = await authRepository.findActiveUserForRefresh(
    payload.userId,
    payload.tenantId,
  );

  if (!activeUser) {
    throw new UnauthorizedError("Account is disabled");
  }

  // Verify that this access token belongs to an active session.
  const session = await sessionRepository.findActiveAccessSession(
    hashToken(token),
    payload.userId,
    payload.tenantId,
  );

  if (!session) {
    throw new UnauthorizedError("Session expired or revoked");
  }

  // Build current authorization context from the database.
  const user = await authorizationContextService.build(payload.userId);

  if (!user || user.tenantId !== payload.tenantId) {
    AuthLogger.loginFailed("authorization", "Invalid authorization context");
    throw new UnauthorizedError("Invalid authorization context");
  }

  return user;
}
