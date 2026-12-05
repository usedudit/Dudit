-- Keep soft-deleted products out of marketplace full-text search.
CREATE OR REPLACE FUNCTION public.search_marketplace_fts(p_query text, p_type text DEFAULT 'tudo'::text, p_limit integer DEFAULT 20, p_cursor_rank real DEFAULT NULL::real, p_cursor_id uuid DEFAULT NULL::uuid, p_partner_ids uuid[] DEFAULT NULL::uuid[], p_store_ids uuid[] DEFAULT NULL::uuid[], p_extra_store_terms text[] DEFAULT NULL::text[])
 RETURNS TABLE(item_type text, id uuid, rank real, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_norm TEXT;
  v_tokens TEXT[];
  v_expanded TEXT[];
  v_expanded_like TEXT[];
  v_token_prefix_like TEXT[];
  v_tsq TSQUERY;
  v_extra_norm TEXT[];
  v_extra_like TEXT[];
  v_extra_tsq TSQUERY;
BEGIN
  v_norm := public.normalize_search_text(p_query);
  IF v_norm = '' THEN RETURN; END IF;

  v_tokens := regexp_split_to_array(v_norm, '\s+');

  SELECT context.expanded_terms, context.tsq
  INTO v_expanded, v_tsq
  FROM public.build_marketplace_search_context(p_query) AS context;

  -- Padrões LIKE para pré-filtro indexável via GIN pg_trgm
  SELECT array_agg('%' || t || '%')
  INTO v_expanded_like
  FROM unnest(coalesce(v_expanded, ARRAY[]::TEXT[])) AS t
  WHERE t IS NOT NULL AND length(t) >= 2;

  SELECT array_agg(t || '%')
  INTO v_token_prefix_like
  FROM unnest(coalesce(v_tokens, ARRAY[]::TEXT[])) AS t
  WHERE t IS NOT NULL AND t <> '';

  -- Termos extras de vitrines relacionadas (ex: "pneu" -> borracharia, auto center...)
  IF p_extra_store_terms IS NOT NULL AND cardinality(p_extra_store_terms) > 0 THEN
    SELECT array_agg(DISTINCT n)
    INTO v_extra_norm
    FROM (
      SELECT public.normalize_search_text(raw_t) AS n
      FROM unnest(p_extra_store_terms) AS raw_t
    ) s
    WHERE n IS NOT NULL AND length(n) >= 2;

    IF v_extra_norm IS NOT NULL AND cardinality(v_extra_norm) > 0 THEN
      SELECT array_agg('%' || n || '%')
      INTO v_extra_like
      FROM unnest(v_extra_norm) AS n;

      BEGIN
        SELECT to_tsquery(
          'portuguese',
          string_agg('(' || replace(n, ' ', ' & ') || ')', ' | ')
        )
        INTO v_extra_tsq
        FROM unnest(v_extra_norm) AS n;
      EXCEPTION WHEN OTHERS THEN
        v_extra_tsq := NULL;
      END;
    END IF;
  END IF;

  RETURN QUERY
  WITH combined AS (
    -- ── PRODUTOS ────────────────────────────────────────────────────────────
    SELECT
      'produto'::TEXT AS item_type,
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
    WHERE (p_type IN ('tudo', 'produtos'))
      AND p.is_active = TRUE
      AND p.deleted_at IS NULL
      AND p.show_in_marketplace = TRUE
      AND NOT public.mp_is_showcase_suspended(st.showcase_suspended_at, st.showcase_suspended_until, pt.showcase_suspended_at, pt.showcase_suspended_until)
      AND NOT public.mp_store_risk_is_hidden(st.risk_score)
      AND (p_partner_ids IS NULL OR p.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR (p.store_id IS NOT NULL AND p.store_id = ANY(p_store_ids)))
      -- Pré-filtro indexável (GIN fts + GIN pg_trgm em name e category)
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

    UNION ALL

    -- ── SERVIÇOS ────────────────────────────────────────────────────────────
    SELECT
      'servico'::TEXT,
      s.id,
      s.created_at,
      s.partner_id,
      s.store_id,
      public.mp_compute_search_rank(
        s.name, v_norm, v_tokens, v_expanded,
        s.mp_search_category_text, s.mp_search_subcategory_text,
        s.fts, v_tsq, s.marketplace_score, s.rating, s.bookings_last_30_days, s.created_at
      ) * public.mp_store_risk_rank_multiplier(st.risk_score)
    FROM public.services s
    JOIN public.partners pt ON pt.id = s.partner_id
    LEFT JOIN public.stores st ON st.id = s.store_id
    WHERE (p_type IN ('tudo', 'servicos'))
      AND s.is_active = TRUE
      AND s.deleted_at IS NULL
      AND s.show_in_marketplace = TRUE
      AND NOT public.mp_is_showcase_suspended(st.showcase_suspended_at, st.showcase_suspended_until, pt.showcase_suspended_at, pt.showcase_suspended_until)
      AND NOT public.mp_store_risk_is_hidden(st.risk_score)
      AND (p_partner_ids IS NULL OR s.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR (s.store_id IS NOT NULL AND s.store_id = ANY(p_store_ids)))
      -- Pré-filtro indexável (GIN fts + GIN pg_trgm em name e category)
      AND (
        (v_tsq IS NOT NULL AND s.fts @@ v_tsq)
        OR public.normalize_search_text(s.name) LIKE v_norm || '%'
        OR (v_token_prefix_like IS NOT NULL AND public.normalize_search_text(s.name) LIKE ANY(v_token_prefix_like))
        OR (length(v_norm) >= 2 AND (
          public.normalize_search_text(s.name) % v_norm
          OR v_norm <% public.normalize_search_text(s.name)
        ))
        OR (v_expanded_like IS NOT NULL AND (
          public.normalize_search_text(s.name) LIKE ANY(v_expanded_like)
          OR public.normalize_search_text(
            COALESCE(s.mp_search_category_text, ''::text) || ' '::text || COALESCE(s.mp_search_subcategory_text, ''::text)
          ) LIKE ANY(v_expanded_like)
        ))
      )
      AND public.mp_search_row_matches(
        s.name, s.mp_search_category_text, s.mp_search_subcategory_text,
        s.fts, v_tsq, v_norm, v_tokens, v_expanded
      )

    UNION ALL

    -- ── LOJAS / VITRINES ────────────────────────────────────────────────────
    SELECT
      'loja'::TEXT,
      st.id,
      st.created_at,
      st.partner_id,
      st.id AS store_id,
      (
        CASE
          WHEN public.mp_search_row_matches(
            st.name, pt.mp_search_category_text, NULL,
            st.fts, v_tsq, v_norm, v_tokens, v_expanded
          ) THEN
            public.mp_compute_search_rank(
              st.name, v_norm, v_tokens, v_expanded,
              pt.mp_search_category_text, NULL,
              st.fts, v_tsq, st.marketplace_reputation, st.rating, st.completed_orders_count, st.created_at
            )
          ELSE
            -- Match via termo relacionado (ex: "pneu" -> borracharia): rank levemente menor que match direto
            (
              0.42
              + LEAST(COALESCE(st.marketplace_reputation, 0), 1)::REAL * 0.06
              + LEAST(COALESCE(st.rating, 0), 5)::REAL / 5.0 * 0.04
            )::REAL
        END
      ) * public.mp_store_risk_rank_multiplier(st.risk_score)
    FROM public.stores st
    JOIN public.partners pt ON pt.id = st.partner_id
    WHERE (p_type IN ('tudo', 'vitrines'))
      AND st.is_active = TRUE
      AND NOT public.mp_is_showcase_suspended(st.showcase_suspended_at, st.showcase_suspended_until, pt.showcase_suspended_at, pt.showcase_suspended_until)
      AND NOT public.mp_store_risk_is_hidden(st.risk_score)
      AND (p_partner_ids IS NULL OR st.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR st.id = ANY(p_store_ids))
      AND (
        (
          (
            (v_tsq IS NOT NULL AND st.fts @@ v_tsq)
            OR public.normalize_search_text(st.name) LIKE v_norm || '%'
            OR (v_token_prefix_like IS NOT NULL AND public.normalize_search_text(st.name) LIKE ANY(v_token_prefix_like))
            OR (length(v_norm) >= 2 AND (
              public.normalize_search_text(st.name) % v_norm
              OR v_norm <% public.normalize_search_text(st.name)
            ))
            OR (v_expanded_like IS NOT NULL AND (
              public.normalize_search_text(st.name) LIKE ANY(v_expanded_like)
              OR public.normalize_search_text(COALESCE(pt.mp_search_category_text, '')) LIKE ANY(v_expanded_like)
            ))
          )
          AND public.mp_search_row_matches(
            st.name, pt.mp_search_category_text, NULL,
            st.fts, v_tsq, v_norm, v_tokens, v_expanded
          )
        )
        OR (
          v_extra_norm IS NOT NULL AND (
            (v_extra_tsq IS NOT NULL AND st.fts @@ v_extra_tsq)
            OR (v_extra_like IS NOT NULL AND (
              public.normalize_search_text(st.name) LIKE ANY(v_extra_like)
              OR public.normalize_search_text(COALESCE(pt.mp_search_category_text, '')) LIKE ANY(v_extra_like)
            ))
          )
        )
      )

    UNION ALL

    -- ── PLANOS RECORRENTES ──────────────────────────────────────────────────
    SELECT
      'plano'::TEXT,
      rp.id,
      rp.created_at,
      rp.partner_id,
      rp.store_id,
      public.mp_compute_search_rank(
        rp.name, v_norm, v_tokens, v_expanded,
        NULL, NULL,
        rp.fts, v_tsq, rp.marketplace_score, 0, rp.signups_last_30_days, rp.created_at
      ) * public.mp_store_risk_rank_multiplier(st.risk_score)
    FROM public.recurring_plans rp
    JOIN public.partners pt ON pt.id = rp.partner_id
    LEFT JOIN public.stores st ON st.id = rp.store_id
    WHERE (p_type IN ('tudo', 'planos'))
      AND rp.status = 'active'
      AND rp.show_in_marketplace = TRUE
      AND NOT public.mp_is_showcase_suspended(st.showcase_suspended_at, st.showcase_suspended_until, pt.showcase_suspended_at, pt.showcase_suspended_until)
      AND NOT public.mp_store_risk_is_hidden(st.risk_score)
      AND (p_partner_ids IS NULL OR rp.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR (rp.store_id IS NOT NULL AND rp.store_id = ANY(p_store_ids)))
      AND (
        (v_tsq IS NOT NULL AND rp.fts @@ v_tsq)
        OR public.normalize_search_text(rp.name) LIKE v_norm || '%'
        OR (v_token_prefix_like IS NOT NULL AND public.normalize_search_text(rp.name) LIKE ANY(v_token_prefix_like))
        OR (length(v_norm) >= 2 AND (
          public.normalize_search_text(rp.name) % v_norm
          OR v_norm <% public.normalize_search_text(rp.name)
        ))
        OR (v_expanded_like IS NOT NULL AND public.normalize_search_text(rp.name) LIKE ANY(v_expanded_like))
      )
      AND public.mp_search_row_matches(
        rp.name, NULL, NULL,
        rp.fts, v_tsq, v_norm, v_tokens, v_expanded
      )
  ),
  diversified AS (
    SELECT
      c.*,
      row_number() OVER (
        PARTITION BY COALESCE(c.store_id::text, c.partner_id::text)
        ORDER BY c.rank DESC, c.id DESC
      ) AS seller_row
    FROM combined c
  )
  SELECT d.item_type, d.id, d.rank, d.created_at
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
$function$
