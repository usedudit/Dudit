-- Auto-generated promotion names used to repeat the campaign name, producing
-- labels such as "Leve 3 pague 2 - Leve 3 Pague 2". New promotions are created
-- without that prefix; this migration cleans names already stored.

-- 1. Strip the campaign-name prefix when it matches.
WITH normalized AS (
  SELECT
    p.id,
    btrim(substring(p.name FROM char_length(btrim(c.name)) + 4)) AS stripped
  FROM public.promotions AS p
  JOIN public.campaigns AS c ON c.id = p.campaign_id
  WHERE lower(btrim(p.name)) LIKE lower(btrim(c.name)) || ' - %'
    AND char_length(btrim(p.name)) > char_length(btrim(c.name)) + 3
)
UPDATE public.promotions AS p
SET name = n.stripped
FROM normalized AS n
WHERE p.id = n.id
  AND n.stripped <> '';

-- 2. Remove repeated segments that do not depend on the current campaign name
--    (for example, after a campaign rename).
UPDATE public.promotions AS p
SET name = btrim(substring(p.name FROM position(' - ' IN p.name) + 3))
WHERE position(' - ' IN p.name) > 0
  AND lower(btrim(split_part(p.name, ' - ', 1))) =
      lower(btrim(substring(p.name FROM position(' - ' IN p.name) + 3)));
