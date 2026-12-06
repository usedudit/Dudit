-- Mutual Delivery Confirmation (Dual Confirmation)
-- Adds tracking columns on public.orders for buyer + driver/store/carrier confirmation,
-- 48h auto-confirmation support, and admin/owner force-completion bypass.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS buyer_confirmed_delivery_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS driver_confirmed_delivery_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS driver_confirmed_delivery_by UUID,
  ADD COLUMN IF NOT EXISTS delivery_confirmation_source TEXT,
  ADD COLUMN IF NOT EXISTS delivery_confirmation_bypass_reason TEXT,
  ADD COLUMN IF NOT EXISTS delivery_confirmation_bypassed_by UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'orders_delivery_confirmation_source_check'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_delivery_confirmation_source_check
      CHECK (
        delivery_confirmation_source IS NULL
        OR delivery_confirmation_source IN ('mutual', 'otp', 'auto_48h', 'admin_bypass', 'single_party')
      );
  END IF;
END $$;

-- Partial index for the 48h auto-confirmation cron sweep.
-- Only indexes orders where the driver/store/carrier confirmed delivery and the buyer has not yet confirmed.
CREATE INDEX IF NOT EXISTS idx_orders_awaiting_buyer_delivery_confirmation
  ON public.orders (driver_confirmed_delivery_at)
  WHERE driver_confirmed_delivery_at IS NOT NULL
    AND buyer_confirmed_delivery_at IS NULL
    AND delivery_status IN ('sent', 'shipped', 'out_for_delivery')
    AND situation <> 'cancelled';

COMMENT ON COLUMN public.orders.buyer_confirmed_delivery_at IS 'Timestamp when the buyer confirmed receipt of the order.';
COMMENT ON COLUMN public.orders.driver_confirmed_delivery_at IS 'Timestamp when the driver, store, or carrier (e.g. SuperFrete) confirmed delivery.';
COMMENT ON COLUMN public.orders.driver_confirmed_delivery_by IS 'User ID of the driver/staff who confirmed delivery (NULL for carrier webhooks).';
COMMENT ON COLUMN public.orders.delivery_confirmation_source IS 'How final delivery status was reached: mutual, otp, auto_48h, admin_bypass, or single_party.';
COMMENT ON COLUMN public.orders.delivery_confirmation_bypass_reason IS 'Reason provided when an owner/admin bypassed mutual confirmation.';
COMMENT ON COLUMN public.orders.delivery_confirmation_bypassed_by IS 'User ID of the owner/admin who bypassed mutual confirmation.';
