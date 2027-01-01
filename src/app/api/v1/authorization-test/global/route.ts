import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/core/auth/authorize";

export async function GET(request: NextRequest) {
  const currentUser = await authorize(request, {
    permission: "authorization.test.global",
  });

  return NextResponse.json({
    success: true,
    message: "GLOBAL permission granted successfully.",
    userId: currentUser.userId,
    tenantId: currentUser.tenantId,
  });
}
