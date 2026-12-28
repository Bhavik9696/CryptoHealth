-- Apply after 001, 002_hospitals_and_staff, 003, 004, 007.
-- All application data access takes place through the authenticated Express API.
BEGIN;
REVOKE ALL ON public.profiles, public.audit_logs, public.hospitals, public.hospital_staff,
  public.doctors, public.patient_links, public.medical_reports, public.access_grants
  FROM anon, authenticated;
GRANT ALL ON public.profiles, public.audit_logs, public.hospitals, public.hospital_staff,
  public.doctors, public.patient_links, public.medical_reports, public.access_grants TO service_role;
-- No client may fetch or upload report ciphertext directly.
INSERT INTO storage.buckets (id, name, public) VALUES ('medical-reports', 'medical-reports', false)
ON CONFLICT (id) DO UPDATE SET public = false;
COMMIT;
