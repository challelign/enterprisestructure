import { jwtVerify, SignJWT, JWTPayload } from "jose";
import { JwtPayloadData, JwtTokenType } from "../types/jwt-payload";

const encoder = new TextEncoder();

export class JwtService {
  private getSecret(secretName: string): Uint8Array {
    const secret = process.env[secretName];

    if (!secret || secret.length < 32) {
      throw new Error(
        `${secretName} must be configured with at least 32 characters.`,
      );
    }

    return encoder.encode(secret);
  }

  private async generateToken(
    payload: Omit<JwtPayloadData, "iat" | "exp" | "tokenType">,
    tokenType: JwtTokenType,
  ): Promise<string> {
    return new SignJWT({
      ...payload,
      tokenType,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime(tokenType === "ACCESS" ? "15m" : "30d")
      .sign(
        this.getSecret(
          tokenType === "ACCESS" ? "JWT_ACCESS_SECRET" : "JWT_REFRESH_SECRET",
        ),
      );
  }

  async generateAccessToken(
    payload: Omit<JwtPayloadData, "iat" | "exp" | "tokenType">,
  ): Promise<string> {
    return this.generateToken(payload, "ACCESS");
  }

  async generateRefreshToken(
    payload: Omit<JwtPayloadData, "iat" | "exp" | "tokenType">,
  ): Promise<string> {
    return this.generateToken(payload, "REFRESH");
  }

  private async verifyToken(
    token: string,
    tokenType: JwtTokenType,
  ): Promise<JwtPayloadData> {
    const secret = this.getSecret(
      tokenType === "ACCESS" ? "JWT_ACCESS_SECRET" : "JWT_REFRESH_SECRET",
    );

    const { payload, protectedHeader } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
    });

    if (protectedHeader.alg !== "HS256") {
      throw new Error("Invalid token algorithm");
    }

    if (
      typeof payload.userId !== "string" ||
      !payload.userId ||
      typeof payload.tenantId !== "string" ||
      !payload.tenantId ||
      payload.tokenType !== tokenType ||
      typeof payload.iat !== "number" ||
      typeof payload.exp !== "number"
    ) {
      throw new Error("Invalid JWT payload");
    }

    return payload as JwtPayloadData;
  }

  async verifyAccessToken(token: string): Promise<JwtPayloadData> {
    return this.verifyToken(token, "ACCESS");
  }

  async verifyRefreshToken(token: string): Promise<JwtPayloadData> {
    return this.verifyToken(token, "REFRESH");
  }
}
