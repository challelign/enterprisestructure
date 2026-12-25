import { AppError } from "./app-error";

export class ForbiddenError extends AppError {
  constructor(message = "Forbidden", errors?: unknown) {
    super(message, 403, errors);
  }
}
// export class ForbiddenError extends Error {
//   statusCode = 403;

//   constructor(message = "Forbidden") {
//     super(message);
//     this.name = "ForbiddenError";
//   }
// }
