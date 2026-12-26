import { NextRequest } from "next/server";

import { authenticate } from "@/core/auth/auth-guard";
import { AuthService } from "@/modules/auth/services/auth.service";
import { apiHandler } from "@/shared/utils/api-handler";

const authService = new AuthService();

export async function POST(request: NextRequest) {
  return apiHandler(async () => {
    const currentUser = await authenticate(request);

    return authService.logoutAllDevices(
      currentUser.userId,
      currentUser.tenantId,
    );
  });
}
