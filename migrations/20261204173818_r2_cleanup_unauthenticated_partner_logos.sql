BEGIN;

-- Signup logos are uploaded before the user has an auth ID, so they live under
-- users/unauthenticated/partner-logos/. Accept only that specific public media
-- prefix; all other unauthenticated objects remain unmanaged and preserved.
-- Also recognize authenticated partner logos and banners, which use the same
-- managed users/<uuid>/ namespace as the account's other R2 assets.
CREATE OR REPLACE FUNCTION public.r2_managed_key_from_value(p_value TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_key TEXT;
BEGIN
  IF p_value IS NULL OR length(p_value) > 4096 THEN
    RETURN NULL;
  END IF;

  IF p_value ~* '^https?://' AND p_value !~* '^https://(img\.dudit\.com\.br|dudit\.r2\.dev)/' THEN
    RETURN NULL;
  END IF;
  v_key := CASE
    WHEN p_value ~* '^https://' THEN regexp_replace(p_value, '^https://[^/]+/', '', 'i')
    ELSE p_value
  END;
  v_key := split_part(v_key, '?', 1);
  v_key := ltrim(v_key, '/');

  IF v_key ~ '(^|/)\.\.(/|$)' OR v_key ~ '[[:cntrl:]]' OR length(v_key) > 1024 THEN
    RETURN NULL;
  END IF;

  IF v_key !~ '^users/([0-9a-fA-F-]{36}/(erp/(attachments|contracts|invoices)/|customers/|suppliers/|orders/|billing-refunds/|service-orders/|service-orders[^/]*|serviceOrderAttachments|returns/|temp/|products/|services/|partners/|partner-logos/|partner-banners/|community-videos/)|unauthenticated/partner-logos/)[^[:cntrl:]]+$' THEN
    RETURN NULL;
  END IF;
  RETURN v_key;
END;
$$;

REVOKE ALL ON FUNCTION public.r2_managed_key_from_value(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.r2_managed_key_from_value(TEXT) TO service_role;

COMMIT;
