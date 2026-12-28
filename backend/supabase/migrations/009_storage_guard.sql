-- Defense in depth: deny any browser/mobile client access to report objects,
-- even if an unrelated permissive storage policy is present.
BEGIN;
REVOKE ALL ON public.profiles, public.audit_logs, public.hospitals, public.hospital_staff,
  public.doctors, public.patient_links, public.medical_reports, public.access_grants FROM PUBLIC;
DROP POLICY IF EXISTS cryptohealth_client_storage_guard ON storage.objects;
CREATE POLICY cryptohealth_client_storage_guard ON storage.objects
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (bucket_id <> 'medical-reports')
  WITH CHECK (bucket_id <> 'medical-reports');
UPDATE storage.buckets SET public = false, file_size_limit = 20971520
  WHERE id = 'medical-reports';
COMMIT;
