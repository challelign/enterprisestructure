1. What real-world enterprise systems actually do
   There isn't one universal tenant architecture. Two established approaches are used.

Model A — Tenant-owned identities

Each organization manages its own users.

For example:

- MOA has its own Admin and employees.
- ARARI has its own Admin and employees.
- AMEC has its own Admin and employees.
- The same email may exist in different tenants if the system permits it.
  This is common in enterprise SaaS platforms where each customer independently manages its workforce.

Model B — Global identity with tenant memberships

One identity can belong to multiple organizations.

For example:

- One person has one global account.
- That person belongs to MOA as an Admin.
- The same person belongs to ARARI as a Manager.
- Each membership has independent permissions.
  This is common in platforms with centralized identity management and organizational federation.

Neither model is universally better. The correct choice depends on the actual business requirements. 2. My recommendation for Enterprise Structure
Based on the project we've already built, I recommend Model A: Tenant-owned identities with globally unique email and username.

Why?

Your system is intended to support independent government institutions and enterprise organizations. Each tenant should manage its own users, employees, organizations, roles, and permissions.

We can maintain global uniqueness for email and username without introducing a new identity architecture.

Your existing structure already supports this:
