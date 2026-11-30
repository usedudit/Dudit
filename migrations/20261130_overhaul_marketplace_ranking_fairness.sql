-- =============================================================================
-- Migration: 20261130_overhaul_marketplace_ranking_fairness.sql
--
-- Objetivo: Tornar o ranqueamento do marketplace (produtos, serviços, planos e
-- vitrines/lojas) justo, meritocrático e imune a distorções:
--   1. Nova função unificada `calc_marketplace_item_score` com curvas
--      logarítmicas ln(1+x) + frescor moderado (5% aditivo, sem 1.25x).
--      Mantém `calc_product/service/plan_marketplace_score` (5 args) como
--      wrappers compatíveis para qualquer chamada legada.
--   2. Nova `calc_store_marketplace_reputation_v2` unificada (não penaliza
--      quem vende só produto ou só serviço), avaliação ponderada por nº real
--      de reviews (Bayesian), catálogo vivo/atualizado, e cancellation_rate
--      apenas para cancelamentos pós-pagamento (paid_at IS NOT NULL).
--   3. Trigger de reviews recalcula imediatamente marketplace_score e
--      marketplace_reputation.
--   4. `recalculate_marketplace_rolling_windows()` considera apenas pedidos
--      'Vitrine Online', recalcula reputação das lojas antes dos itens e roda
--      automaticamente a cada 6 horas via pg_cron.
--   5. `browse_marketplace_by_score` filtra deleted_at IS NULL e vitrines
--      suspensas pelo admin.
--   6. Sincroniza ratings reais a partir de reviews e executa backfill completo.
-- =============================================================================

-- 1. Função unificada de score de itens (produtos, serviços e planos) [0..1]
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
      -- 8% reputação da loja
      0.08 * LEAST(GREATEST(coalesce(p_store_reputation, 0), 0), 1.0) +
      -- 5% frescor moderado (cold-start sem jamais superar quem vende)
      CASE
        WHEN p_created_at IS NOT NULL AND p_created_at > now() - interval '7 days' THEN 0.05
        WHEN p_created_at IS NOT NULL AND p_created_at > now() - interval '30 days' THEN 0.025
        ELSE 0.0
      END
    ))::numeric,
    4
  );
$$;

-- Wrappers backwards-compatible (5 args) delegando para a nova fórmula
CREATE OR REPLACE FUNCTION public.calc_product_marketplace_score(
  p_sales_30d INTEGER,
  p_views_30d INTEGER,
  p_favorites INTEGER,
  p_created_at TIMESTAMPTZ,
  p_rating NUMERIC
)
RETURNS NUMERIC
LANGUAGE sql
STABLE
PARALLEL SAFE
SET search_path = public, pg_temp
AS $$
  SELECT public.calc_marketplace_item_score(
    p_sales_30d, p_views_30d, p_favorites, p_created_at, p_rating, 0, 0, 0, 30.0, 100.0
  );
$$;

CREATE OR REPLACE FUNCTION public.calc_service_marketplace_score(
  p_bookings_30d INTEGER,
  p_views INTEGER,
  p_favorites INTEGER,
  p_created_at TIMESTAMPTZ,
  p_rating NUMERIC
)
RETURNS NUMERIC
LANGUAGE sql
STABLE
PARALLEL SAFE
SET search_path = public, pg_temp
AS $$
  SELECT public.calc_marketplace_item_score(
    p_bookings_30d, p_views, p_favorites, p_created_at, p_rating, 0, 0, 0, 30.0, 100.0
  );
$$;

CREATE OR REPLACE FUNCTION public.calc_plan_marketplace_score(
  p_signups_30d INTEGER,
  p_views INTEGER,
  p_favorites INTEGER,
  p_created_at TIMESTAMPTZ,
  p_rating NUMERIC
)
RETURNS NUMERIC
LANGUAGE sql
STABLE
PARALLEL SAFE
SET search_path = public, pg_temp
AS $$
  SELECT public.calc_marketplace_item_score(
    p_signups_30d, p_views, p_favorites, p_created_at, p_rating, 0, 0, 0, 20.0, 50.0
  );
$$;

-- 2. Nova fórmula unificada de reputação de loja [0..1]
CREATE OR REPLACE FUNCTION public.calc_store_marketplace_reputation_v2(
  p_total_sales INTEGER,
  p_sales_30d INTEGER,
  p_rating NUMERIC,
  p_reviews_count INTEGER,
  p_catalog_activity NUMERIC,
  p_cancellation_rate NUMERIC,
  p_fault_rate NUMERIC DEFAULT 0
)
RETURNS NUMERIC
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = public, pg_temp
AS $$
  SELECT round(
    LEAST(1.0, GREATEST(0.0,
      (
        -- 35% volume histórico unificado (produtos + serviços + assinaturas)
        0.35 * LEAST(ln(1.0 + GREATEST(coalesce(p_total_sales, 0), 0)) / ln(61.0), 1.0) +
        -- 25% vendas/conversões recentes nos últimos 30 dias
        0.25 * LEAST(ln(1.0 + GREATEST(coalesce(p_sales_30d, 0), 0)) / ln(21.0), 1.0) +
        -- 25% avaliação ponderada por nº real de reviews (Bayesian)
        0.25 * (
          CASE
            WHEN coalesce(p_reviews_count, 0) > 0 AND coalesce(p_rating, 0) > 0 THEN
              (LEAST(coalesce(p_rating, 0), 5.0)::numeric / 5.0)
              * (p_reviews_count::numeric / (p_reviews_count::numeric + 3.0))
            ELSE 0.0
          END
        ) +
        -- 10% catálogo vivo e atualizado recentemente (0..1)
        0.10 * LEAST(GREATEST(coalesce(p_catalog_activity, 0), 0), 1.0) +
        -- 5% confiabilidade (apenas lojas com histórico real de vendas)
        CASE
          WHEN coalesce(p_total_sales, 0) > 0 THEN
            0.05 * GREATEST(0.0, 1.0 - LEAST(GREATEST(coalesce(p_cancellation_rate, 0), 0), 1.0))
          ELSE 0.0
        END
      ) * (
        1.0 - 0.20 * LEAST(GREATEST(coalesce(p_fault_rate, 0) - 0.05, 0) / 0.15, 1.0)
      )
    ))::numeric,
    4
  );
$$;

-- 3. refresh_store_marketplace_reputation
CREATE OR REPLACE FUNCTION public.refresh_store_marketplace_reputation(p_store_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_partner_id UUID;
  v_total_sales INTEGER := 0;
  v_sales_30d INTEGER := 0;
  v_rating NUMERIC := 0;
  v_reviews_count INTEGER := 0;
  v_has_active_catalog BOOLEAN := false;
  v_last_catalog_update TIMESTAMPTZ;
  v_catalog_activity NUMERIC := 0;
  v_cancel_rate NUMERIC := 0;
  v_fault_rate NUMERIC := 0;
BEGIN
  SELECT
    s.partner_id,
    GREATEST(
      coalesce(s.vendas_totais, 0),
      coalesce(s.completed_orders_count, 0) + coalesce(s.completed_appointments_count, 0) + coalesce(s.active_subscriptions_count, 0)
    )
  INTO v_partner_id, v_total_sales
  FROM public.stores s
  WHERE s.id = p_store_id;

  IF NOT FOUND THEN RETURN; END IF;

  SELECT
    coalesce((
      SELECT count(*)::integer
      FROM public.orders o
      WHERE (o.store_id = p_store_id OR (o.store_id IS NULL AND o.partner_id = v_partner_id))
        AND lower(coalesce(o.order_source, '')) = 'vitrine online'
        AND lower(coalesce(o.situation, '')) IN ('paid', 'approved')
        AND coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '30 days'
    ), 0)
    + coalesce((
      SELECT count(*)::integer
      FROM public.appointments a
      WHERE (a.store_id = p_store_id OR (a.store_id IS NULL AND a.partner_id = v_partner_id))
        AND lower(coalesce(a.sales_channel, '')) = 'online_storefront'
        AND a.marketplace_order_id IS NULL
        AND a.status IN ('Concluído', 'Pago', 'Pago Parcialmente', 'Confirmado')
        AND coalesce(a.updated_at, a.created_at) > now() - interval '30 days'
    ), 0)
    + coalesce((
      SELECT count(*)::integer
      FROM public.recurring_subscriptions rs
      WHERE (rs.store_id = p_store_id OR (rs.store_id IS NULL AND rs.partner_id = v_partner_id))
        AND lower(coalesce(rs.sales_channel, '')) = 'online_storefront'
        AND rs.status IN ('active', 'trialing')
        AND rs.created_at > now() - interval '30 days'
    ), 0)
  INTO v_sales_30d;

  SELECT
    coalesce(AVG(r.rating), 0),
    count(r.rating)::integer
  INTO v_rating, v_reviews_count
  FROM public.reviews r
  WHERE (r.store_id = p_store_id OR (r.store_id IS NULL AND r.partner_id = v_partner_id))
    AND r.rating IS NOT NULL
    AND r.deleted_at IS NULL
    AND coalesce(r.is_hidden, false) = false;

  SELECT
    (count(*) > 0),
    MAX(last_upd)
  INTO v_has_active_catalog, v_last_catalog_update
  FROM (
    SELECT updated_at AS last_upd
    FROM public.products
    WHERE (store_id = p_store_id OR (store_id IS NULL AND partner_id = v_partner_id))
      AND is_active = true AND show_in_marketplace = true AND deleted_at IS NULL
    UNION ALL
    SELECT updated_at AS last_upd
    FROM public.services
    WHERE (store_id = p_store_id OR (store_id IS NULL AND partner_id = v_partner_id))
      AND is_active = true AND show_in_marketplace = true AND deleted_at IS NULL
    UNION ALL
    SELECT updated_at AS last_upd
    FROM public.recurring_plans
    WHERE (store_id = p_store_id OR (store_id IS NULL AND partner_id = v_partner_id))
      AND status = 'active' AND show_in_marketplace = true
  ) cat;

  IF v_has_active_catalog THEN
    v_catalog_activity := 0.4;
    IF v_last_catalog_update IS NOT NULL AND v_last_catalog_update > now() - interval '14 days' THEN
      v_catalog_activity := 1.0;
    ELSIF v_last_catalog_update IS NOT NULL AND v_last_catalog_update > now() - interval '30 days' THEN
      v_catalog_activity := 0.7;
    END IF;
  ELSE
    v_catalog_activity := 0.0;
  END IF;

  SELECT CASE
    WHEN paid_total = 0 THEN 0.0
    ELSE cancelled_after_paid::numeric / paid_total::numeric
  END INTO v_cancel_rate
  FROM (
    SELECT
      count(*) FILTER (
        WHERE lower(coalesce(situation, '')) IN ('paid', 'approved')
           OR (lower(coalesce(situation, '')) IN ('cancelled', 'refunded') AND paid_at IS NOT NULL)
      ) AS paid_total,
      count(*) FILTER (
        WHERE lower(coalesce(situation, '')) IN ('cancelled', 'refunded')
          AND paid_at IS NOT NULL
      ) AS cancelled_after_paid
    FROM public.orders
    WHERE (store_id = p_store_id OR (store_id IS NULL AND partner_id = v_partner_id))
      AND lower(coalesce(order_source, '')) = 'vitrine online'
  ) stats;

  v_fault_rate := public.calc_marketplace_fault_return_rate(p_store_id);

  UPDATE public.stores
  SET
    cancellation_rate = round(coalesce(v_cancel_rate, 0), 4),
    marketplace_reputation = public.calc_store_marketplace_reputation_v2(
      v_total_sales,
      v_sales_30d,
      v_rating,
      v_reviews_count,
      v_catalog_activity,
      v_cancel_rate,
      v_fault_rate
    )
  WHERE id = p_store_id;
END;
$$;

-- 4. Triggers de inicialização e increment_marketplace_view
CREATE OR REPLACE FUNCTION public.trg_init_product_marketplace_score()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_store_rep NUMERIC := 0;
BEGIN
  IF NEW.store_id IS NOT NULL THEN
    SELECT coalesce(marketplace_reputation, 0) INTO v_store_rep FROM public.stores WHERE id = NEW.store_id;
  END IF;

  IF NEW.marketplace_score IS NULL OR NEW.marketplace_score = 0 THEN
    NEW.marketplace_score := public.calc_marketplace_item_score(
      coalesce(NEW.sales_last_30_days, 0)::integer,
      coalesce(NEW.views_last_30_days, 0)::integer,
      coalesce(NEW.favorites_count, 0)::integer,
      coalesce(NEW.created_at, now()),
      coalesce(NEW.rating, 0),
      coalesce(NEW.total_sales, 0)::integer,
      coalesce(NEW.sales_last_7_days, 0)::integer,
      coalesce(v_store_rep, 0),
      30.0, 100.0
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_init_service_marketplace_score()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_store_rep NUMERIC := 0;
BEGIN
  IF NEW.store_id IS NOT NULL THEN
    SELECT coalesce(marketplace_reputation, 0) INTO v_store_rep FROM public.stores WHERE id = NEW.store_id;
  END IF;

  IF NEW.marketplace_score IS NULL OR NEW.marketplace_score = 0 THEN
    NEW.marketplace_score := public.calc_marketplace_item_score(
      coalesce(NEW.bookings_last_30_days, 0)::integer,
      coalesce(NEW.views_count, 0)::integer,
      coalesce(NEW.favorites_count, 0)::integer,
      coalesce(NEW.created_at, now()),
      coalesce(NEW.rating, 0),
      coalesce(NEW.total_bookings, 0)::integer,
      coalesce(NEW.bookings_last_7_days, 0)::integer,
      coalesce(v_store_rep, 0),
      30.0, 100.0
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_init_plan_marketplace_score()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_store_rep NUMERIC := 0;
BEGIN
  IF NEW.store_id IS NOT NULL THEN
    SELECT coalesce(marketplace_reputation, 0) INTO v_store_rep FROM public.stores WHERE id = NEW.store_id;
  END IF;

  IF NEW.marketplace_score IS NULL OR NEW.marketplace_score = 0 THEN
    NEW.marketplace_score := public.calc_marketplace_item_score(
      coalesce(NEW.signups_last_30_days, 0)::integer,
      coalesce(NEW.views_count, 0)::integer,
      coalesce(NEW.favorites_count, 0)::integer,
      coalesce(NEW.created_at, now()),
      0,
      coalesce(NEW.total_signups, 0)::integer,
      coalesce(NEW.signups_last_7_days, 0)::integer,
      coalesce(v_store_rep, 0),
      20.0, 50.0
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_marketplace_view(
  p_entity_type TEXT,
  p_entity_id UUID
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_entity_type = 'produto' THEN
    UPDATE public.products p
    SET
      views_count = coalesce(p.views_count, 0) + 1,
      views_last_30_days = coalesce(p.views_last_30_days, 0) + 1,
      marketplace_score = public.calc_marketplace_item_score(
        coalesce(p.sales_last_30_days, 0),
        coalesce(p.views_last_30_days, 0) + 1,
        coalesce(p.favorites_count, 0),
        p.created_at,
        p.rating,
        coalesce(p.total_sales, 0),
        coalesce(p.sales_last_7_days, 0),
        coalesce((SELECT st.marketplace_reputation FROM public.stores st WHERE st.id = p.store_id), 0),
        30.0, 100.0
      )
    WHERE p.id = p_entity_id
      AND p.is_active = true
      AND p.status IN ('ativo', 'active')
      AND coalesce(p.moderation_status, 'approved') = 'approved'
      AND p.show_in_marketplace = true
      AND p.deleted_at IS NULL;

  ELSIF p_entity_type = 'servico' THEN
    UPDATE public.services s
    SET
      views_count = coalesce(s.views_count, 0) + 1,
      marketplace_score = public.calc_marketplace_item_score(
        coalesce(s.bookings_last_30_days, 0),
        coalesce(s.views_count, 0) + 1,
        coalesce(s.favorites_count, 0),
        s.created_at,
        s.rating,
        coalesce(s.total_bookings, 0),
        coalesce(s.bookings_last_7_days, 0),
        coalesce((SELECT st.marketplace_reputation FROM public.stores st WHERE st.id = s.store_id), 0),
        30.0, 100.0
      )
    WHERE s.id = p_entity_id
      AND s.is_active = true
      AND s.show_in_marketplace = true
      AND s.deleted_at IS NULL;

  ELSIF p_entity_type = 'plano' THEN
    UPDATE public.recurring_plans rp
    SET
      views_count = coalesce(rp.views_count, 0) + 1,
      marketplace_score = public.calc_marketplace_item_score(
        coalesce(rp.signups_last_30_days, 0),
        coalesce(rp.views_count, 0) + 1,
        coalesce(rp.favorites_count, 0),
        rp.created_at,
        0,
        coalesce(rp.total_signups, 0),
        coalesce(rp.signups_last_7_days, 0),
        coalesce((SELECT st.marketplace_reputation FROM public.stores st WHERE st.id = rp.store_id), 0),
        20.0, 50.0
      )
    WHERE rp.id = p_entity_id
      AND rp.status = 'active'
      AND rp.show_in_marketplace = true;
  END IF;
END;
$$;

-- 5. record_marketplace_order_metrics
CREATE OR REPLACE FUNCTION public.record_marketplace_order_metrics(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_key TEXT := 'order_paid:' || p_order_id::text;
  v_order RECORD;
  v_item RECORD;
  v_qty INTEGER;
  v_has_product BOOLEAN := false;
  v_has_service BOOLEAN := false;
  v_has_subscription BOOLEAN := false;
  v_service_id UUID;
  v_store_rep NUMERIC := 0;
  v_now TIMESTAMPTZ := now();
BEGIN
  IF EXISTS (SELECT 1 FROM public.marketplace_metrics_events WHERE idempotency_key = v_key) THEN
    RETURN false;
  END IF;

  SELECT id, partner_id, store_id, situation, buyer_id, order_source
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id;

  IF NOT FOUND THEN RETURN false; END IF;
  IF lower(coalesce(v_order.situation, '')) NOT IN ('paid', 'approved') THEN RETURN false; END IF;
  IF lower(coalesce(v_order.order_source, '')) <> 'vitrine online' THEN
    RETURN false;
  END IF;

  FOR v_item IN
    SELECT oi.product_id, oi.line_type, oi.service_id, oi.recurring_plan_id
    FROM public.order_items oi
    WHERE oi.order_id = p_order_id
  LOOP
    IF v_item.line_type = 'subscription' AND v_item.recurring_plan_id IS NOT NULL THEN
      v_has_subscription := true;
    ELSIF v_item.line_type = 'service_booking' OR (v_item.product_id IS NULL AND v_item.service_id IS NOT NULL) THEN
      v_has_service := true;
    ELSIF v_item.product_id IS NOT NULL THEN
      v_has_product := true;
    END IF;
  END LOOP;

  IF NOT v_has_product AND NOT v_has_service AND NOT v_has_subscription THEN
    SELECT EXISTS (
      SELECT 1 FROM public.order_items WHERE order_id = p_order_id AND product_id IS NOT NULL
    ) INTO v_has_product;
  END IF;

  IF v_order.store_id IS NOT NULL THEN
    UPDATE public.stores
    SET
      vendas_totais = coalesce(vendas_totais, 0) + 1,
      vendas_produtos = coalesce(vendas_produtos, 0) + CASE WHEN v_has_product THEN 1 ELSE 0 END,
      vendas_servicos = coalesce(vendas_servicos, 0) + CASE WHEN v_has_service THEN 1 ELSE 0 END,
      vendas_assinaturas = coalesce(vendas_assinaturas, 0) + CASE WHEN v_has_subscription THEN 1 ELSE 0 END,
      completed_orders_count = coalesce(completed_orders_count, 0) + 1,
      completed_appointments_count = coalesce(completed_appointments_count, 0) + CASE WHEN v_has_service THEN 1 ELSE 0 END,
      active_subscriptions_count = coalesce(active_subscriptions_count, 0) + CASE WHEN v_has_subscription THEN 1 ELSE 0 END
    WHERE id = v_order.store_id;

    PERFORM public.refresh_store_marketplace_reputation(v_order.store_id);
    SELECT coalesce(marketplace_reputation, 0) INTO v_store_rep FROM public.stores WHERE id = v_order.store_id;
  ELSE
    UPDATE public.stores
    SET
      vendas_totais = coalesce(vendas_totais, 0) + 1,
      vendas_produtos = coalesce(vendas_produtos, 0) + CASE WHEN v_has_product THEN 1 ELSE 0 END,
      vendas_servicos = coalesce(vendas_servicos, 0) + CASE WHEN v_has_service THEN 1 ELSE 0 END,
      vendas_assinaturas = coalesce(vendas_assinaturas, 0) + CASE WHEN v_has_subscription THEN 1 ELSE 0 END,
      completed_orders_count = coalesce(completed_orders_count, 0) + 1,
      completed_appointments_count = coalesce(completed_appointments_count, 0) + CASE WHEN v_has_service THEN 1 ELSE 0 END,
      active_subscriptions_count = coalesce(active_subscriptions_count, 0) + CASE WHEN v_has_subscription THEN 1 ELSE 0 END
    WHERE partner_id = v_order.partner_id;

    FOR v_item IN SELECT id FROM public.stores WHERE partner_id = v_order.partner_id LOOP
      PERFORM public.refresh_store_marketplace_reputation(v_item.id);
    END LOOP;
    SELECT coalesce(MAX(marketplace_reputation), 0) INTO v_store_rep FROM public.stores WHERE partner_id = v_order.partner_id;
  END IF;

  FOR v_item IN
    SELECT
      oi.product_id,
      oi.variant_id,
      oi.quantity,
      oi.line_type,
      oi.service_id,
      oi.recurring_plan_id,
      oi.product_name
    FROM public.order_items oi
    WHERE oi.order_id = p_order_id
  LOOP
    v_qty := GREATEST(coalesce(v_item.quantity, 1), 1);

    IF v_item.line_type = 'subscription' AND v_item.recurring_plan_id IS NOT NULL THEN
      UPDATE public.recurring_plans
      SET
        total_signups = coalesce(total_signups, 0) + 1,
        active_signups = coalesce(active_signups, 0) + 1,
        signups_last_30_days = coalesce(signups_last_30_days, 0) + 1,
        signups_last_7_days = coalesce(signups_last_7_days, 0) + 1,
        marketplace_score = public.calc_marketplace_item_score(
          coalesce(signups_last_30_days, 0) + 1,
          coalesce(views_count, 0),
          coalesce(favorites_count, 0),
          created_at,
          0,
          coalesce(total_signups, 0) + 1,
          coalesce(signups_last_7_days, 0) + 1,
          v_store_rep,
          20.0, 50.0
        )
      WHERE id = v_item.recurring_plan_id;

    ELSIF v_item.line_type = 'service_booking' OR (v_item.product_id IS NULL AND v_item.service_id IS NOT NULL) THEN
      v_service_id := v_item.service_id;

      IF v_service_id IS NULL AND v_item.product_name IS NOT NULL THEN
        SELECT s.id INTO v_service_id
        FROM public.services s
        WHERE s.partner_id = v_order.partner_id AND s.name = v_item.product_name
        LIMIT 1;
      END IF;

      IF v_service_id IS NOT NULL THEN
        UPDATE public.services
        SET
          total_bookings = coalesce(total_bookings, 0) + 1,
          completed_bookings = coalesce(completed_bookings, 0) + 1,
          bookings_last_30_days = coalesce(bookings_last_30_days, 0) + 1,
          bookings_last_7_days = coalesce(bookings_last_7_days, 0) + 1,
          last_booking_at = v_now,
          marketplace_score = public.calc_marketplace_item_score(
            coalesce(bookings_last_30_days, 0) + 1,
            coalesce(views_count, 0),
            coalesce(favorites_count, 0),
            created_at,
            rating,
            coalesce(total_bookings, 0) + 1,
            coalesce(bookings_last_7_days, 0) + 1,
            v_store_rep,
            30.0, 100.0
          )
        WHERE id = v_service_id;
      END IF;

    ELSIF v_item.product_id IS NOT NULL THEN
      UPDATE public.products
      SET
        total_sales = coalesce(total_sales, 0) + v_qty,
        sales_last_30_days = coalesce(sales_last_30_days, 0) + v_qty,
        sales_last_7_days = coalesce(sales_last_7_days, 0) + v_qty,
        last_sale_at = v_now,
        marketplace_score = public.calc_marketplace_item_score(
          coalesce(sales_last_30_days, 0) + v_qty,
          coalesce(views_last_30_days, 0),
          coalesce(favorites_count, 0),
          created_at,
          rating,
          coalesce(total_sales, 0) + v_qty,
          coalesce(sales_last_7_days, 0) + v_qty,
          v_store_rep,
          30.0, 100.0
        )
      WHERE id = v_item.product_id;

      IF v_item.variant_id IS NOT NULL THEN
        UPDATE public.product_variants
        SET
          total_sales = coalesce(total_sales, 0) + v_qty,
          sales_last_30_days = coalesce(sales_last_30_days, 0) + v_qty,
          sales_last_7_days = coalesce(sales_last_7_days, 0) + v_qty,
          last_sale_at = v_now
        WHERE id = v_item.variant_id;
      END IF;
    END IF;
  END LOOP;

  INSERT INTO public.marketplace_metrics_events (idempotency_key, event_type, entity_type, entity_id, partner_id)
  VALUES (v_key, 'order_paid', 'order', p_order_id, v_order.partner_id);

  RETURN true;
END;
$$;

-- 6. Trigger de reviews: recalcula marketplace_score e marketplace_reputation imediatamente
CREATE OR REPLACE FUNCTION public.update_partner_rating_from_all_items()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_partner_id UUID;
  v_store_id UUID;
  v_product_id UUID;
  v_service_id UUID;
  v_new_rating NUMERIC;
  v_store_rep NUMERIC := 0;
  r RECORD;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_partner_id := OLD.partner_id;
    v_store_id := OLD.store_id;
    v_product_id := OLD.product_id;
    v_service_id := OLD.service_id;
  ELSE
    v_partner_id := NEW.partner_id;
    v_store_id := NEW.store_id;
    v_product_id := NEW.product_id;
    v_service_id := NEW.service_id;
  END IF;

  IF v_store_id IS NOT NULL THEN
    UPDATE public.stores
    SET rating = COALESCE((
      SELECT CASE WHEN COUNT(rv.rating) >= 3 THEN AVG(rv.rating) ELSE 0 END
      FROM public.reviews rv
      WHERE rv.store_id = v_store_id
        AND rv.rating IS NOT NULL
        AND rv.deleted_at IS NULL
        AND COALESCE(rv.is_hidden, false) = false
    ), 0)
    WHERE id = v_store_id;

    PERFORM public.refresh_store_marketplace_reputation(v_store_id);
    SELECT coalesce(marketplace_reputation, 0) INTO v_store_rep FROM public.stores WHERE id = v_store_id;
  ELSIF v_partner_id IS NOT NULL THEN
    UPDATE public.stores
    SET rating = COALESCE((
      SELECT CASE WHEN COUNT(rv.rating) >= 3 THEN AVG(rv.rating) ELSE 0 END
      FROM public.reviews rv
      WHERE rv.store_id IS NULL
        AND rv.partner_id = v_partner_id
        AND rv.rating IS NOT NULL
        AND rv.deleted_at IS NULL
        AND COALESCE(rv.is_hidden, false) = false
    ), 0)
    WHERE partner_id = v_partner_id
      AND NOT EXISTS (
        SELECT 1 FROM public.reviews rv
        WHERE rv.store_id = stores.id
          AND rv.rating IS NOT NULL
          AND rv.deleted_at IS NULL
          AND COALESCE(rv.is_hidden, false) = false
      );

    FOR r IN SELECT id FROM public.stores WHERE partner_id = v_partner_id LOOP
      PERFORM public.refresh_store_marketplace_reputation(r.id);
    END LOOP;
    SELECT coalesce(MAX(marketplace_reputation), 0) INTO v_store_rep FROM public.stores WHERE partner_id = v_partner_id;
  END IF;

  IF v_product_id IS NOT NULL THEN
    SELECT COALESCE(AVG(rating), 0) INTO v_new_rating
    FROM public.reviews
    WHERE product_id = v_product_id
      AND rating IS NOT NULL
      AND deleted_at IS NULL
      AND COALESCE(is_hidden, false) = false;

    UPDATE public.products p
    SET
      rating = v_new_rating,
      marketplace_score = public.calc_marketplace_item_score(
        coalesce(p.sales_last_30_days, 0),
        coalesce(p.views_last_30_days, 0),
        coalesce(p.favorites_count, 0),
        p.created_at,
        v_new_rating,
        coalesce(p.total_sales, 0),
        coalesce(p.sales_last_7_days, 0),
        coalesce((SELECT st.marketplace_reputation FROM public.stores st WHERE st.id = p.store_id), v_store_rep),
        30.0, 100.0
      )
    WHERE p.id = v_product_id;
  END IF;

  IF v_service_id IS NOT NULL THEN
    SELECT COALESCE(AVG(rating), 0) INTO v_new_rating
    FROM public.reviews
    WHERE service_id = v_service_id
      AND rating IS NOT NULL
      AND deleted_at IS NULL
      AND COALESCE(is_hidden, false) = false;

    UPDATE public.services s
    SET
      rating = v_new_rating,
      marketplace_score = public.calc_marketplace_item_score(
        coalesce(s.bookings_last_30_days, 0),
        coalesce(s.views_count, 0),
        coalesce(s.favorites_count, 0),
        s.created_at,
        v_new_rating,
        coalesce(s.total_bookings, 0),
        coalesce(s.bookings_last_7_days, 0),
        coalesce((SELECT st.marketplace_reputation FROM public.stores st WHERE st.id = s.store_id), v_store_rep),
        30.0, 100.0
      )
    WHERE s.id = v_service_id;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$$;

-- 7. recalculate_marketplace_rolling_windows()
CREATE OR REPLACE FUNCTION public.recalculate_marketplace_rolling_windows()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT id FROM public.stores WHERE is_active = true LOOP
    BEGIN
      PERFORM public.refresh_store_marketplace_reputation(r.id);
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END LOOP;

  WITH recent_sales AS (
    SELECT
      oi.product_id,
      COALESCE(sum(oi.quantity) FILTER (WHERE coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '7 days'), 0)::integer AS qty_7d,
      COALESCE(sum(oi.quantity) FILTER (WHERE coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '30 days'), 0)::integer AS qty_30d
    FROM public.order_items oi
    INNER JOIN public.orders o ON o.id = oi.order_id
    WHERE lower(coalesce(o.situation, '')) IN ('paid', 'approved')
      AND lower(coalesce(o.order_source, '')) = 'vitrine online'
      AND oi.product_id IS NOT NULL
      AND coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '30 days'
    GROUP BY oi.product_id
  )
  UPDATE public.products p
  SET
    sales_last_7_days = COALESCE(sub.qty_7d, 0)::integer,
    sales_last_30_days = COALESCE(sub.qty_30d, 0)::integer,
    marketplace_score = public.calc_marketplace_item_score(
      COALESCE(sub.qty_30d, 0)::integer,
      COALESCE(p.views_last_30_days, 0)::integer,
      COALESCE(p.favorites_count, 0)::integer,
      p.created_at,
      p.rating,
      COALESCE(p.total_sales, 0)::integer,
      COALESCE(sub.qty_7d, 0)::integer,
      COALESCE(sub.store_rep, 0),
      30.0, 100.0
    )
  FROM (
    SELECT
      p2.id,
      rs.qty_7d,
      rs.qty_30d,
      st.marketplace_reputation AS store_rep
    FROM public.products p2
    LEFT JOIN recent_sales rs ON rs.product_id = p2.id
    LEFT JOIN public.stores st ON st.id = p2.store_id
    WHERE p2.is_active = true OR p2.sales_last_30_days > 0 OR p2.marketplace_score > 0
  ) sub
  WHERE p.id = sub.id;

  WITH recent_variant_sales AS (
    SELECT
      oi.variant_id,
      COALESCE(sum(oi.quantity) FILTER (WHERE coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '7 days'), 0)::integer AS qty_7d,
      COALESCE(sum(oi.quantity) FILTER (WHERE coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '30 days'), 0)::integer AS qty_30d
    FROM public.order_items oi
    INNER JOIN public.orders o ON o.id = oi.order_id
    WHERE lower(coalesce(o.situation, '')) IN ('paid', 'approved')
      AND lower(coalesce(o.order_source, '')) = 'vitrine online'
      AND oi.variant_id IS NOT NULL
      AND coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '30 days'
    GROUP BY oi.variant_id
  )
  UPDATE public.product_variants pv
  SET
    sales_last_7_days = COALESCE(sub.qty_7d, 0)::integer,
    sales_last_30_days = COALESCE(sub.qty_30d, 0)::integer
  FROM (
    SELECT pv2.id, rvs.qty_7d, rvs.qty_30d
    FROM public.product_variants pv2
    LEFT JOIN recent_variant_sales rvs ON rvs.variant_id = pv2.id
    WHERE pv2.sales_last_30_days > 0 OR rvs.variant_id IS NOT NULL
  ) sub
  WHERE pv.id = sub.id;

  WITH recent_bookings AS (
    SELECT
      oi.service_id,
      COALESCE(count(*) FILTER (WHERE coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '7 days'), 0)::integer AS cnt_7d,
      COALESCE(count(*) FILTER (WHERE coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '30 days'), 0)::integer AS cnt_30d
    FROM public.order_items oi
    INNER JOIN public.orders o ON o.id = oi.order_id
    WHERE lower(coalesce(o.situation, '')) IN ('paid', 'approved')
      AND lower(coalesce(o.order_source, '')) = 'vitrine online'
      AND oi.service_id IS NOT NULL
      AND coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '30 days'
    GROUP BY oi.service_id
  )
  UPDATE public.services s
  SET
    bookings_last_7_days = COALESCE(sub.cnt_7d, 0)::integer,
    bookings_last_30_days = COALESCE(sub.cnt_30d, 0)::integer,
    marketplace_score = public.calc_marketplace_item_score(
      COALESCE(sub.cnt_30d, 0)::integer,
      COALESCE(s.views_count, 0)::integer,
      COALESCE(s.favorites_count, 0)::integer,
      s.created_at,
      s.rating,
      COALESCE(s.total_bookings, 0)::integer,
      COALESCE(sub.cnt_7d, 0)::integer,
      COALESCE(sub.store_rep, 0),
      30.0, 100.0
    )
  FROM (
    SELECT
      s2.id,
      rb.cnt_7d,
      rb.cnt_30d,
      st.marketplace_reputation AS store_rep
    FROM public.services s2
    LEFT JOIN recent_bookings rb ON rb.service_id = s2.id
    LEFT JOIN public.stores st ON st.id = s2.store_id
    WHERE s2.is_active = true OR s2.bookings_last_30_days > 0 OR s2.marketplace_score > 0
  ) sub
  WHERE s.id = sub.id;

  WITH recent_subs AS (
    SELECT
      rs.recurring_plan_id,
      COALESCE(count(*) FILTER (WHERE rs.created_at > now() - interval '7 days'), 0)::integer AS cnt_7d,
      COALESCE(count(*) FILTER (WHERE rs.created_at > now() - interval '30 days'), 0)::integer AS cnt_30d
    FROM public.recurring_subscriptions rs
    WHERE rs.status IN ('active', 'paused', 'trialing')
      AND lower(coalesce(rs.sales_channel, '')) = 'online_storefront'
    GROUP BY rs.recurring_plan_id
  )
  UPDATE public.recurring_plans rp
  SET
    signups_last_7_days = COALESCE(sub.cnt_7d, 0)::integer,
    signups_last_30_days = COALESCE(sub.cnt_30d, 0)::integer,
    marketplace_score = public.calc_marketplace_item_score(
      COALESCE(sub.cnt_30d, 0)::integer,
      COALESCE(rp.views_count, 0)::integer,
      COALESCE(rp.favorites_count, 0)::integer,
      rp.created_at,
      0,
      COALESCE(rp.total_signups, 0)::integer,
      COALESCE(sub.cnt_7d, 0)::integer,
      COALESCE(sub.store_rep, 0),
      20.0, 50.0
    )
  FROM (
    SELECT
      rp2.id,
      rs.cnt_7d,
      rs.cnt_30d,
      st.marketplace_reputation AS store_rep
    FROM public.recurring_plans rp2
    LEFT JOIN recent_subs rs ON rs.recurring_plan_id = rp2.id
    LEFT JOIN public.stores st ON st.id = rp2.store_id
    WHERE rp2.status = 'active' OR rp2.signups_last_30_days > 0 OR rp2.marketplace_score > 0
  ) sub
  WHERE rp.id = sub.id;
END;
$$;

-- 8. browse_marketplace_by_score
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
  WITH combined AS (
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

    SELECT
      'loja'::TEXT,
      st.id,
      (COALESCE(st.marketplace_reputation, 0)::REAL
        * CASE WHEN st.is_showcase_active = false THEN 0.01::REAL ELSE 1.0::REAL END
        * COALESCE(public.mp_store_risk_rank_multiplier(st.risk_score), 1.0::REAL)
      )::REAL,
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

-- 9. Permissões
REVOKE ALL ON FUNCTION public.calc_store_marketplace_reputation_v2(integer, integer, numeric, integer, numeric, numeric, numeric) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.refresh_store_marketplace_reputation(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.recalculate_marketplace_rolling_windows() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_marketplace_order_metrics(uuid) FROM PUBLIC, anon, authenticated;

-- 10. Agendar pg_cron a cada 6 horas
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid)
    FROM cron.job
    WHERE jobname = 'recalculate-marketplace-ranking';

    PERFORM cron.schedule(
      'recalculate-marketplace-ranking',
      '0 */6 * * *',
      'SELECT public.recalculate_marketplace_rolling_windows();'
    );
  END IF;
END;
$$;

-- 11. Sincronizar ratings reais a partir de reviews e recalcular tudo agora
UPDATE public.products p
SET rating = COALESCE((
  SELECT AVG(r.rating)
  FROM public.reviews r
  WHERE r.product_id = p.id
    AND r.rating IS NOT NULL
    AND r.deleted_at IS NULL
    AND COALESCE(r.is_hidden, false) = false
), 0)
WHERE p.rating IS DISTINCT FROM COALESCE((
  SELECT AVG(r.rating)
  FROM public.reviews r
  WHERE r.product_id = p.id
    AND r.rating IS NOT NULL
    AND r.deleted_at IS NULL
    AND COALESCE(r.is_hidden, false) = false
), 0);

UPDATE public.services s
SET rating = COALESCE((
  SELECT AVG(r.rating)
  FROM public.reviews r
  WHERE r.service_id = s.id
    AND r.rating IS NOT NULL
    AND r.deleted_at IS NULL
    AND COALESCE(r.is_hidden, false) = false
), 0)
WHERE s.rating IS DISTINCT FROM COALESCE((
  SELECT AVG(r.rating)
  FROM public.reviews r
  WHERE r.service_id = s.id
    AND r.rating IS NOT NULL
    AND r.deleted_at IS NULL
    AND COALESCE(r.is_hidden, false) = false
), 0);

UPDATE public.stores st
SET rating = COALESCE((
  SELECT CASE WHEN COUNT(r.rating) >= 3 THEN AVG(r.rating) ELSE 0 END
  FROM public.reviews r
  WHERE (r.store_id = st.id OR (r.store_id IS NULL AND r.partner_id = st.partner_id))
    AND r.rating IS NOT NULL
    AND r.deleted_at IS NULL
    AND COALESCE(r.is_hidden, false) = false
), 0)
WHERE st.rating IS DISTINCT FROM COALESCE((
  SELECT CASE WHEN COUNT(r.rating) >= 3 THEN AVG(r.rating) ELSE 0 END
  FROM public.reviews r
  WHERE (r.store_id = st.id OR (r.store_id IS NULL AND r.partner_id = st.partner_id))
    AND r.rating IS NOT NULL
    AND r.deleted_at IS NULL
    AND COALESCE(r.is_hidden, false) = false
), 0);

SELECT public.recalculate_marketplace_rolling_windows();
