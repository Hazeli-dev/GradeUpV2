-- Remove privileges that bypass row-level security or are not needed by browser roles.
REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
ON ALL TABLES IN SCHEMA public
FROM anon, authenticated;

-- RPC-managed financial, XP, and exam-attempt tables are read-only to students.
-- Admins retain the existing RLS-governed ability to delete exam attempts.
REVOKE ALL ON TABLE public.exam_attempts, public.payment_transactions,
  public.xp_transactions, public.transactions
FROM anon, authenticated;

GRANT SELECT, DELETE ON TABLE public.exam_attempts TO authenticated;
GRANT SELECT ON TABLE public.payment_transactions TO authenticated;
GRANT SELECT ON TABLE public.xp_transactions TO authenticated;
GRANT SELECT ON TABLE public.transactions TO authenticated;
