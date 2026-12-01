-- =============================================================================
-- Migration: 20261201_fair_store_rep_gate_and_browse_tudo_balance.sql
--
-- Objetivo:
--   1. Em `calc_marketplace_item_score`: escalar o bônus de reputação da loja
--      (8%) conforme o engajamento próprio do item (100% se tem vendas/reviews,
--      50% se tem views/favoritos, 20% se está totalmente zerado). Isso impede
--      que planos/produtos/serviços com 0 vendas e 0 views de uma loja grande
--      passem na frente de itens com engajamento real de outras lojas.
--   2. Em `browse_marketplace_by_score`: quando `p_type = 'tudo'`, limitar a
--      fatia de lojas (`loja`) para que dezenas de lojas não ocupem o LIMIT
--      inteiro e empurrem produtos, serviços e assinaturas para fora da página.
--   3. Recalcular todos os scores via `recalculate_marketplace_rolling_windows()`.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.calc_marketplace_item_score(
  p_recent_30d INTEGER,
  p_views INTEGER,
  p_favorites INTEGER,
  p_created_at TIMESTAMPTZ,
  p_rating NUMERIC,
  p_total_sales INTEGER DEFAULT 0,
  p_recent_7d INTEGER DEFAULT 0,
  p_store_reputation NUMERIC DEFAULT 0,
  p_sales_30d_cap NUMERIC DEFAULT 30.0,
  p_total_sales_cap NUMERIC DEFAULT 100.0
)
RETURNS NUMERIC
LANGUAGE sql
STABLE
PARALLEL SAFE
SET search_path = public, pg_temp
AS $$
  SELECT round(
    LEAST(1.0, GREATEST(0.0,
      -- 42% vendas/agendamentos/assinaturas nos últimos 30 dias (logarítmico)
      0.42 * LEAST(ln(1.0 + GREATEST(coalesce(p_recent_30d, 0), 0)) / ln(1.0 + GREATEST(p_sales_30d_cap, 1.0)), 1.0) +
      -- 10% impulso nos últimos 7 dias (satura ~10)
      0.10 * LEAST(ln(1.0 + GREATEST(coalesce(p_recent_7d, 0), 0)) / ln(11.0), 1.0) +
      -- 10% histórico total (logarítmico)
      0.10 * LEAST(ln(1.0 + GREATEST(coalesce(p_total_sales, 0), 0)) / ln(1.0 + GREATEST(p_total_sales_cap, 1.0)), 1.0) +
      -- 15% avaliação real (0..5)
      0.15 * LEAST(GREATEST(coalesce(p_rating, 0), 0), 5.0)::numeric / 5.0 +
      -- 10% engajamento (6% views + 4% favoritos, logarítmico)
      0.06 * LEAST(ln(1.0 + GREATEST(coalesce(p_views, 0), 0)) / ln(301.0), 1.0) +
      0.04 * LEAST(ln(1.0 + GREATEST(coalesce(p_favorites, 0), 0)) / ln(21.0), 1.0) +
      -- 8% reputação da loja escalada pelo mérito próprio do item
      (
        CASE
          WHEN coalesce(p_recent_30d, 0) > 0 OR coalesce(p_total_sales, 0) > 0 OR coalesce(p_rating, 0) > 0 THEN 0.08
          WHEN coalesce(p_views, 0) > 0 OR coalesce(p_favorites, 0) > 0 THEN 0.04
          ELSE 0.016
        END
      ) * LEAST(GREATEST(coalesce(p_store_reputation, 0), 0), 1.0) +
      -- 5% frescor moderado (cold-start sem superar quem tem engajamento real)
      CASE
        WHEN p_created_at IS NOT NULL AND p_created_at > now() - interval '7 days' THEN 0.05
        WHEN p_created_at IS NOT NULL AND p_created_at > now() - interval '30 days' THEN 0.025
        ELSE 0.0
      END
    ))::numeric,
    4
  );
$$;

CREATE OR REPLACE FUNCTION public.browse_marketplace_by_score(
  p_type TEXT DEFAULT 'produtos',
  p_limit INT DEFAULT 20,
  p_cursor_score REAL DEFAULT NULL,
  p_cursor_id UUID DEFAULT NULL,
  p_partner_ids UUID[] DEFAULT NULL,
  p_store_ids UUID[] DEFAULT NULL
)
RETURNS TABLE (
  item_type TEXT,
  id UUID,
  score REAL,
  created_at TIMESTAMPTZ,
  partner_id UUID,
  store_id UUID
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN QUERY
  WITH stores_ranked AS (
    SELECT
      'loja'::TEXT AS item_type,
      st.id,
      (COALESCE(st.marketplace_reputation, 0)::REAL
        * CASE WHEN st.is_showcase_active = false THEN 0.01::REAL ELSE 1.0::REAL END
        * COALESCE(public.mp_store_risk_rank_multiplier(st.risk_score), 1.0::REAL)
      )::REAL AS score,
      st.created_at,
      st.partner_id,
      st.id AS store_id
    FROM public.stores st
    JOIN public.partners pt ON pt.id = st.partner_id
    WHERE p_type IN ('tudo', 'vitrines')
      AND st.is_active = true
      AND NOT COALESCE(public.mp_store_risk_is_hidden(st.risk_score), false)
      AND NOT COALESCE(public.mp_is_showcase_suspended(st.showcase_suspended_at, st.showcase_suspended_until, pt.showcase_suspended_at, pt.showcase_suspended_until), false)
      AND (p_partner_ids IS NULL OR st.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR st.id = ANY(p_store_ids))
    ORDER BY score DESC, st.id DESC
    LIMIT CASE WHEN p_type = 'tudo' THEN LEAST(greatest(p_limit, 1), 12) ELSE greatest(p_limit, 1) END
  ),
  combined AS (
    SELECT
      'produto'::TEXT AS item_type,
      p.id,
      (COALESCE(p.marketplace_score, 0)::REAL
        * CASE WHEN st.is_showcase_active = false THEN 0.01::REAL ELSE 1.0::REAL END
        * COALESCE(public.mp_store_risk_rank_multiplier(st.risk_score), 1.0::REAL)
      )::REAL AS score,
      p.created_at,
      p.partner_id,
      p.store_id
    FROM public.products p
    JOIN public.partners pt ON pt.id = p.partner_id
    LEFT JOIN public.stores st ON st.id = p.store_id
    WHERE p_type IN ('tudo', 'produtos')
      AND p.is_active = true
      AND p.deleted_at IS NULL
      AND p.show_in_marketplace = true
      AND NOT COALESCE(public.mp_store_risk_is_hidden(st.risk_score), false)
      AND NOT COALESCE(public.mp_is_showcase_suspended(st.showcase_suspended_at, st.showcase_suspended_until, pt.showcase_suspended_at, pt.showcase_suspended_until), false)
      AND (p_partner_ids IS NULL OR p.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR (p.store_id IS NOT NULL AND p.store_id = ANY(p_store_ids)))

    UNION ALL

    SELECT
      'servico'::TEXT,
      s.id,
      (COALESCE(s.marketplace_score, 0)::REAL
        * CASE WHEN st.is_showcase_active = false THEN 0.01::REAL ELSE 1.0::REAL END
        * COALESCE(public.mp_store_risk_rank_multiplier(st.risk_score), 1.0::REAL)
      )::REAL,
      s.created_at,
      s.partner_id,
      s.store_id
    FROM public.services s
    JOIN public.partners pt ON pt.id = s.partner_id
    LEFT JOIN public.stores st ON st.id = s.store_id
    WHERE p_type IN ('tudo', 'servicos')
      AND s.is_active = true
      AND s.deleted_at IS NULL
      AND s.show_in_marketplace = true
      AND NOT COALESCE(public.mp_store_risk_is_hidden(st.risk_score), false)
      AND NOT COALESCE(public.mp_is_showcase_suspended(st.showcase_suspended_at, st.showcase_suspended_until, pt.showcase_suspended_at, pt.showcase_suspended_until), false)
      AND (p_partner_ids IS NULL OR s.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR (s.store_id IS NOT NULL AND s.store_id = ANY(p_store_ids)))

    UNION ALL

    SELECT
      'plano'::TEXT,
      rp.id,
      (COALESCE(rp.marketplace_score, 0)::REAL
        * CASE WHEN st.is_showcase_active = false THEN 0.01::REAL ELSE 1.0::REAL END
        * COALESCE(public.mp_store_risk_rank_multiplier(st.risk_score), 1.0::REAL)
      )::REAL,
      rp.created_at,
      rp.partner_id,
      rp.store_id
    FROM public.recurring_plans rp
    JOIN public.partners pt ON pt.id = rp.partner_id
    LEFT JOIN public.stores st ON st.id = rp.store_id
    WHERE p_type IN ('tudo', 'planos')
      AND rp.status = 'active'
      AND rp.show_in_marketplace = true
      AND NOT COALESCE(public.mp_store_risk_is_hidden(st.risk_score), false)
      AND NOT COALESCE(public.mp_is_showcase_suspended(st.showcase_suspended_at, st.showcase_suspended_until, pt.showcase_suspended_at, pt.showcase_suspended_until), false)
      AND (p_partner_ids IS NULL OR rp.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR (rp.store_id IS NOT NULL AND rp.store_id = ANY(p_store_ids)))

    UNION ALL

    SELECT sr.item_type, sr.id, sr.score, sr.created_at, sr.partner_id, sr.store_id
    FROM stores_ranked sr
  )
  SELECT c.item_type, c.id, c.score, c.created_at, c.partner_id, c.store_id
  FROM combined c
  WHERE
    p_cursor_score IS NULL
    OR p_cursor_id IS NULL
    OR (c.score < p_cursor_score OR (c.score = p_cursor_score AND c.id < p_cursor_id))
  ORDER BY c.score DESC, c.id DESC
  LIMIT greatest(p_limit, 1);
END;
$$;

SELECT public.recalculate_marketplace_rolling_windows();
