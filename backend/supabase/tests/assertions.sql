DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['profiles','audit_logs','hospitals','hospital_staff','doctors','patient_links','medical_reports','access_grants'] LOOP
    IF has_table_privilege('anon','public.'||t,'SELECT') OR has_table_privilege('authenticated','public.'||t,'SELECT') OR has_table_privilege('authenticated','public.'||t,'UPDATE') OR has_table_privilege('authenticated','public.'||t,'INSERT') THEN
      RAISE EXCEPTION 'Direct client access exists on %', t;
    END IF;
    IF NOT has_table_privilege('service_role','public.'||t,'SELECT') OR NOT has_table_privilege('service_role','public.'||t,'INSERT') THEN
      RAISE EXCEPTION 'Backend permissions missing on %',t;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid WHERE n.nspname='public' AND c.relname=t AND c.relrowsecurity) THEN
      RAISE EXCEPTION 'RLS missing on %',t;
    END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='medical-reports' AND public=false AND file_size_limit=20971520) THEN
    RAISE EXCEPTION 'Protected storage bucket is missing or misconfigured';
  END IF;
END $$;
INSERT INTO storage.objects(bucket_id,name) VALUES ('medical-reports','synthetic-test.bin');
SET ROLE authenticated;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='medical-reports') THEN RAISE EXCEPTION 'Client could read report objects'; END IF;
  BEGIN
    INSERT INTO storage.objects(bucket_id,name) VALUES ('medical-reports','unauthorized.bin');
    RAISE EXCEPTION 'Client could upload a report object';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
SET ROLE service_role;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='medical-reports') THEN RAISE EXCEPTION 'Backend cannot read report objects'; END IF;
END $$;
RESET ROLE;
