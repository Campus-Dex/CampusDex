-- Admin account deletion: the two FKs that still block a profile delete.
-- Everything else pointing at profiles(id) is already CASCADE or SET NULL;
-- these two were NO ACTION, so deleting a user who had ever been audited or
-- had verified an external certificate failed with a foreign key violation.
-- Both columns are nullable, so SET NULL keeps the audit row and the
-- certificate, just without the (now deleted) actor.

ALTER TABLE public.audit_logs
  DROP CONSTRAINT audit_logs_user_id_fkey,
  ADD CONSTRAINT audit_logs_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.certificates_external
  DROP CONSTRAINT certificates_external_verified_by_fkey,
  ADD CONSTRAINT certificates_external_verified_by_fkey
    FOREIGN KEY (verified_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
