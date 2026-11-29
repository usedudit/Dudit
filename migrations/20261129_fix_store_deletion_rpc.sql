-- ============================================================================
-- Migration: 20261129_fix_store_deletion_rpc.sql
-- Goal:
--   Fix schema mismatches and missing FK/table cleanups in
--   public.execute_store_deletion_db(p_store_id, p_partner_id, p_actor_user_id):
--     1. deliveries: remove non-existent order_id reference (use store_id only;
--        delivery_orders handles order_id links).
--     2. delivery_assignments: also delete rows linked to store deliveries.
--     3. subscription_item_credit_ledger: remove non-existent subscription_id
--        reference (delete via credit_id -> subscription_item_credits, order_id,
--        appointment_id, product_id, service_id).
--     4. stock_movements: remove non-existent product_id reference (delete
--        stock_movement_items by product_id first, then stock_movements by
--        store_id / order_id).
--     5. favorites: use (item_id, item_type) instead of non-existent
--        product_id / service_id columns.
--     6. customers: remove DELETE (customers are partner-scoped and have no
--        store_id column).
--     7. order_attachments: delete before orders (ON DELETE RESTRICT).
--     8. return_refunds: also match order_id = ANY(v_order_ids) (ON DELETE RESTRICT).
--     9. kit_items: use actual table name public.kit_items (instead of non-existent
--        product_kit_items).
--    10. recurring_plan_items / recurring_subscription_items: also remove items
--        referencing deleted products/variants/services (ON DELETE RESTRICT).
--    11. POS store-scoped tables: clean up sale_items, sales, pre_sales,
--        cash_movements, cash_sessions so they are not orphaned with store_id = NULL.
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.execute_store_deletion_db(
  p_store_id UUID,
  p_partner_id UUID,
  p_actor_user_id UUID DEFAULT NULL
) RETURNS INT AS $$
DECLARE
  v_store RECORD;
  v_store_count INT := 0;
  v_affected_rows INT := 0;
  v_temp_rows INT := 0;
  v_order_ids UUID[];
  v_return_ids UUID[];
  v_appt_ids UUID[];
  v_so_ids UUID[];
  v_rec_sub_ids UUID[];
  v_rec_plan_ids UUID[];
  v_quote_ids UUID[];
  v_tx_ids UUID[];
  v_product_ids UUID[];
  v_service_ids UUID[];
  v_kit_ids UUID[];
  v_delivery_ids UUID[];
  v_sale_ids UUID[];
  v_cash_session_ids UUID[];
  v_err_msg TEXT;
  v_err_detail TEXT;
BEGIN
  -- Bypass protective triggers during full store deletion
  PERFORM set_config('dudit.bypass_payment_method_guard', 'true', true);

  -- 1. Lock and validate store
  SELECT id, partner_id, is_headquarters
  INTO v_store
  FROM public.stores
  WHERE id = p_store_id
    AND partner_id = p_partner_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loja não encontrada para este parceiro.';
  END IF;

  IF v_store.is_headquarters IS TRUE THEN
    RAISE EXCEPTION 'A loja matriz não pode ser excluída.';
  END IF;

  SELECT COUNT(*) INTO v_store_count
  FROM public.stores
  WHERE partner_id = p_partner_id;

  IF v_store_count <= 1 THEN
    RAISE EXCEPTION 'Não é possível excluir a única loja cadastrada.';
  END IF;

  -- 2. Collect primary entity IDs belonging strictly to this store
  SELECT array_agg(id) INTO v_order_ids
  FROM public.orders
  WHERE partner_id = p_partner_id AND store_id = p_store_id;

  SELECT array_agg(id) INTO v_product_ids
  FROM public.products
  WHERE partner_id = p_partner_id AND store_id = p_store_id;

  SELECT array_agg(id) INTO v_service_ids
  FROM public.services
  WHERE partner_id = p_partner_id AND store_id = p_store_id;

  SELECT array_agg(id) INTO v_kit_ids
  FROM public.product_kits
  WHERE partner_id = p_partner_id AND store_id = p_store_id;

  SELECT array_agg(id) INTO v_return_ids
  FROM public.return_requests
  WHERE partner_id = p_partner_id
    AND (
      store_id = p_store_id
      OR (v_order_ids IS NOT NULL AND order_id = ANY(v_order_ids))
    );

  SELECT array_agg(id) INTO v_appt_ids
  FROM public.appointments
  WHERE partner_id = p_partner_id AND store_id = p_store_id;

  SELECT array_agg(id) INTO v_so_ids
  FROM public.service_orders
  WHERE partner_id = p_partner_id AND store_id = p_store_id;

  SELECT array_agg(id) INTO v_quote_ids
  FROM public.quotes
  WHERE partner_id = p_partner_id AND store_id = p_store_id;

  SELECT array_agg(id) INTO v_rec_sub_ids
  FROM public.recurring_subscriptions
  WHERE partner_id = p_partner_id AND store_id = p_store_id;

  SELECT array_agg(id) INTO v_rec_plan_ids
  FROM public.recurring_plans
  WHERE partner_id = p_partner_id AND store_id = p_store_id;

  SELECT array_agg(id) INTO v_tx_ids
  FROM public.transactions
  WHERE partner_id = p_partner_id AND store_id = p_store_id;

  IF to_regclass('public.deliveries') IS NOT NULL THEN
    SELECT array_agg(id) INTO v_delivery_ids
    FROM public.deliveries
    WHERE partner_id = p_partner_id AND store_id = p_store_id;
  END IF;

  IF to_regclass('public.sales') IS NOT NULL THEN
    SELECT array_agg(id) INTO v_sale_ids
    FROM public.sales
    WHERE partner_id = p_partner_id AND store_id = p_store_id;
  END IF;

  IF to_regclass('public.cash_sessions') IS NOT NULL THEN
    SELECT array_agg(id) INTO v_cash_session_ids
    FROM public.cash_sessions
    WHERE partner_id = p_partner_id AND store_id = p_store_id;
  END IF;

  -- ── A. Return Requests & Related (some have ON DELETE RESTRICT on store_id / order_id) ──
  IF v_return_ids IS NOT NULL AND array_length(v_return_ids, 1) > 0 THEN
    DELETE FROM public.return_evidence
    WHERE return_request_id = ANY(v_return_ids) OR store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    DELETE FROM public.return_items
    WHERE return_request_id = ANY(v_return_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    IF to_regclass('public.return_messages') IS NOT NULL THEN
      DELETE FROM public.return_messages
      WHERE return_request_id = ANY(v_return_ids);
      GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
      v_affected_rows := v_affected_rows + v_temp_rows;
    END IF;

    DELETE FROM public.return_notifications
    WHERE return_request_id = ANY(v_return_ids) OR store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    DELETE FROM public.return_refunds
    WHERE return_request_id = ANY(v_return_ids)
       OR store_id = p_store_id
       OR (v_order_ids IS NOT NULL AND order_id = ANY(v_order_ids));
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    DELETE FROM public.store_credits
    WHERE store_id = p_store_id OR return_request_id = ANY(v_return_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    DELETE FROM public.return_requests
    WHERE id = ANY(v_return_ids) OR store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  ELSE
    -- Clean up any stray rows referencing store_id / order_id directly
    DELETE FROM public.return_evidence WHERE store_id = p_store_id;
    DELETE FROM public.return_notifications WHERE store_id = p_store_id;
    DELETE FROM public.return_refunds
    WHERE store_id = p_store_id
       OR (v_order_ids IS NOT NULL AND order_id = ANY(v_order_ids));
    DELETE FROM public.store_credits WHERE store_id = p_store_id;
    DELETE FROM public.return_requests WHERE store_id = p_store_id;
  END IF;

  -- ── B. Checkout Fulfillments & Delivery / Logistics ──
  IF to_regclass('public.checkout_fulfillments') IS NOT NULL THEN
    DELETE FROM public.checkout_fulfillments
    WHERE store_id = p_store_id
      OR (v_order_ids IS NOT NULL AND order_id = ANY(v_order_ids));
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.delivery_assignments') IS NOT NULL THEN
    IF (v_order_ids IS NOT NULL AND array_length(v_order_ids, 1) > 0)
       OR (v_delivery_ids IS NOT NULL AND array_length(v_delivery_ids, 1) > 0) THEN
      DELETE FROM public.delivery_assignments
      WHERE (v_order_ids IS NOT NULL AND order_id = ANY(v_order_ids))
         OR (v_delivery_ids IS NOT NULL AND delivery_id = ANY(v_delivery_ids));
      GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
      v_affected_rows := v_affected_rows + v_temp_rows;
    END IF;
  END IF;

  IF to_regclass('public.delivery_orders') IS NOT NULL THEN
    DELETE FROM public.delivery_orders
    WHERE store_id = p_store_id
      OR (v_order_ids IS NOT NULL AND order_id = ANY(v_order_ids))
      OR (v_delivery_ids IS NOT NULL AND delivery_id = ANY(v_delivery_ids));
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.deliveries') IS NOT NULL THEN
    DELETE FROM public.deliveries
    WHERE store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.delivery_fee_rules') IS NOT NULL THEN
    DELETE FROM public.delivery_fee_rules WHERE store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.delivery_settings') IS NOT NULL THEN
    DELETE FROM public.delivery_settings WHERE store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.dispatch_settings') IS NOT NULL THEN
    DELETE FROM public.dispatch_settings WHERE store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.store_ready_estimates') IS NOT NULL THEN
    DELETE FROM public.store_ready_estimates WHERE store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  -- ── C. Recurring Subscriptions & Plans (store-scoped + RESTRICT refs to store items) ──
  IF to_regclass('public.subscription_item_credit_ledger') IS NOT NULL THEN
    DELETE FROM public.subscription_item_credit_ledger
    WHERE partner_id = p_partner_id
      AND (
        (v_rec_sub_ids IS NOT NULL AND credit_id IN (
          SELECT id FROM public.subscription_item_credits
          WHERE subscription_id = ANY(v_rec_sub_ids)
        ))
        OR (v_order_ids IS NOT NULL AND order_id = ANY(v_order_ids))
        OR (v_appt_ids IS NOT NULL AND appointment_id = ANY(v_appt_ids))
        OR (v_product_ids IS NOT NULL AND product_id = ANY(v_product_ids))
        OR (v_service_ids IS NOT NULL AND service_id = ANY(v_service_ids))
      );
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.subscription_item_credits') IS NOT NULL THEN
    DELETE FROM public.subscription_item_credits
    WHERE partner_id = p_partner_id
      AND (
        (v_rec_sub_ids IS NOT NULL AND subscription_id = ANY(v_rec_sub_ids))
        OR (v_product_ids IS NOT NULL AND product_id = ANY(v_product_ids))
        OR (v_service_ids IS NOT NULL AND service_id = ANY(v_service_ids))
      );
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  DELETE FROM public.recurring_subscription_items
  WHERE (v_rec_sub_ids IS NOT NULL AND subscription_id = ANY(v_rec_sub_ids))
     OR (v_product_ids IS NOT NULL AND product_id = ANY(v_product_ids))
     OR (v_service_ids IS NOT NULL AND service_id = ANY(v_service_ids))
     OR (v_product_ids IS NOT NULL AND variant_id IN (
       SELECT id FROM public.product_variants WHERE product_id = ANY(v_product_ids)
     ));
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  IF v_rec_sub_ids IS NOT NULL AND array_length(v_rec_sub_ids, 1) > 0 THEN
    DELETE FROM public.recurring_subscriptions
    WHERE id = ANY(v_rec_sub_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  DELETE FROM public.recurring_plan_items
  WHERE (v_rec_plan_ids IS NOT NULL AND plan_id = ANY(v_rec_plan_ids))
     OR (v_product_ids IS NOT NULL AND product_id = ANY(v_product_ids))
     OR (v_service_ids IS NOT NULL AND service_id = ANY(v_service_ids));
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  IF v_rec_plan_ids IS NOT NULL AND array_length(v_rec_plan_ids, 1) > 0 THEN
    DELETE FROM public.recurring_plans
    WHERE id = ANY(v_rec_plan_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  -- ── D. Appointments (store-scoped) ──
  IF v_appt_ids IS NOT NULL AND array_length(v_appt_ids, 1) > 0 THEN
    DELETE FROM public.appointment_items WHERE appointment_id = ANY(v_appt_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    DELETE FROM public.appointments WHERE id = ANY(v_appt_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  -- ── E. Service Orders (store-scoped) ──
  IF v_so_ids IS NOT NULL AND array_length(v_so_ids, 1) > 0 THEN
    DELETE FROM public.service_orders WHERE id = ANY(v_so_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  -- ── F. Quotes & Quote Items (store-scoped) ──
  IF v_quote_ids IS NOT NULL AND array_length(v_quote_ids, 1) > 0 THEN
    DELETE FROM public.quote_items
    WHERE quote_id = ANY(v_quote_ids) OR store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    DELETE FROM public.quotes WHERE id = ANY(v_quote_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  ELSE
    DELETE FROM public.quote_items WHERE store_id = p_store_id;
  END IF;

  -- ── G. POS Sales, Pre-Sales & Cash Sessions (store-scoped) ──
  IF to_regclass('public.sale_items') IS NOT NULL THEN
    DELETE FROM public.sale_items
    WHERE store_id = p_store_id
       OR (v_sale_ids IS NOT NULL AND sale_id = ANY(v_sale_ids));
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.sales') IS NOT NULL AND v_sale_ids IS NOT NULL AND array_length(v_sale_ids, 1) > 0 THEN
    DELETE FROM public.sales WHERE id = ANY(v_sale_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.pre_sales') IS NOT NULL THEN
    DELETE FROM public.pre_sales
    WHERE partner_id = p_partner_id AND store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.cash_movements') IS NOT NULL THEN
    DELETE FROM public.cash_movements
    WHERE (partner_id = p_partner_id AND store_id = p_store_id)
       OR (v_cash_session_ids IS NOT NULL AND cash_session_id = ANY(v_cash_session_ids));
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.cash_sessions') IS NOT NULL AND v_cash_session_ids IS NOT NULL AND array_length(v_cash_session_ids, 1) > 0 THEN
    DELETE FROM public.cash_sessions WHERE id = ANY(v_cash_session_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  -- ── H. Financials (store-scoped) ──
  IF to_regclass('public.transaction_payments') IS NOT NULL THEN
    DELETE FROM public.transaction_payments
    WHERE store_id = p_store_id
      OR (v_tx_ids IS NOT NULL AND transaction_id = ANY(v_tx_ids));
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF v_tx_ids IS NOT NULL AND array_length(v_tx_ids, 1) > 0 THEN
    DELETE FROM public.transactions WHERE id = ANY(v_tx_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.recurring_transactions') IS NOT NULL THEN
    DELETE FROM public.recurring_transactions
    WHERE partner_id = p_partner_id AND store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.installment_groups') IS NOT NULL THEN
    DELETE FROM public.installment_groups
    WHERE partner_id = p_partner_id AND store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.payments') IS NOT NULL THEN
    DELETE FROM public.payments
    WHERE partner_id = p_partner_id
      AND (
        store_id = p_store_id
        OR (v_order_ids IS NOT NULL AND order_id = ANY(v_order_ids))
      );
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  -- ── I. Cart Items, Reviews & Orders (store-scoped) ──
  DELETE FROM public.cart_items
  WHERE store_id = p_store_id
    OR (v_product_ids IS NOT NULL AND product_id = ANY(v_product_ids))
    OR (v_service_ids IS NOT NULL AND service_id = ANY(v_service_ids));
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  DELETE FROM public.reviews
  WHERE store_id = p_store_id
    OR (v_order_ids IS NOT NULL AND order_id = ANY(v_order_ids))
    OR (v_product_ids IS NOT NULL AND product_id = ANY(v_product_ids))
    OR (v_service_ids IS NOT NULL AND service_id = ANY(v_service_ids));
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  IF v_order_ids IS NOT NULL AND array_length(v_order_ids, 1) > 0 THEN
    -- order_attachments has ON DELETE RESTRICT on orders.id
    IF to_regclass('public.order_attachments') IS NOT NULL THEN
      DELETE FROM public.order_attachments WHERE order_id = ANY(v_order_ids);
      GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
      v_affected_rows := v_affected_rows + v_temp_rows;
    END IF;

    DELETE FROM public.order_items WHERE order_id = ANY(v_order_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    -- Clear self-referencing exchange links before deleting orders
    UPDATE public.orders
    SET exchange_parent_order_id = NULL
    WHERE exchange_parent_order_id = ANY(v_order_ids);

    DELETE FROM public.orders WHERE id = ANY(v_order_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  -- ── J. Products, Variants, Kits, Stock & XML Imports (store-scoped) ──
  IF to_regclass('public.stock_movement_items') IS NOT NULL
     AND v_product_ids IS NOT NULL AND array_length(v_product_ids, 1) > 0 THEN
    DELETE FROM public.stock_movement_items
    WHERE product_id = ANY(v_product_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  DELETE FROM public.stock_movements
  WHERE store_id = p_store_id
    OR (v_order_ids IS NOT NULL AND order_id = ANY(v_order_ids));
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  IF to_regclass('public.kit_items') IS NOT NULL THEN
    DELETE FROM public.kit_items
    WHERE (v_kit_ids IS NOT NULL AND kit_id = ANY(v_kit_ids))
      OR (v_product_ids IS NOT NULL AND product_id = ANY(v_product_ids));
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF v_kit_ids IS NOT NULL AND array_length(v_kit_ids, 1) > 0 THEN
    DELETE FROM public.product_kits WHERE id = ANY(v_kit_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.product_fiscal_profiles') IS NOT NULL THEN
    DELETE FROM public.product_fiscal_profiles
    WHERE store_id = p_store_id
      OR (v_product_ids IS NOT NULL AND product_id = ANY(v_product_ids));
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF v_product_ids IS NOT NULL AND array_length(v_product_ids, 1) > 0 THEN
    IF to_regclass('public.product_logistics') IS NOT NULL THEN
      DELETE FROM public.product_logistics WHERE product_id = ANY(v_product_ids);
      GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
      v_affected_rows := v_affected_rows + v_temp_rows;
    END IF;

    IF to_regclass('public.product_suppliers') IS NOT NULL THEN
      DELETE FROM public.product_suppliers WHERE product_id = ANY(v_product_ids);
      GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
      v_affected_rows := v_affected_rows + v_temp_rows;
    END IF;

    IF to_regclass('public.product_variants') IS NOT NULL THEN
      DELETE FROM public.product_variants WHERE product_id = ANY(v_product_ids);
      GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
      v_affected_rows := v_affected_rows + v_temp_rows;
    END IF;

    IF to_regclass('public.favorites') IS NOT NULL THEN
      DELETE FROM public.favorites
      WHERE item_type = 'produto' AND item_id = ANY(v_product_ids);
      GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
      v_affected_rows := v_affected_rows + v_temp_rows;
    END IF;

    DELETE FROM public.products WHERE id = ANY(v_product_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.xml_import_items') IS NOT NULL THEN
    DELETE FROM public.xml_import_items WHERE store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.xml_imports') IS NOT NULL THEN
    DELETE FROM public.xml_imports WHERE store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  -- ── K. Services (store-scoped) ──
  IF to_regclass('public.service_attendance_settings') IS NOT NULL THEN
    DELETE FROM public.service_attendance_settings WHERE store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF v_service_ids IS NOT NULL AND array_length(v_service_ids, 1) > 0 THEN
    IF to_regclass('public.favorites') IS NOT NULL THEN
      DELETE FROM public.favorites
      WHERE item_type = 'servico' AND item_id = ANY(v_service_ids);
      GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
      v_affected_rows := v_affected_rows + v_temp_rows;
    END IF;

    DELETE FROM public.services WHERE id = ANY(v_service_ids);
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  -- Remove any favorites pointing directly to the store itself
  IF to_regclass('public.favorites') IS NOT NULL THEN
    DELETE FROM public.favorites
    WHERE item_type IN ('loja', 'store') AND item_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  -- ── L. Suppliers (store-scoped; customers are partner-scoped and preserved) ──
  DELETE FROM public.suppliers
  WHERE partner_id = p_partner_id AND store_id = p_store_id;
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  -- ── M. Marketing, Community Videos & WhatsApp (store-scoped) ──
  IF to_regclass('public.coupons') IS NOT NULL THEN
    DELETE FROM public.coupons WHERE partner_id = p_partner_id AND store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.promotions') IS NOT NULL THEN
    DELETE FROM public.promotions WHERE partner_id = p_partner_id AND store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.campaigns') IS NOT NULL THEN
    DELETE FROM public.campaigns WHERE partner_id = p_partner_id AND store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.community_videos') IS NOT NULL THEN
    DELETE FROM public.community_videos WHERE store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.whatsapp_messages') IS NOT NULL THEN
    DELETE FROM public.whatsapp_messages WHERE store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  IF to_regclass('public.partner_whatsapp_connections') IS NOT NULL THEN
    DELETE FROM public.partner_whatsapp_connections
    WHERE partner_id = p_partner_id AND store_id = p_store_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  END IF;

  -- ── N. Shared/Selective Cadastros (delete store-exclusive rows, prune store_ids arrays) ──
  -- payment_methods
  DELETE FROM public.payment_methods
  WHERE partner_id = p_partner_id
    AND (store_id = p_store_id OR store_ids = ARRAY[p_store_id]);
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  UPDATE public.payment_methods
  SET store_ids = array_remove(store_ids, p_store_id)
  WHERE partner_id = p_partner_id
    AND store_ids IS NOT NULL
    AND p_store_id = ANY(store_ids);

  -- finance_accounts
  DELETE FROM public.finance_accounts
  WHERE partner_id = p_partner_id
    AND (store_id = p_store_id OR store_ids = ARRAY[p_store_id]);
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  UPDATE public.finance_accounts
  SET store_ids = array_remove(store_ids, p_store_id)
  WHERE partner_id = p_partner_id
    AND store_ids IS NOT NULL
    AND p_store_id = ANY(store_ids);

  -- financial_categories
  UPDATE public.financial_categories
  SET parent_id = NULL
  WHERE partner_id = p_partner_id
    AND parent_id IN (
      SELECT id FROM public.financial_categories
      WHERE partner_id = p_partner_id
        AND (store_id = p_store_id OR store_ids = ARRAY[p_store_id])
    );

  DELETE FROM public.financial_categories
  WHERE partner_id = p_partner_id
    AND (store_id = p_store_id OR store_ids = ARRAY[p_store_id]);
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  UPDATE public.financial_categories
  SET store_ids = array_remove(store_ids, p_store_id)
  WHERE partner_id = p_partner_id
    AND store_ids IS NOT NULL
    AND p_store_id = ANY(store_ids);

  -- transaction_contacts
  DELETE FROM public.transaction_contacts
  WHERE partner_id = p_partner_id
    AND (store_id = p_store_id OR store_ids = ARRAY[p_store_id]);
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  UPDATE public.transaction_contacts
  SET store_ids = array_remove(store_ids, p_store_id)
  WHERE partner_id = p_partner_id
    AND store_ids IS NOT NULL
    AND p_store_id = ANY(store_ids);

  -- product_categories (store_ids only)
  UPDATE public.product_categories
  SET parent_id = NULL
  WHERE partner_id = p_partner_id
    AND parent_id IN (
      SELECT id FROM public.product_categories
      WHERE partner_id = p_partner_id AND store_ids = ARRAY[p_store_id]
    );

  DELETE FROM public.product_categories
  WHERE partner_id = p_partner_id AND store_ids = ARRAY[p_store_id];
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  UPDATE public.product_categories
  SET store_ids = array_remove(store_ids, p_store_id)
  WHERE partner_id = p_partner_id
    AND store_ids IS NOT NULL
    AND p_store_id = ANY(store_ids);

  -- service_categories (store_ids only)
  UPDATE public.service_categories
  SET parent_id = NULL
  WHERE partner_id = p_partner_id
    AND parent_id IN (
      SELECT id FROM public.service_categories
      WHERE partner_id = p_partner_id AND store_ids = ARRAY[p_store_id]
    );

  DELETE FROM public.service_categories
  WHERE partner_id = p_partner_id AND store_ids = ARRAY[p_store_id];
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  UPDATE public.service_categories
  SET store_ids = array_remove(store_ids, p_store_id)
  WHERE partner_id = p_partner_id
    AND store_ids IS NOT NULL
    AND p_store_id = ANY(store_ids);

  -- brands (store_ids only)
  DELETE FROM public.brands
  WHERE partner_id = p_partner_id AND store_ids = ARRAY[p_store_id];
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  UPDATE public.brands
  SET store_ids = array_remove(store_ids, p_store_id)
  WHERE partner_id = p_partner_id
    AND store_ids IS NOT NULL
    AND p_store_id = ANY(store_ids);

  -- storage_locations (store_ids only)
  DELETE FROM public.storage_locations
  WHERE partner_id = p_partner_id AND store_ids = ARRAY[p_store_id];
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  UPDATE public.storage_locations
  SET store_ids = array_remove(store_ids, p_store_id)
  WHERE partner_id = p_partner_id
    AND store_ids IS NOT NULL
    AND p_store_id = ANY(store_ids);

  -- unavailable_types (store_ids only)
  IF to_regclass('public.unavailable_types') IS NOT NULL THEN
    DELETE FROM public.unavailable_types
    WHERE partner_id = p_partner_id AND store_ids = ARRAY[p_store_id];
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    UPDATE public.unavailable_types
    SET store_ids = array_remove(store_ids, p_store_id)
    WHERE partner_id = p_partner_id
      AND store_ids IS NOT NULL
      AND p_store_id = ANY(store_ids);
  END IF;

  -- ── O. Store Members & Addresses ──
  DELETE FROM public.store_members WHERE store_id = p_store_id;
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  DELETE FROM public.addresses WHERE store_id = p_store_id;
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  -- ── P. Delete the Store Row Itself ──
  BEGIN
    DELETE FROM public.stores
    WHERE id = p_store_id AND partner_id = p_partner_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;
  EXCEPTION WHEN foreign_key_violation THEN
    GET STACKED DIAGNOSTICS v_err_msg = MESSAGE_TEXT, v_err_detail = PG_EXCEPTION_DETAIL;
    RAISE EXCEPTION 'Exclusão da filial abortada: vínculo ativo detectado. Detalhe: %, Mensagem: %', v_err_detail, v_err_msg;
  END;

  RETURN v_affected_rows;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.execute_store_deletion_db(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.execute_store_deletion_db(UUID, UUID, UUID) TO service_role;

COMMIT;
