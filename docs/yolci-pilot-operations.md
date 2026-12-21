# Yölçi pilot operations checklist

Status: engineering verification in progress; not a launch approval or deployment record.

## Before inviting passengers

- [ ] Review where personal data and driver documents are stored with local counsel.
- [ ] Agree on required driver documents, payment recipient, cancellation and refund rules.
- [ ] Configure a separate staging database and restricted administrator accounts.
- [ ] Back up the database; restore it into a disposable instance and record evidence.
- [ ] Review the migrations (`backend/migrations`); test upgrades on the disposable instance first.
- [ ] Configure Eskiz credentials through secret settings and obtain template approval.
- [ ] Verify SMS delivery, incorrect/expired codes, resend limits and session revocation.
- [ ] Keep console SMS and test payments disabled in production.
- [ ] Obtain payment and map provider agreements before advertising those capabilities.
- [ ] Verify Expo/EAS and store accounts; test Android/iOS permissions on physical devices.

## Release verification

- [ ] Record commit SHA, migration version, test commands and actual results.
- [ ] Test passenger sign-in, booking, cancellation and account deletion.
- [ ] Test driver document submission, approval, publishing, drafts and notifications.
- [ ] Test two passengers competing for the final seat.
- [ ] Verify anonymous and non-admin users cannot access admin records or documents.
- [ ] Give each operator the narrowest role and area that lets them work (admin → Staff), and
      check that a district operator cannot see another district's journeys, people or totals.
- [ ] Confirm the audit log records driver decisions, refunds, blocks, role changes and document
      views, with the reason given.
- [ ] Review journeys, people, history and analytics in the admin website (`/admin`) on desktop and mobile.
- [ ] Verify all displayed counts come from database records; no sample metrics in production.
- [ ] Check application health, logs, failure alerts and a support contact.

## During the invited pilot

Assign a named operator per shift, each with their own account and role rather than a shared one;
the audit log is only useful if an action points at a person. Review pending driver applications,
unanswered bookings, complaints and payment/refund discrepancies. Record incidents without copying SMS codes,
session tokens or document images into support logs. Measure booking completion, API errors,
SMS delivery failures and response times before setting wider-release targets.

## Incident and rollback

Pause new bookings when seat accounting, authentication or payments are inconsistent.
Preserve sanitized logs and affected internal record IDs. Notify the assigned operator and
reconcile existing bookings before reopening. Redeploy the last verified compatible application
release; do not downgrade the database automatically. Restore a verified backup only after
reviewing data loss and reconciling activity since the backup. Record the recovery check results.

## Current external blockers

Eskiz credentials and approved template; Expo/store credentials and device builds; payment and
map providers; legal decisions about storage, documents and money handling. No live SMS,
native app publication, external payment integration or public pilot is certified by this checklist.
