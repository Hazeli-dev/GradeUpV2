-- Repair only profiles whose Premium flag is active and whose expiry is in the future.
-- Do not infer or alter rows with a NULL expiry; those require manual review.
UPDATE public.profiles
SET
  plan = 'Premium',
  updated_at = pg_catalog.now()
WHERE is_premium IS TRUE
  AND premium_until > pg_catalog.now()
  AND plan IS DISTINCT FROM 'Premium';