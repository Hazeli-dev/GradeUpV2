-- service_role has BYPASSRLS and explicit table privileges.
-- This PUBLIC policy is redundant and caused permissive-policy warnings.
DROP POLICY IF EXISTS "Service role only" ON public.system_settings;
