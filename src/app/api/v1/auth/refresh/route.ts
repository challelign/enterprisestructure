/*Verify Refresh Token
↓
Find Session
↓
Check Active
↓
Generate New Access Token
↓
Generate New Refresh Token
↓
Rotate Refresh Token
↓
Update Session
↓
Return New Tokens
*/

// ====== Imports =====

/**
 * Login
 │
 ▼
Access Token (15m)
Refresh Token (30d)
 │
 ▼
Access Token Expired
 │
 ▼
POST /auth/refresh
 │
 ▼
Verify Refresh Token
 │
 ▼
Find Session
 │
 ▼
Generate New Tokens
 │
 ▼
Replace Old Refresh Token
 │
 ▼
Return New Tokens
 */
import { NextRequest } from "next/server";

import { AuthService } from "@/modules/auth/services/auth.service";
import { RefreshTokenSchema } from "@/modules/auth/dto/refresh-token.dto";
import { apiHandler } from "@/shared/utils/api-handler";

const authService = new AuthService();

export async function POST(request: NextRequest) {
  return apiHandler(async () => {
    const body = await request.json();
    const dto = RefreshTokenSchema.parse(body);

    return authService.refreshToken(dto.refreshToken);
  });
}

// Request:

// {
//   "refreshToken":"..."
// }

/**
 * Flow:

Verify Refresh Token
↓
Find Session
↓
Check Active
↓
Generate New Access Token
↓
Generate New Refresh Token
↓
Rotate Refresh Token
↓
Update Session
↓
Return New Tokens
 */
