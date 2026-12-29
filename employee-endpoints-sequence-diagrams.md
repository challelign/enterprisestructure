# Sequence Diagrams: Auth, Employees & Employee Assignments API

Sequence diagrams covering the shared `apiHandler` / `authorize` pipeline and all 13 endpoints across:

- **Auth**: [login/route.ts](src/app/api/v1/auth/login/route.ts), [refresh/route.ts](src/app/api/v1/auth/refresh/route.ts), [logout/route.ts](src/app/api/v1/auth/logout/route.ts), [logout-all/route.ts](src/app/api/v1/auth/logout-all/route.ts)
- **Employees**: [employees/route.ts](src/app/api/v1/employees/route.ts), [employees/[id]/route.ts](src/app/api/v1/employees/%5Bid%5D/route.ts)
- **Employee Assignments**: [employees/[id]/assignments/route.ts](src/app/api/v1/employees/%5Bid%5D/assignments/route.ts), [employee-assignments/[id]/route.ts](src/app/api/v1/employee-assignments/%5Bid%5D/route.ts)

---

## 0. Shared Request Lifecycle (`apiHandler` + `authorize` + `authenticate`)

Protected endpoints wrap their handlers in [`apiHandler`](src/shared/utils/api-handler.ts) and call [`authorize`](src/core/auth/authorize.ts) (or [`authenticate`](src/core/auth/auth-guard.ts) directly for `/auth/logout` and `/auth/logout-all`).

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Handler as apiHandler
    participant AuthZ as authorize
    participant AuthN as authenticate
    participant JWT as JwtService
    participant DB as Auth and Session DB

    Client->>Handler: HTTP Request with Bearer token
    Handler->>AuthZ: authorize(request, permission)
    AuthZ->>AuthN: authenticate(request)
    AuthN->>AuthN: Read Authorization header and match Bearer regex
    alt Missing or malformed header
        AuthN-->>Handler: throw UnauthorizedError 401
        Handler-->>Client: 401 Unauthorized
    end

    AuthN->>JWT: verifyAccessToken(token)
    alt JWTExpired, JWTInvalid, or JOSEError
        JWT-->>Handler: throw JOSE error
        Handler-->>Client: 401 Token expired or invalid
    end

    AuthN->>DB: authRepository.findActiveUserForRefresh(userId, tenantId)
    alt User or tenant inactive or missing
        AuthN-->>Handler: throw UnauthorizedError 401 Account is disabled
        Handler-->>Client: 401 Unauthorized
    end

    AuthN->>DB: sessionRepository.findActiveAccessSession(hashToken(token), userId, tenantId)
    alt Session missing or revoked
        AuthN-->>Handler: throw UnauthorizedError 401 Session expired or revoked
        Handler-->>Client: 401 Unauthorized
    end

    AuthN->>DB: authorizationContextService.build(payload.userId)
    alt Missing context or tenant mismatch
        AuthN-->>Handler: throw UnauthorizedError 401 Invalid authorization context
        Handler-->>Client: 401 Unauthorized
    end

    AuthN-->>AuthZ: currentUser (userId, tenantId, permissions, accessibleOrganizationIds)
    AuthZ->>AuthZ: requirePermission(currentUser, permission)
    alt Lacks required permission
        AuthZ-->>Handler: throw ForbiddenError 403
        Handler-->>Client: 403 Forbidden
    end
    AuthZ-->>Handler: currentUser
```

> **Error mapping in `apiHandler`**: `ZodError` → `422`, JOSE token errors → `401`, `AppError` subclasses (`UnauthorizedError` `401`, `ForbiddenError` `403`, `ConflictError` `409`, `ValidationError` `422`) → `error.statusCode`, unexpected errors → logged via `ErrorLogger.error` and returned as `500 Internal Server Error`.

---

## Part A: Auth Endpoints

### 1. `POST /api/v1/auth/login`

Validates email/password, checks user and tenant status, verifies password hash, issues JWT access + refresh tokens, persists a `UserSession` with device/geo metadata, and writes audit logs.

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Route as Login Route
    participant Zod as LoginSchema
    participant Service as AuthService
    participant Util as Device and GeoLocation
    participant Repo as AuthRepository
    participant Pwd as PasswordService
    participant JWT as JwtService
    participant Sess as SessionRepository
    participant Audit as AuditService and AuthLogger

    Client->>Route: POST /api/v1/auth/login with email and password
    Route->>Zod: parse(body)
    alt Invalid email or password shorter than 6 chars
        Zod-->>Route: throw ZodError
        Route-->>Client: 422 Validation failed
    end
    Zod-->>Route: dto
    Route->>Route: Extract user-agent and first IP from x-forwarded-for

    Route->>Service: login(dto.email, dto.password, context)
    Service->>Util: parseUserAgent(userAgent) and geoLocationService.lookup(ipAddress)
    Util-->>Service: deviceInfo, location

    Service->>Repo: findUserByEmail(email)
    Repo-->>Service: user with tenant, profile, active organizationRoles or null

    alt User not found
        Service->>Audit: AuthLogger.loginFailed and safeAudit(LOGIN, granted=false)
        Service-->>Client: 401 UnauthorizedError Invalid credentials
    else Tenant missing/inactive or user inactive/deleted/locked/not ACTIVE
        Service->>Audit: safeAudit(LOGIN, granted=false)
        Service-->>Client: 401 UnauthorizedError Account disabled, locked, or inactive
    end

    Service->>Pwd: verify(password, user.passwordHash)
    alt Wrong password
        Service->>Audit: AuthLogger.loginFailed and safeAudit(LOGIN, granted=false)
        Service-->>Client: 401 UnauthorizedError Invalid credentials
    end

    Service->>JWT: generateAccessToken(userId, tenantId)
    Service->>JWT: generateRefreshToken(userId, tenantId)
    JWT-->>Service: accessToken, refreshToken

    Service->>Sess: create(sessionTokenHash, refreshTokenHash, deviceInfo, location, expiresAt=+30d)
    Sess-->>Service: UserSession created

    Service->>Audit: safeAudit(LOGIN, granted=true) and AuthLogger.loginSuccess
    Service-->>Route: accessToken, refreshToken, sanitized user and organizationRoles
    Route-->>Client: 200 OK with accessToken, refreshToken, user
```

---

### 2. `POST /api/v1/auth/refresh`

Verifies a refresh token, validates that the session and user/tenant remain active, generates new access + refresh tokens, and atomically rotates the token hashes on the session (`count === 1` guard against replay/race conditions).

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Route as Refresh Route
    participant Zod as RefreshTokenSchema
    participant Service as AuthService
    participant JWT as JwtService
    participant Sess as SessionRepository
    participant Repo as AuthRepository
    participant Audit as AuditService

    Client->>Route: POST /api/v1/auth/refresh with refreshToken
    Route->>Zod: parse(body)
    alt Missing or empty refreshToken
        Zod-->>Route: throw ZodError
        Route-->>Client: 422 Validation failed
    end
    Zod-->>Route: dto

    Route->>Service: refreshToken(dto.refreshToken)
    Service->>JWT: verifyRefreshToken(refreshToken)
    alt JWTExpired, JWTInvalid, or JOSEError
        JWT-->>Route: throw JOSE error
        Route-->>Client: 401 Token expired or invalid
    end
    JWT-->>Service: payload (userId, tenantId)

    Service->>Service: hashedToken = hashToken(refreshToken)
    Service->>Sess: findValidRefreshSession(hashedToken, userId, tenantId)
    Sess-->>Service: session or null
    alt Session missing, expired, or revoked
        Service->>Audit: safeAudit(LOGIN, granted=false)
        Service-->>Client: 401 UnauthorizedError Session expired
    end

    Service->>Repo: findActiveUserForRefresh(userId, tenantId)
    Repo-->>Service: active user or null
    alt User or tenant inactive, locked, or deleted
        Service->>Audit: safeAudit(LOGIN, granted=false)
        Service-->>Client: 401 UnauthorizedError Account is disabled
    end

    Service->>JWT: generateAccessToken(userId, tenantId)
    Service->>JWT: generateRefreshToken(userId, tenantId)
    JWT-->>Service: newAccessToken, newRefreshToken

    Service->>Sess: rotateRefreshToken(sessionId, userId, tenantId, oldHash, newRefreshHash, newAccessHash)
    Sess-->>Service: updateMany result count
    alt rotation count not equal to 1
        Service->>Audit: safeAudit(LOGIN, granted=false)
        Service-->>Client: 401 UnauthorizedError Session expired
    end

    Service->>Audit: safeAudit(LOGIN, granted=true, Token refreshed)
    Service-->>Route: newAccessToken and newRefreshToken
    Route-->>Client: 200 OK with accessToken and refreshToken
```

---

### 3. `POST /api/v1/auth/logout`

Authenticates the caller via Bearer token, validates the `sessionId` UUID, revokes that specific active session, and logs a `LOGOUT` audit event.

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Route as Logout Route
    participant AuthN as authenticate
    participant Zod as LogoutSchema
    participant Service as AuthService
    participant Sess as SessionRepository
    participant Audit as AuditService

    Client->>Route: POST /api/v1/auth/logout with Bearer token and sessionId
    Route->>AuthN: authenticate(request)
    alt Missing/invalid token or inactive user/session
        AuthN-->>Route: throw 401 UnauthorizedError or JOSE error
        Route-->>Client: 401 Unauthorized
    end
    AuthN-->>Route: currentUser (userId, tenantId)

    Route->>Zod: parse(body)
    alt Invalid UUID sessionId
        Zod-->>Route: throw ZodError
        Route-->>Client: 422 Validation failed
    end
    Zod-->>Route: dto

    Route->>Service: logout(dto.sessionId, currentUser.userId, currentUser.tenantId)
    Service->>Sess: revoke(sessionId, userId, tenantId)
    Sess-->>Service: updateMany count (isActive=false, revokedAt=now, revokedReason=USER_LOGOUT)

    alt result count not equal to 1
        Service-->>Client: 401 UnauthorizedError Session not found or already revoked
    end

    Service->>Audit: safeAudit(LOGOUT, granted=true, User logout)
    Service-->>Route: success=true, message=Logged out successfully
    Route-->>Client: 200 OK Logged out successfully
```

---

### 4. `POST /api/v1/auth/logout-all`

Authenticates the caller via Bearer token and revokes all active sessions for that user within the tenant.

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Route as Logout All Route
    participant AuthN as authenticate
    participant Service as AuthService
    participant Sess as SessionRepository
    participant Audit as AuditService

    Client->>Route: POST /api/v1/auth/logout-all with Bearer token
    Route->>AuthN: authenticate(request)
    alt Missing/invalid token or inactive user/session
        AuthN-->>Route: throw 401 UnauthorizedError or JOSE error
        Route-->>Client: 401 Unauthorized
    end
    AuthN-->>Route: currentUser (userId, tenantId)

    Route->>Service: logoutAllDevices(currentUser.userId, currentUser.tenantId)
    Service->>Sess: revokeAllUserSessions(userId, tenantId)
    Sess-->>Service: updateMany count (isActive=false, revokedAt=now, revokedReason=LOGOUT_ALL_DEVICES)

    Service->>Audit: safeAudit(LOGOUT, granted=true, Logout all devices, revokedSessionCount)
    Service-->>Route: success=true, revokedSessionCount
    Route-->>Client: 200 OK All devices logged out
```

---

## Part B: Employees Endpoints

### 5. `GET /api/v1/employees`

Lists non-deleted employees in the tenant whose active assignments fall within `currentUser.accessibleOrganizationIds` (plus unassigned employees when `EMPLOYEE_MANAGE_UNASSIGNED` is granted).

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Route as Employees List Route
    participant Auth as Auth and Permission Guard
    participant Service as EmployeeService
    participant DB as Prisma DB

    Client->>Route: GET /api/v1/employees
    Route->>Auth: authorize(request, EMPLOYEE_READ)
    Auth-->>Route: currentUser
    Route->>Auth: hasPermission(currentUser, EMPLOYEE_MANAGE_UNASSIGNED)
    Auth-->>Route: canManageUnassigned (boolean)

    Route->>Service: getEmployeesByScope(tenantId, accessibleOrganizationIds, canManageUnassigned)
    Service->>DB: prisma.employee.findMany(tenantId, isDeleted=false, scope filter)
    DB-->>Service: Employees with active organizationAssignments, organization, position
    Service-->>Route: employees
    Route-->>Client: 200 OK Employees retrieved successfully
```

---

### 6. `POST /api/v1/employees`

Creates an employee and optionally an initial primary assignment inside a single database transaction.

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Route as Create Employee Route
    participant Auth as Auth and Permission Guard
    participant Zod as createEmployeeWithAssignmentSchema
    participant Service as EmployeeService
    participant Repo as EmployeeRepository
    participant DB as Prisma Transaction

    Client->>Route: POST /api/v1/employees with JSON body
    Route->>Auth: authorize(request, EMPLOYEE_CREATE)
    Auth-->>Route: currentUser

    Route->>Zod: parse(body)
    alt Invalid payload or only one of organizationId/positionId sent
        Zod-->>Route: throw ZodError
        Route-->>Client: 422 Validation failed
    end
    Zod-->>Route: data

    Route->>Auth: hasPermission(currentUser, EMPLOYEE_MANAGE_UNASSIGNED)
    Auth-->>Route: canManageUnassigned
    alt No initial assignment and lacks EMPLOYEE_MANAGE_UNASSIGNED
        Route-->>Client: 403 ForbiddenError
    end

    Route->>Service: createEmployeeWithAssignment(tenantId, data, accessibleOrganizationIds)
    Service->>Service: Trim names/number and validate hireDate, terminationDate, employmentStatus

    Service->>DB: prisma.$transaction(tx)
    DB->>DB: tx.employee.findFirst(tenantId, employeeNumber)
    alt Duplicate employeeNumber
        Service-->>Client: 409 ConflictError
    end

    opt data.userId provided
        DB->>DB: tx.user.findFirst(id=userId, tenantId)
        alt User not in tenant
            Service-->>Client: 422 ValidationError
        end
        DB->>DB: tx.employee.findFirst(userId)
        alt User already linked to another employee
            Service-->>Client: 409 ConflictError
        end
    end

    opt data.organizationId and data.positionId provided
        Service->>Service: Check accessibleOrganizationIds.includes(organizationId)
        alt Organization outside scope
            Service-->>Client: 422 ValidationError
        end
        DB->>DB: tx.organization.findFirst(id, tenantId, isActive=true, isDeleted=false)
        DB->>DB: tx.position.findFirst(id, tenantId, isActive=true, isDeleted=false)
        alt Organization or position missing or inactive
            Service-->>Client: 422 ValidationError
        end
    end

    Service->>Repo: createWithAssignment(tx, tenantId, normalizedData)
    Repo->>DB: tx.employee.create(...)
    opt organizationId and positionId provided
        Repo->>DB: tx.employeeOrganizationAssignment.create(isPrimary=true, isActive=true, startDate=hireDate)
    end
    Repo->>DB: tx.employee.findUniqueOrThrow(include non-deleted organizationAssignments)
    DB-->>Repo: employee
    Repo-->>Service: employee
    Note over Service,DB: P2002 unique violation maps to 409 ConflictError
    Service-->>Route: employee
    Route-->>Client: 200 OK Employee created successfully
```

---

### 7. `GET /api/v1/employees/:id`

Retrieves a single employee after verifying tenant and organization scope access.

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Route as Get Employee Route
    participant Auth as Auth and Permission Guard
    participant Service as EmployeeService
    participant Repo as EmployeeRepository
    participant DB as Prisma DB

    Client->>Route: GET /api/v1/employees/:id
    Route->>Auth: authorize(request, EMPLOYEE_READ)
    Auth-->>Route: currentUser
    Route->>Auth: hasPermission(currentUser, EMPLOYEE_MANAGE_UNASSIGNED)
    Auth-->>Route: includeUnassigned

    Route->>Service: canAccessEmployee(tenantId, id, accessibleOrganizationIds, includeUnassigned)
    Service->>DB: prisma.employee.findFirst(id, tenantId, isDeleted=false, scope filter)
    DB-->>Service: employee id or null
    Service-->>Route: hasAccess (boolean)
    alt hasAccess is false
        Route-->>Client: 403 ForbiddenError
    end

    Route->>Service: getEmployeeById(tenantId, id)
    Service->>Repo: findById(tenantId, id)
    Repo->>DB: prisma.employee.findFirst(id, tenantId, isDeleted=false)
    DB-->>Repo: employee or null
    Repo-->>Service: employee or null
    alt employee is null
        Service-->>Client: 422 ValidationError Employee not found
    end
    Service-->>Route: employee
    Route-->>Client: 200 OK Employee retrieved successfully
```

---

### 8. `PATCH /api/v1/employees/:id`

Updates an employee after scope verification, Zod validation, and domain/uniqueness checks.

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Route as Update Employee Route
    participant Auth as Auth and Permission Guard
    participant Zod as updateEmployeeSchema
    participant Service as EmployeeService
    participant Repo as EmployeeRepository
    participant DB as Prisma DB

    Client->>Route: PATCH /api/v1/employees/:id with JSON body
    Route->>Auth: authorize(request, EMPLOYEE_UPDATE)
    Auth-->>Route: currentUser
    Route->>Auth: hasPermission(currentUser, EMPLOYEE_MANAGE_UNASSIGNED)
    Auth-->>Route: includeUnassigned

    Route->>Service: canAccessEmployee(tenantId, id, accessibleOrganizationIds, includeUnassigned)
    Service->>DB: prisma.employee.findFirst(scope check)
    alt hasAccess is false
        Route-->>Client: 403 ForbiddenError
    end

    Route->>Zod: parse(body)
    alt Invalid input
        Zod-->>Route: throw ZodError
        Route-->>Client: 422 Validation failed
    end
    Zod-->>Route: data

    Route->>Service: updateEmployee(tenantId, id, data)
    Service->>Repo: findById(tenantId, id)
    Repo->>DB: prisma.employee.findFirst(id, tenantId, isDeleted=false)
    alt existingEmployee is null
        Service-->>Client: 422 ValidationError Employee not found
    end

    Service->>Service: Normalize fields and validate combined hireDate, terminationDate, employmentStatus

    opt employeeNumber provided
        Service->>Repo: employeeNumberExists(tenantId, employeeNumber, excludeId=id)
        Repo->>DB: prisma.employee.findFirst(...)
        alt Duplicate employeeNumber
            Service-->>Client: 409 ConflictError
        end
    end

    opt userId provided and not null
        Service->>DB: prisma.user.findFirst(id=userId, tenantId)
        alt User missing in tenant
            Service-->>Client: 422 ValidationError
        end
        Service->>DB: prisma.employee.findFirst(userId, id not equal to employeeId)
        alt User already linked
            Service-->>Client: 409 ConflictError
        end
    end

    Service->>Repo: update(tenantId, id, normalizedData)
    Repo->>DB: prisma.employee.update(where id and tenantId, data)
    DB-->>Repo: updated employee
    Note over Service,DB: P2002 unique violation maps to 409 ConflictError
    Service-->>Route: employee
    Route-->>Client: 200 OK Employee updated successfully
```

---

### 9. `DELETE /api/v1/employees/:id`

Soft-deletes an employee (`isDeleted = true`) only when no active organization assignments exist.

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Route as Delete Employee Route
    participant Auth as Auth and Permission Guard
    participant Service as EmployeeService
    participant Repo as EmployeeRepository
    participant DB as Prisma DB

    Client->>Route: DELETE /api/v1/employees/:id
    Route->>Auth: authorize(request, EMPLOYEE_DELETE)
    Auth-->>Route: currentUser
    Route->>Auth: hasPermission(currentUser, EMPLOYEE_MANAGE_UNASSIGNED)
    Auth-->>Route: includeUnassigned

    Route->>Service: canAccessEmployee(tenantId, id, accessibleOrganizationIds, includeUnassigned)
    Service->>DB: prisma.employee.findFirst(scope check)
    alt hasAccess is false
        Route-->>Client: 403 ForbiddenError
    end

    Route->>Service: deleteEmployee(tenantId, id)
    Service->>Repo: findById(tenantId, id)
    Repo->>DB: prisma.employee.findFirst(id, tenantId, isDeleted=false)
    alt employee is null
        Service-->>Client: 422 ValidationError Employee not found
    end

    Service->>Repo: hasActiveAssignments(tenantId, id)
    Repo->>DB: prisma.employeeOrganizationAssignment.findFirst(tenantId, employeeId, isActive=true, isDeleted=false)
    alt hasActiveAssignments is true
        Service-->>Client: 409 ConflictError End the assignments first
    end

    Service->>Repo: softDelete(tenantId, id)
    Repo->>DB: prisma.employee.update(where id and tenantId, isDeleted=true)
    DB-->>Repo: soft-deleted employee
    Service-->>Route: employee
    Route-->>Client: 200 OK Employee deleted successfully
```

---

## Part C: Employee Assignments Endpoints

### 10. `GET /api/v1/employees/:id/assignments`

Retrieves an employee's assignment history, verified against their active scope (or `EMPLOYEE_MANAGE_UNASSIGNED` if unassigned) and filtered to `accessibleOrganizationIds`.

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Route as Get Assignments Route
    participant Auth as Auth and Permission Guard
    participant Service as EmployeeAssignmentService
    participant Repo as EmployeeAssignmentRepository
    participant DB as Prisma DB

    Client->>Route: GET /api/v1/employees/:id/assignments
    Route->>Auth: authorize(request, EMPLOYEE_ASSIGNMENT_READ)
    Auth-->>Route: currentUser
    Route->>Auth: hasPermission(currentUser, EMPLOYEE_MANAGE_UNASSIGNED)
    Auth-->>Route: canManageUnassigned

    Route->>Service: getAssignmentHistory(tenantId, employeeId, accessibleOrganizationIds, canManageUnassigned)
    Service->>DB: prisma.employee.findFirst(id=employeeId, tenantId, isDeleted=false)
    alt employee is null
        Service-->>Client: 422 ValidationError Employee not found
    end

    Service->>Repo: findActiveByEmployee(tenantId, employeeId)
    Repo->>DB: prisma.employeeOrganizationAssignment.findMany(isActive=true, isDeleted=false)
    DB-->>Repo: activeAssignments

    alt activeAssignments count greater than 0
        Service->>Service: Check any active assignment in accessibleOrganizationIds
        alt None in scope
            Service-->>Client: 403 ForbiddenError
        end
    else activeAssignments empty and not canManageUnassigned
        Service-->>Client: 403 ForbiddenError
    end

    Service->>Repo: findByEmployee(tenantId, employeeId)
    Repo->>DB: prisma.employeeOrganizationAssignment.findMany(isDeleted=false, include organization and position)
    DB-->>Repo: all assignments
    Service->>Service: Filter assignments by accessibleOrganizationIds
    Service-->>Route: assignments
    Route-->>Client: 200 OK Employee assignment history retrieved successfully
```

---

### 11. `POST /api/v1/employees/:id/assignments`

Creates a new assignment for an employee inside a transaction. Rejects creating a second primary active assignment (requiring transfer instead).

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Route as Create Assignment Route
    participant Auth as Auth and Permission Guard
    participant Zod as createEmployeeAssignmentSchema
    participant Service as EmployeeAssignmentService
    participant Repo as EmployeeAssignmentRepository
    participant DB as Prisma Transaction

    Client->>Route: POST /api/v1/employees/:id/assignments with JSON body
    Route->>Auth: authorize(request, EMPLOYEE_ASSIGNMENT_CREATE)
    Auth-->>Route: currentUser
    Route->>Auth: hasPermission(currentUser, EMPLOYEE_MANAGE_UNASSIGNED)
    Auth-->>Route: canManageUnassigned

    Route->>Zod: parse(body)
    alt Invalid body
        Zod-->>Route: throw ZodError
        Route-->>Client: 422 Validation failed
    end
    Zod-->>Route: data

    Route->>Service: createAssignment(tenantId, employeeId, data, accessibleOrganizationIds, canManageUnassigned)
    alt organizationId not in accessibleOrganizationIds
        Service-->>Client: 403 ForbiddenError
    end

    Service->>DB: prisma.$transaction(tx)
    DB->>DB: tx.employee.findFirst(id=employeeId, tenantId, isDeleted=false)
    alt employee is null
        Service-->>Client: 422 ValidationError Employee not found
    end

    DB->>DB: tx.employeeOrganizationAssignment.findMany(isActive=true, isDeleted=false)
    alt activeAssignments exist and none in accessibleOrganizationIds
        Service-->>Client: 403 ForbiddenError
    else activeAssignments empty and not canManageUnassigned
        Service-->>Client: 403 ForbiddenError
    end

    alt status is TERMINATED/RETIRED or startDate before hireDate
        Service-->>Client: 422 ValidationError
    end

    Service->>DB: validateOrganizationAndPosition(tx, tenantId, organizationId, positionId)
    alt Organization or position missing or inactive
        Service-->>Client: 422 ValidationError
    end

    opt data.isPrimary not false
        Service->>Repo: findPrimaryActive(tenantId, employeeId, tx)
        Repo->>DB: tx.employeeOrganizationAssignment.findFirst(isPrimary=true, isActive=true, isDeleted=false)
        alt currentPrimary exists
            Service-->>Client: 409 ConflictError Use transfer operation instead
        end
    end

    Service->>Repo: create(tx, assignmentData)
    Repo->>DB: tx.employeeOrganizationAssignment.create(isActive=true, include employee, organization, position)
    DB-->>Repo: assignment
    Note over Service,DB: P2002 unique violation maps to 409 ConflictError
    Service-->>Route: assignment
    Route-->>Client: 200 OK Employee assignment created successfully
```

---

### 12. `PATCH /api/v1/employee-assignments/:id`

Transfers an employee from an existing active primary assignment to a new primary assignment atomically using a `Serializable` transaction.

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Route as Transfer Assignment Route
    participant Auth as authorize
    participant Zod as createEmployeeAssignmentSchema
    participant Service as EmployeeAssignmentService
    participant Repo as EmployeeAssignmentRepository
    participant DB as Prisma Serializable Tx

    Client->>Route: PATCH /api/v1/employee-assignments/:id with JSON body
    Route->>Auth: authorize(request, EMPLOYEE_ASSIGNMENT_UPDATE)
    Auth-->>Route: currentUser

    Route->>Zod: parse(body)
    alt Invalid body
        Zod-->>Route: throw ZodError
        Route-->>Client: 422 Validation failed
    end
    Zod-->>Route: data

    Route->>Service: transferAssignmentById(tenantId, assignmentId, data, accessibleOrganizationIds)
    Service->>Repo: findById(tenantId, assignmentId)
    Repo->>DB: prisma.employeeOrganizationAssignment.findFirst(id, tenantId, isDeleted=false)
    alt assignment missing, inactive, or not primary
        Service-->>Client: 422 ValidationError Active primary assignment not found
    end

    Service->>Service: transferAssignment(tenantId, employeeId, data, accessibleOrganizationIds, assignmentId)
    alt destination organizationId not in accessibleOrganizationIds
        Service-->>Client: 403 ForbiddenError
    end

    Service->>DB: prisma.$transaction(tx, isolationLevel=Serializable)
    DB->>DB: tx.employee.findFirst(id, tenantId, isDeleted=false)
    alt Employee missing, TERMINATED/RETIRED, or startDate before hireDate
        Service-->>Client: 422 ValidationError
    end

    Service->>DB: validateOrganizationAndPosition(tx, tenantId, data.organizationId, data.positionId)
    Service->>Repo: findPrimaryActive(tenantId, employeeId, tx)
    Repo->>DB: tx.employeeOrganizationAssignment.findFirst(isPrimary=true, isActive=true, isDeleted=false)

    alt currentPrimary missing or startDate before currentPrimary.startDate
        Service-->>Client: 422 ValidationError
    else currentPrimary.organizationId not in accessibleOrganizationIds
        Service-->>Client: 403 ForbiddenError
    else currentPrimary.id not equal to assignmentId
        Service-->>Client: 409 ConflictError Assignment has changed
    end

    Service->>Repo: update(tx, tenantId, currentPrimary.id, isActive=false, isPrimary=false, endDate=data.startDate)
    Repo->>DB: tx.employeeOrganizationAssignment.updateMany and findFirstOrThrow
    Service->>Repo: create(tx, tenantId, employeeId, organizationId, positionId, startDate, isPrimary=true)
    Repo->>DB: tx.employeeOrganizationAssignment.create(...)
    DB-->>Repo: new primary assignment
    Note over Service,DB: P2002 or P2034 serialization failure maps to 409 ConflictError
    Service-->>Route: assignment
    Route-->>Client: 200 OK Employee transferred successfully
```

---

### 13. `DELETE /api/v1/employee-assignments/:id`

Ends an active assignment (`isActive = false`, `isPrimary = false`, `endDate = data.endDate`) while preserving assignment history.

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Route as End Assignment Route
    participant Auth as authorize
    participant Zod as endEmployeeAssignmentSchema
    participant Service as EmployeeAssignmentService
    participant Repo as EmployeeAssignmentRepository
    participant DB as Prisma Transaction

    Client->>Route: DELETE /api/v1/employee-assignments/:id with endDate
    Route->>Auth: authorize(request, EMPLOYEE_ASSIGNMENT_END)
    Auth-->>Route: currentUser

    Route->>Zod: parse(body)
    alt Invalid endDate
        Zod-->>Route: throw ZodError
        Route-->>Client: 422 Validation failed
    end
    Zod-->>Route: data

    Route->>Service: endAssignment(tenantId, assignmentId, data, accessibleOrganizationIds)
    Service->>DB: prisma.$transaction(tx)
    DB->>DB: tx.employeeOrganizationAssignment.findFirst(id=assignmentId, tenantId, isDeleted=false, isActive=true)
    alt assignment is null
        Service-->>Client: 422 ValidationError Active employee assignment not found
    end

    alt assignment.organizationId not in accessibleOrganizationIds
        Service-->>Client: 403 ForbiddenError
    end

    alt data.endDate before assignment.startDate
        Service-->>Client: 422 ValidationError End date cannot precede start date
    end

    Service->>Repo: update(tx, tenantId, assignmentId, isActive=false, isPrimary=false, endDate=data.endDate)
    Repo->>DB: tx.employeeOrganizationAssignment.updateMany and findFirstOrThrow
    DB-->>Repo: ended assignment
    Service-->>Route: assignment
    Route-->>Client: 200 OK Employee assignment ended successfully
```
