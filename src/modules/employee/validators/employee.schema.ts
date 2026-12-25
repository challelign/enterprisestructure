import { z } from "zod";

const dateSchema = z.coerce.date();

// ------------------------------------------------------
// EMPLOYEE BASE SCHEMA
// Keep field definitions here without refinements.
// ------------------------------------------------------

const employeeBaseSchema = z.object({
  employeeNumber: z
    .string()
    .trim()
    .min(1, "Employee number is required.")
    .max(50, "Employee number cannot exceed 50 characters."),

  firstName: z.string().trim().min(1, "First name is required.").max(100),

  middleName: z.string().trim().max(100).nullable().optional(),

  lastName: z.string().trim().min(1, "Last name is required.").max(100),

  employmentStatus: z
    .enum(["ACTIVE", "ON_LEAVE", "SUSPENDED", "TERMINATED", "RETIRED"])
    .default("ACTIVE"),

  hireDate: dateSchema,

  terminationDate: dateSchema.nullable().optional(),

  userId: z.string().uuid("Invalid user ID.").nullable().optional(),
});

// ------------------------------------------------------
// CREATE EMPLOYEE SCHEMA
// ------------------------------------------------------

export const createEmployeeSchema = employeeBaseSchema.superRefine(
  (data, ctx) => {
    if (data.terminationDate && data.terminationDate < data.hireDate) {
      ctx.addIssue({
        code: "custom",
        path: ["terminationDate"],
        message: "Termination date cannot precede hire date.",
      });
    }

    if (data.employmentStatus === "TERMINATED" && !data.terminationDate) {
      ctx.addIssue({
        code: "custom",
        path: ["terminationDate"],
        message: "Termination date is required for terminated employees.",
      });
    }

    if (data.terminationDate && data.employmentStatus !== "TERMINATED") {
      ctx.addIssue({
        code: "custom",
        path: ["employmentStatus"],
        message:
          "An employee with a termination date must have TERMINATED status.",
      });
    }
  },
);

// ------------------------------------------------------
// UPDATE EMPLOYEE SCHEMA
// ------------------------------------------------------

export const updateEmployeeSchema = employeeBaseSchema
  .omit({
    employmentStatus: true,
  })
  .partial()
  .extend({
    employmentStatus: z
      .enum(["ACTIVE", "ON_LEAVE", "SUSPENDED", "TERMINATED", "RETIRED"])
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.hireDate &&
      data.terminationDate &&
      data.terminationDate < data.hireDate
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["terminationDate"],
        message: "Termination date cannot precede hire date.",
      });
    }

    if (data.employmentStatus === "TERMINATED" && !data.terminationDate) {
      ctx.addIssue({
        code: "custom",
        path: ["terminationDate"],
        message: "Termination date is required when setting TERMINATED status.",
      });
    }
  });

// ------------------------------------------------------
// TYPES
// ------------------------------------------------------

export type CreateEmployeeSchemaInput = z.infer<typeof createEmployeeSchema>;

export type UpdateEmployeeSchemaInput = z.infer<typeof updateEmployeeSchema>;
