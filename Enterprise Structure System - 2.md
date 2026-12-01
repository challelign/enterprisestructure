# Enterprise Structure System

# Security & Authorization Learning Guide

Author: Challelign Tilahun

Current Progress:

```text
Completed Through Step 27

Next Start Point:
Step 28 - Organization Scope Authorization
```

---

# Chapter 1 - Understanding The Big Picture

Before building code, understand the problem.

Imagine a government system.

Example:

```text
Ministry of Agriculture
    ↓
Amhara Region
    ↓
Bahir Dar Zone
    ↓
Bahir Dar Woreda
```

Users exist at every level.

Example:

```text
Federal Admin

Regional Manager

Zone Supervisor

Woreda Inspector
```

Question:

Can every user access everything?

Answer:

NO

````

If every user can access everything:

```text
Security Risk
Data Leakage
Unauthorized Changes
Compliance Failure
````

Therefore we need:

```text
Authentication
Authorization
Auditing
```

---

# Chapter 2 - Authentication

Question:

```text
Who is this user?
```

Authentication answers:

```text
Identity
```

Example:

```text
Email:
admin@moa.gov.et

Password:
********
```

System verifies:

```text
Is this user real?
```

If yes:

```text
User is authenticated
```

---

# Authentication Workflow

```text
Login Request
    ↓
Find User
    ↓
Verify Password
    ↓
Generate JWT
    ↓
Create Session
    ↓
Return Token
```

---

# Why JWT Exists

Without JWT:

```text
Every request must query database
```

Very slow.

With JWT:

```text
Login Once
Receive Token
Use Token For Requests
```

Fast and scalable.

---

# Access Token

Purpose:

```text
Short-lived authentication
```

Current:

```text
15 Minutes
```

Used for:

```text
Normal API Requests
```

---

# Refresh Token

Purpose:

```text
Generate new Access Token
```

Current:

```text
30 Days
```

Without Refresh Token:

```text
User logs in every 15 minutes
```

Bad experience.

---

# Session Management

Question:

```text
Where is the user logged in?
```

Examples:

```text
Laptop
Phone
Tablet
```

System stores:

```text
IP Address
Browser
Device Type
Country
City
```

Purpose:

```text
Track Sessions
Logout Device
Logout All Devices
```

---

# Chapter 3 - Authorization

Authentication answers:

```text
Who are you?
```

Authorization answers:

```text
What can you do?
```

Example:

```text
User A
```

Can:

```text
Read Tags
```

Cannot:

```text
Delete Tags
```

---

# Permission

Smallest security unit.

Example:

```text
tag.read
tag.create
tag.update
tag.delete
```

Think:

```text
Permission = Ability
```

---

# Why Permissions Exist

Bad Approach:

```text
User1
User2
User3
User4

Assign permissions manually
```

Impossible to manage.

Good Approach:

```text
Role
    ↓
Permissions
```

---

# Role

Role is a collection of permissions.

Example:

```text
Manager
```

contains:

```text
tag.read
tag.create
tag.update
```

Now assign:

```text
Manager
```

instead of assigning permissions individually.

---

# Current Roles

```text
Super Admin
Admin
Manager
Sub Manager
Supervisor
Inspector
Auditor
User
Public User
```

---

# Chapter 4 - Role Hierarchy

Problem:

Manager should automatically inherit lower role permissions.

Without hierarchy:

```text
Manager
```

only receives:

```text
Manager Permissions
```

Need:

```text
Manager
    ↓
Sub Manager
    ↓
Supervisor
    ↓
Inspector
    ↓
Auditor
    ↓
User
```

Inheritance:

```text
Manager receives all lower permissions
```

This is called:

```text
Role Hierarchy
```

---

# Why Hierarchy Matters

Without it:

Every role must be configured manually.

Example:

```text
Manager
100 Permissions

Supervisor
80 Permissions

Inspector
60 Permissions
```

Huge maintenance nightmare.

With hierarchy:

```text
Manager inherits everything below
```

Much simpler.

---

# Chapter 5 - Authorization Context

Question:

Every request needs:

```text
Who is this user?
What roles do they have?
What permissions do they have?
What organizations do they belong to?
```

Instead of querying database repeatedly:

Build once.

Result:

```ts
CurrentUser
```

Contains:

```text
User
Roles
Permissions
Organizations
Permission Grants
```

Used everywhere.

---

# Chapter 6 - Permission Guards

Purpose:

Protect endpoints.

Example:

```http
GET /organizations
```

Before allowing access:

Check:

```text
organization.read
```

---

# requirePermission()

Meaning:

```text
ONE permission required
```

Example:

```text
organization.read
```

Most common.

Used in:

```text
80% of APIs
```

---

# requireAnyPermission()

Meaning:

```text
Permission A
OR
Permission B
```

Example:

```text
tag.read
OR
tag.update
```

Useful when multiple roles may access same page.

---

# requireAllPermissions()

Meaning:

```text
Permission A
AND
Permission B
```

Example:

```text
user.update
AND
organization.update
```

Used for sensitive operations.

---

# Chapter 7 - Audit Logging

Question:

What happened?

Who did it?

When?

From where?

---

# Why Audit Exists

Imagine:

```text
User deletes a tag
```

Later:

```text
Who deleted it?
```

Without audit:

```text
Nobody knows
```

Disaster.

---

# Audit Records

Current events:

```text
Login
Logout
Refresh Token
Permission Checks
Role Assignment
```

Future:

```text
Tag Updates
GIS Changes
Workflow Approvals
```

---

# Safe Audit

Problem:

Audit service fails.

Should login fail?

NO.

Solution:

```ts
safeAudit()
```

Meaning:

```text
Audit failure
    ≠
Business failure
```

---

# Chapter 8 - Policy Engine

This is the brain of authorization.

Question:

```text
Can user perform action?
```

Example:

```text
tag.create
```

Engine evaluates:

```text
ALLOW
DENY
```

---

# Important Rule

```text
DENY ALWAYS WINS
```

Example:

Supervisor:

```text
ALLOW inspection.approve
```

Manager inherits Supervisor.

Manager:

```text
DENY inspection.approve
```

Result:

```text
DENIED
```

Because:

```text
DENY > ALLOW
```

---

# Chapter 9 - ABAC Foundation

RBAC:

```text
Role Based Access Control
```

Not enough.

Need:

```text
Attribute Based Access Control
```

Examples:

```text
Organization
Region
Zone
Owner
```

Permission can now contain:

```json
{
  "organizationId": "ORG001"
}
```

Meaning:

```text
Permission valid only in ORG001
```

---

# Chapter 10 - Permission Groups

Problem:

Hundreds of permissions.

Bad:

```text
Repeated everywhere
```

Solution:

Groups.

Example:

```text
USERS
ROLES
TAGS
AUDIT
ORGANIZATIONS
```

Now roles are easy to build.

---

# Chapter 11 - Role Permission Matrix

Central place controlling:

```text
Who gets what permission
```

One file controls:

```text
Public User
User
Auditor
Inspector
Supervisor
Sub Manager
Manager
Admin
Super Admin
```

---

# Current Architecture

```text
Request
    ↓
Authenticate
    ↓
Build Current User
    ↓
Role Hierarchy
    ↓
Permission Inheritance
    ↓
Policy Engine
    ↓
Permission Guard
    ↓
Audit Logging
    ↓
Business Logic
    ↓
Response
```

---

# What We Have Achieved

You have already built the foundation used by:

```text
Banking Systems
Government Systems
ERP Systems
GIS Systems
Enterprise Platforms
Large SaaS Platforms
```

This is no longer "basic login".

This is a complete security architecture.

---

# Next Learning Goal

Step 28

Organization Scope Authorization

Question:

```text
User has permission.

But WHICH organization can they access?
```

This introduces:

```text
Organization Hierarchy
Organization Tree Access
Inherited Organization Access
Data Isolation
```

and becomes the foundation for:

```text
GIS Module
Digital Tag Module
Workflow Module
Asset Module
Inspection Module
```
