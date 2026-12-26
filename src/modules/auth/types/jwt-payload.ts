import { JWTPayload } from "jose";

export type JwtTokenType = "ACCESS" | "REFRESH";

export interface JwtPayloadData extends JWTPayload {
  userId: string;
  tenantId: string;
  tokenType: JwtTokenType;
}
