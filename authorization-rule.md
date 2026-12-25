1. super_admin is the only universal bypass role. It can bypass missing permissions and role restrictions.
2. Explicit DENY policies still block super_admin.
3. For every other role, a matching ALLOW is required.
4. DENY always takes precedence over ALLOW, regardless of role hierarchy or permission source.
5. Other admin roles do not receive automatic bypass privileges.