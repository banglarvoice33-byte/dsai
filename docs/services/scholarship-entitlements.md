# Scholarship and Student Entitlements

## Purpose
Scholarship application intake/review and student entitlement/usage status.

## Data model
`student_scholarship_applications`, `student_scholarship_programs`, `student_pro_entitlements`, `student_pro_usage_counters`.

## Verified tRPC procedures
- `scholarship.status` — protected query.
- `scholarship.application` — protected query.
- `scholarship.submit` — protected mutation; language, country, institution, verification method, optional evidence hash and literal `ageAttested18Plus: true`.
- `scholarship.consume` — protected mutation; units 1–10.
- `admin.scholarship.list` — admin query.
- `admin.scholarship.review` — admin mutation; application ID, review status and optional reviewer note.

## UI
Application status, submit/review forms, entitlement/usage summary, pending/in-review/approved/rejected states. Never infer approval from a submitted application.

## Permissions and validation
User reads/submits own application; admin reviews. Age attestation must be explicit. Do not collect/store identity documents unless a verified secure evidence workflow exists.

## Audit/analytics
Application and reviewer metadata are persisted. Do not expose reviewer-only notes to applicant unless API response explicitly allows it.

## Acceptance criteria
Correct applicant/admin separation, explicit status, quota from server, no fake scholarship seats or approvals, accessible bilingual forms.
