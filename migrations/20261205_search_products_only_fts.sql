-- Product-only fast path for marketplace text search.
-- It preserves the product branch's filters, rank and seller diversity from
-- search_marketplace_fts while avoiding planning/scanning the service, store,
-- and recurring-plan branches when the caller asks only for products.
CREATE OR REPLACE FUNCTION public.search_marketplace_products_fts(
  p_query text,
  p_limit integer DEFAULT 20,
  p_cursor_rank real DEFAULT NULL,
  p_cursor_id uuid DEFAULT NULL,
  p_partner_ids uuid[] DEFAULT NULL,
  p_store_ids uuid[] DEFAULT NULL
)
RETURNS TABLE(item_type text, id uuid, rank real, created_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_norm text;
  v_tokens text[];
  v_expanded text[];
  v_expanded_like text[];
  v_token_prefix_like text[];
  v_tsq tsquery;
BEGIN
  v_norm := public.normalize_search_text(p_query);
  IF v_norm = '' THEN RETURN; END IF;

  v_tokens := regexp_split_to_array(v_norm, '\s+');

  SELECT context.expanded_terms, context.tsq
  INTO v_expanded, v_tsq
  FROM public.build_marketplace_search_context(p_query) AS context;

  SELECT array_agg('%' || term || '%')
  INTO v_expanded_like
  FROM unnest(coalesce(v_expanded, ARRAY[]::text[])) AS term
  WHERE term IS NOT NULL AND length(term) >= 2;

  SELECT array_agg(token || '%')
  INTO v_token_prefix_like
  FROM unnest(coalesce(v_tokens, ARRAY[]::text[])) AS token
  WHERE token IS NOT NULL AND token <> '';

  RETURN QUERY
  WITH product_hits AS (
    SELECT
      p.id,
      p.created_at,
      p.partner_id,
      p.store_id,
      public.mp_compute_search_rank(
        p.name, v_norm, v_tokens, v_expanded,
        p.mp_search_category_text, p.mp_search_subcategory_text,
        p.fts, v_tsq, p.marketplace_score, p.rating, p.sales_last_30_days, p.created_at
      ) * public.mp_store_risk_rank_multiplier(st.risk_score) AS rank
    FROM public.products p
    JOIN public.partners pt ON pt.id = p.partner_id
    LEFT JOIN public.stores st ON st.id = p.store_id
    WHERE p.is_active = TRUE
      AND p.deleted_at IS NULL
      AND p.show_in_marketplace = TRUE
      AND NOT public.mp_is_showcase_suspended(
        st.showcase_suspended_at, st.showcase_suspended_until,
        pt.showcase_suspended_at, pt.showcase_suspended_until
      )
      AND NOT public.mp_store_risk_is_hidden(st.risk_score)
      AND (p_partner_ids IS NULL OR p.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR (p.store_id IS NOT NULL AND p.store_id = ANY(p_store_ids)))
      AND (
        (v_tsq IS NOT NULL AND p.fts @@ v_tsq)
        OR public.normalize_search_text(p.name) LIKE v_norm || '%'
        OR (v_token_prefix_like IS NOT NULL AND public.normalize_search_text(p.name) LIKE ANY(v_token_prefix_like))
        OR (length(v_norm) >= 2 AND (
          public.normalize_search_text(p.name) % v_norm
          OR v_norm <% public.normalize_search_text(p.name)
        ))
        OR (v_expanded_like IS NOT NULL AND (
          public.normalize_search_text(p.name) LIKE ANY(v_expanded_like)
          OR public.normalize_search_text(
            COALESCE(p.mp_search_category_text, ''::text) || ' '::text || COALESCE(p.mp_search_subcategory_text, ''::text)
          ) LIKE ANY(v_expanded_like)
        ))
      )
      AND public.mp_search_row_matches(
        p.name, p.mp_search_category_text, p.mp_search_subcategory_text,
        p.fts, v_tsq, v_norm, v_tokens, v_expanded
      )
  ), diversified AS (
    SELECT
      h.*,
      row_number() OVER (
        PARTITION BY COALESCE(h.store_id::text, h.partner_id::text)
        ORDER BY h.rank DESC, h.id DESC
      ) AS seller_row
    FROM product_hits h
  )
  SELECT 'produto'::text, d.id, d.rank, d.created_at
  FROM diversified d
  WHERE d.seller_row <= 3
    AND (
      p_cursor_rank IS NULL
      OR p_cursor_id IS NULL
      OR (d.rank < p_cursor_rank OR (d.rank = p_cursor_rank AND d.id < p_cursor_id))
    )
  ORDER BY d.rank DESC, d.id DESC
  LIMIT greatest(p_limit, 1);
END;
$function$;
