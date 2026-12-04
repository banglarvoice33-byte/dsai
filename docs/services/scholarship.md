# Scholarship and Student Entitlements

## Purpose and primary user job
Provide scholarship program information, accept eligibility/application details and support review by authorized administrators. Public page: `/scholarship`; admin review: `/admin/scholarship`.

## Roles
Public visitor can read public program information. Authenticated member can view/submit own application and consume eligible usage. Admin can review applications and record decision.

## Data model
Public `student_scholarship_programs`, `student_scholarship_applications`, `student_pro_entitlements`, `student_pro_usage_counters`. Application includes country, institution, verification method, evidence hash, age attestation, status, reviewer and review note.

## API endpoints
tRPC `scholarship.status`, `application`, `submit`, `consume`; admin `admin.scholarship.list/review`.

## UI screens and states
Program directory, application form, eligibility/verification explanation, application status and admin review. States: not eligible, not applied, pending, in review, approved, rejected, quota exhausted and unavailable.

## Permissions and validation
Member reads/writes only own application; admin review only. Submission schema requires `ageAttested18Plus: true`, bounded country/institution and supported verification method. Do not infer or store more sensitive information than needed.

## Error handling
Explain validation, duplicate submission, review pending and quota separately. Do not imply approval before admin review.

## Audit and analytics
Application submit, review decision, entitlement change and usage consumption; record reviewer identity and reason.

## Connector/agent dependencies
Manual review and optional verification assertions. External identity verification is not assumed.

## Acceptance criteria
- Member cannot read another application or review their own as admin.
- 18+ attestation is enforced server-side.
- Program seat/entitlement counters are transactionally consistent.
- Admin decision is auditable and reflected in user UI.
