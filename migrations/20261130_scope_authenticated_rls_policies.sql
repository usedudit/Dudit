-- ==============================================================================
-- FIX: Scope authenticated-only RLS policies from TO public -> TO authenticated
-- Date: 2026-11-30 | Project: Dudit
--
-- Root cause:
--   Migration 20261103160000_restrict_public_approval_rpcs.sql revoked EXECUTE
--   on authenticated-only SECURITY DEFINER helpers (get_user_partner_ids,
--   user_has_store_access, get_user_full_context, get_address_partner_id) from
--   PUBLIC and anon, and active_store_id() is likewise restricted to
--   authenticated/service_role.
--
--   However, dozens of partner/authenticated-only RLS policies (including on
--   public.stores and public.addresses) were still defined with TO public
--   (which includes anon). Whenever an anon request hit those tables (e.g.
--   /sitemap.xml), Postgres evaluated the TO public policy for anon and raised:
--     42501: permission denied for function get_user_partner_ids
--
-- Fix:
--   Alter all TO public policies in schema public whose USING or WITH CHECK
--   expression calls any of these authenticated-only helpers so they apply
--   strictly TO authenticated. Anonymous callers remain revoked from the
--   functions and cleanly receive 0 rows under RLS instead of error 42501.
-- ==============================================================================

DO $scope_auth_rls$
DECLARE
  v_pol record;
BEGIN
  FOR v_pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND roles = ARRAY['public']::name[]
      AND (
        qual ~* '(get_user_partner_ids|user_has_store_access|get_user_full_context|get_address_partner_id|active_store_id)\s*\('
        OR with_check ~* '(get_user_partner_ids|user_has_store_access|get_user_full_context|get_address_partner_id|active_store_id)\s*\('
      )
    ORDER BY tablename, policyname
  LOOP
    EXECUTE format(
      'ALTER POLICY %I ON %I.%I TO authenticated',
      v_pol.policyname,
      v_pol.schemaname,
      v_pol.tablename
    );
  END LOOP;
END;
$scope_auth_rls$;

NOTIFY pgrst, 'reload schema';
