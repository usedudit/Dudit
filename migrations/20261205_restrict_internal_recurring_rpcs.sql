-- Internal SECURITY DEFINER routines are only called by server-side code using
-- the service role. Remove the default PostgREST execution grants so clients
-- cannot advance cycles, grant credits, run the cron batch, or allocate invoice
-- numbers directly.
REVOKE EXECUTE ON FUNCTION public.advance_recurring_subscription_cycle(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advance_recurring_subscription_cycle(uuid, uuid)
  TO service_role;

REVOKE EXECUTE ON FUNCTION public.cron_process_due_recurring_subscriptions(integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cron_process_due_recurring_subscriptions(integer)
  TO service_role;

REVOKE EXECUTE ON FUNCTION public.reset_and_grant_subscription_credits(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_and_grant_subscription_credits(uuid, uuid)
  TO service_role;

REVOKE EXECUTE ON FUNCTION public.next_billing_invoice_number()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_billing_invoice_number()
  TO service_role;
