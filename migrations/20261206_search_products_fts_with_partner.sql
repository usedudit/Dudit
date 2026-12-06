-- Return the seller ID with each product hit so promotion lookup can overlap
-- with product hydration in the application without an extra REST roundtrip.
CREATE OR REPLACE FUNCTION public.search_marketplace_products_fts_with_partner(
  p_query text,
  p_limit integer DEFAULT 20,
  p_cursor_rank real DEFAULT NULL,
  p_cursor_id uuid DEFAULT NULL,
  p_partner_ids uuid[] DEFAULT NULL,
  p_store_ids uuid[] DEFAULT NULL
)
RETURNS TABLE(item_type text, id uuid, partner_id uuid, rank real, created_at timestamptz)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
  SELECT hit.item_type, hit.id, p.partner_id, hit.rank, hit.created_at
  FROM public.search_marketplace_products_fts(
    p_query, p_limit, p_cursor_rank, p_cursor_id, p_partner_ids, p_store_ids
  ) AS hit
  JOIN public.products AS p ON p.id = hit.id
$function$;
