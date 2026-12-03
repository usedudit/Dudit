-- Ensure sequence exists and is ahead of any existing invoice number
CREATE SEQUENCE IF NOT EXISTS public.billing_invoice_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

DO $$
DECLARE
    max_num BIGINT;
    seq_val BIGINT;
BEGIN
    SELECT COALESCE(
        MAX(NULLIF(regexp_replace(invoice_number, '^INV-\d{4}-', ''), '')::BIGINT),
        0
    )
    INTO max_num
    FROM public.billing_invoices
    WHERE invoice_number ~ '^INV-\d{4}-\d+$';

    SELECT last_value INTO seq_val FROM public.billing_invoice_number_seq;

    IF max_num > COALESCE(seq_val, 0) THEN
        PERFORM setval('public.billing_invoice_number_seq', max_num, true);
    END IF;
END $$;

-- Dedicated RPC for server-side invoice numbering (PostgREST cannot select sequences directly)
CREATE OR REPLACE FUNCTION public.next_billing_invoice_number()
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN nextval('public.billing_invoice_number_seq');
END;
$$;

REVOKE ALL ON FUNCTION public.next_billing_invoice_number() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.next_billing_invoice_number() TO service_role;
