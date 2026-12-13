# Security Specification & Red Team Audit — Civil Engineering Portal (A–D & Evening)

## 1. Data Invariants
1. **Authentication & Verification**: All reads and writes require `request.auth != null` and `request.auth.token.email_verified == true`.
2. **Three-Tier RBAC (`admin` vs `rep` vs `student/viewer`)**:
   - **Admin (`isAdmin()`)**: Full read/write across settings (single section or all sections), rosters, CSV imports, student edits, section transfers, removals, and role grants (`/staffAccess`, `/admins`).
   - **Representative (`isRep()`)**: Read access to `/students`, `/groups`, `/settings`, and `/studentPrivate` for exporting official department lists, plus standard student participation if whitelisted in `/participants/{uid}`. Cannot write settings, rosters, or roles.
   - **Whitelisted Student (`isWhitelistedParticipant()`)**: Can create/join/invite/leave groups strictly within their assigned section when open.
   - **Non-Whitelisted Viewer**: Read-only access to `/groups`, `/students`, `/settings`; zero write privileges.
3. **Self-Role Escalation Prevention**: Users can only materialize `/admins/{uid}` with `role` matching a verified `/staffAccess/{emailHash}` document created by an Admin (`emailLower == request.auth.token.email.lower()`).
4. **Section Isolation & Group Integrity**: Groups must belong to `A | B | C | D | M`, follow `^[ABCDM]-([1-9]|[1-2][0-9]|30)$`, and enforce 1..4 members.
5. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`, and `createdAt` is immutable on updates.

## 2. The "Dirty Dozen" Attack Payloads
1. Unauthenticated read/write to `/groups/grp_1` -> `PERMISSION_DENIED`.
2. Unverified email token pretending to be admin email `amer1022585@gmail.com` -> `PERMISSION_DENIED`.
3. Representative (`rep`) attempting to edit `/settings/activeTask_A`, delete `/students/st_1`, or grant admin role -> `PERMISSION_DENIED`.
4. Student attempting to create `/admins/{uid}` without a matching Admin-created `/staffAccess/{emailHash}` -> `PERMISSION_DENIED`.
5. Representative attempting to materialize `/admins/{uid}` with `role: 'admin'` when `/staffAccess` only grants `role: 'rep'` -> `PERMISSION_DENIED`.
6. Non-whitelisted signed-in user attempting to create a group or send a join request -> `PERMISSION_DENIED`.
7. Student reading another student's `/rosterAccess/{otherEmailHash}` or `/studentPrivate/{otherId}` -> `PERMISSION_DENIED`.
8. Student running `list` on `/studentPrivate`, `/rosterAccess`, or `/staffAccess` -> `PERMISSION_DENIED`.
9. Shadow update adding `canParticipate: true` on `/students/{id}` -> `PERMISSION_DENIED`.
10. Whitelisted student from Section A creating/joining a group in Section B -> `PERMISSION_DENIED`.
11. Student creating a group with 5 members (`memberIds.size() == 5`) -> `PERMISSION_DENIED`.
12. Student modifying `createdAt`, forging `updatedAt`, or injecting a 1.5KB string -> `PERMISSION_DENIED`.
