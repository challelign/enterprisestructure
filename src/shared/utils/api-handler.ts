// import { ZodError } from "zod";

// import { AppError } from "../errors/app-error";

// import { errorResponse, successResponse } from "./api-response";

// export async function apiHandler(callback: () => Promise<any>) {
//   try {
//     const result = await callback();

//     return successResponse(result);
//   } catch (error: any) {
//     console.log("===============");
//     console.log("Constructor:", error?.constructor?.name);
//     console.log("Name:", error?.name);
//     console.log("InstanceOf AppError:", error instanceof AppError);
//     console.log("InstanceOf Error:", error instanceof Error);
//     console.log("StatusCode:", error?.statusCode);
//     console.log("Full Error:", error);
//     console.log("===============");
//     console.error(error);

//     if (error instanceof ZodError) {
//       return errorResponse("Validation failed", 422, error.flatten());
//     }

//     if (error instanceof AppError) {
//       return errorResponse(error.message, error.statusCode, error.errors);
//     }

//     return errorResponse("Internal Server Error", 500);
//   }
// }

import { errors } from "jose";
import { ZodError } from "zod";
import { errorResponse, successResponse } from "./api-response";
import { ErrorLogger } from "../../core/logging/error-logger";

export async function apiHandler(callback: () => Promise<any>) {
  try {
    const result = await callback();

    return successResponse(result);
  } catch (error: unknown) {
    // Zod validation errors
    if (error instanceof ZodError) {
      return errorResponse("Validation failed", 422, error.flatten());
    }

    // JWT expired
    if (error instanceof errors.JWTExpired) {
      return errorResponse("Token expired", 401);
    }

    // Invalid JWT
    if (error instanceof errors.JWTInvalid) {
      return errorResponse("Invalid token", 401);
    }

    // Other JOSE errors
    if (error instanceof errors.JOSEError) {
      return errorResponse("Unauthorized", 401);
    }

    // Application errors
    if (
      error instanceof Error &&
      "statusCode" in error &&
      typeof error.statusCode === "number"
    ) {
      return errorResponse(
        error.message,
        error.statusCode,
        "errors" in error ? error.errors : undefined,
      );
    }

    // Unexpected errors
    ErrorLogger.error("Unhandled API Error", error);

    return errorResponse("Internal Server Error", 500);
  }
}
