BEGIN;

-- Account profiles are provisioned by the trusted auth.users trigger
-- (public.handle_new_user), owned by postgres with BYPASSRLS.
-- The application does not insert profiles from the client.
DROP POLICY IF EXISTS "Profiles insert safe own profile or admin"
ON public.profiles;

REVOKE INSERT ON TABLE public.profiles FROM authenticated;

COMMIT;
