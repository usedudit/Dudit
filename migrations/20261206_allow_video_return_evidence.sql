BEGIN;

CREATE OR REPLACE FUNCTION public.register_return_evidence_atomic(
  p_partner_id uuid, p_return_request_id uuid, p_uploaded_by uuid,
  p_file_key text, p_file_name text, p_file_type text,
  p_file_size bigint, p_file_hash text, p_attachment_limit integer
)
RETURNS SETOF public.return_evidence
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_request public.return_requests%ROWTYPE;
  v_store_id uuid;
  v_count integer;
  v_evidence public.return_evidence%ROWTYPE;
BEGIN
  IF p_partner_id IS NULL OR p_return_request_id IS NULL OR p_uploaded_by IS NULL
     OR p_file_key IS NULL OR p_file_name IS NULL OR p_file_type IS NULL
     OR p_file_size IS NULL OR p_file_size < 1
     OR p_file_hash IS NULL OR p_file_hash !~ '^[0-9a-f]{64}$'
     OR p_attachment_limit IS NULL OR p_attachment_limit < 1 OR p_attachment_limit > 15 THEN
    RAISE EXCEPTION 'Return evidence fields are invalid' USING ERRCODE = '22023';
  END IF;

  IF p_file_key !~ ('^users/' || p_uploaded_by::text || '/(?:returns|orders/attachments)/[^/]+$')
     OR length(p_file_name) > 255
     OR length(p_file_type) > 127
     OR (p_file_type LIKE 'video/%' AND p_file_type NOT IN ('video/mp4', 'video/webm', 'video/quicktime')) THEN
    RAISE EXCEPTION 'Return evidence key or metadata is invalid' USING ERRCODE = '22023';
  END IF;

  PERFORM public.assert_attachment_file_key_unused(p_file_key);

  SELECT rr.* INTO v_request FROM public.return_requests rr
  WHERE rr.id = p_return_request_id AND rr.partner_id = p_partner_id AND rr.deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Return request not found for this partner' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(v_request.store_id, o.store_id) INTO v_store_id
  FROM public.orders o WHERE o.id = v_request.order_id;

  SELECT count(*) INTO v_count FROM public.return_evidence e
  WHERE e.return_request_id = p_return_request_id AND e.partner_id = p_partner_id;
  IF v_count >= p_attachment_limit THEN
    RAISE EXCEPTION 'Return evidence limit exceeded' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.return_evidence (
    return_request_id, partner_id, store_id, file_url, file_key, file_name,
    file_type, file_size, uploaded_by, metadata
  ) VALUES (
    p_return_request_id, p_partner_id, v_store_id,
    NULL, p_file_key, p_file_name,
    p_file_type, p_file_size, p_uploaded_by, jsonb_build_object('fileHash', p_file_hash)
  ) RETURNING * INTO v_evidence;
  RETURN NEXT v_evidence;
END;
$$;

REVOKE ALL ON FUNCTION public.register_return_evidence_atomic(uuid, uuid, uuid, text, text, text, bigint, text, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_return_evidence_atomic(uuid, uuid, uuid, text, text, text, bigint, text, integer)
  TO service_role;

COMMIT;
