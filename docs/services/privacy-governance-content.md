# Privacy, Governance, Public Content and Notifications

## Purpose and primary user job
Provide public trust/legal/help content, accept privacy/deletion requests and communicate system/user activity accurately.

## Roles
Public users read content and submit deletion requests; members see own privacy status and notifications; admins review requests and publish changelog. Notification center is not established as a unified service in the audited routes.

## Data model
Public `deletion_requests`, `data_lifecycle_events`, `changelog_entries`, `search_analytics`, `waitlist_signups`, `access_cases`; acknowledgment records in private schema. Email delivery/notification persistence model not verified.

## API endpoints
tRPC `privacy.requestDeletion`, `changelog.published`, `search.record`, `waitlist.join`, `access.list/create`, `contractAcknowledgment.status/create/list/open/markViewed/confirm`; admin deletion/changelog/search analytics procedures.

## UI screens and states
Privacy, terms, governance, evidence, about, contact, learn, developer, changelog, acknowledgment and deletion-request flows. Add notifications only after a durable event source, recipient model, preference model and delivery channel are identified.

## Permissions and validation
Deletion request requires valid email, supported scope and explicit identity confirmation. Admin updates are server-authorized. Public content must not reveal internal secrets or personal data.

## Error handling
Show request received only after persistence; distinguish pending review from completed deletion. Email/notification delivery failure must not silently mark a request completed.

## Audit and analytics
Deletion request create/review/complete, data lifecycle action, acknowledgment view/confirm, changelog publish and public search events. Minimize PII.

## Connector/agent dependencies
Contact email and existing external auth/email configuration need live verification. No push notification, email connector or real-time notification delivery is assumed from the UI alone.

## Acceptance criteria
- Privacy request is traceable to a durable record.
- Deletion execution is verified across database, storage, backups and connected systems.
- Admin review is audited.
- Public pages are accessible and correctly indexed/noindexed.
- Notification claims are shown only for actual persisted/delivered events.
