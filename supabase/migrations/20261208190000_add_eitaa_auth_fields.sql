ALTER TABLE public.app_users
  ADD COLUMN IF NOT EXISTS phone_number text,
  ADD COLUMN IF NOT EXISTS auth_method text NOT NULL DEFAULT 'init_data',
  ADD COLUMN IF NOT EXISTS phone_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_login_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'app_users_auth_method_check'
      AND conrelid = 'public.app_users'::regclass
  ) THEN
    ALTER TABLE public.app_users
      ADD CONSTRAINT app_users_auth_method_check
      CHECK (auth_method IN ('init_data', 'contact'));
  END IF;
END
$$;

ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.app_users FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.app_users TO service_role;

COMMENT ON COLUMN public.app_users.phone_number IS
  'Phone number returned by Eitaa requestContact and accepted only after server-side hash validation.';
COMMENT ON COLUMN public.app_users.auth_method IS
  'Most recent verified Eitaa authentication method: init_data or contact.';
COMMENT ON COLUMN public.app_users.phone_verified_at IS
  'Timestamp when phone_number was validated from a signed Eitaa contact payload.';
COMMENT ON COLUMN public.app_users.last_login_at IS
  'Timestamp of the most recent successful Eitaa login.';