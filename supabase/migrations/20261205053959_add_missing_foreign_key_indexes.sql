-- Add indexes for all public foreign keys that lacked a usable leading index.
-- These indexes support joins and parent-row UPDATE/DELETE checks.

CREATE INDEX IF NOT EXISTS idx_fk_announcements_created_by
  ON public.announcements (created_by);

CREATE INDEX IF NOT EXISTS idx_fk_chat_messages_sender_id
  ON public.chat_messages (sender_id);

CREATE INDEX IF NOT EXISTS idx_fk_lesson_assessments_section_lesson
  ON public.lesson_assessments (section_id, lesson_id);

CREATE INDEX IF NOT EXISTS idx_fk_payment_transactions_plan_id
  ON public.payment_transactions (plan_id);

CREATE INDEX IF NOT EXISTS idx_fk_payment_transactions_user_id
  ON public.payment_transactions (user_id);

CREATE INDEX IF NOT EXISTS idx_fk_promo_codes_assigned_user_id
  ON public.promo_codes (assigned_user_id);

CREATE INDEX IF NOT EXISTS idx_fk_promo_codes_campaign_id
  ON public.promo_codes (campaign_id);

CREATE INDEX IF NOT EXISTS idx_fk_promo_redemptions_promo_code_id
  ON public.promo_redemptions (promo_code_id);

CREATE INDEX IF NOT EXISTS idx_fk_referrals_referral_code_id
  ON public.referrals (referral_code_id);

CREATE INDEX IF NOT EXISTS idx_fk_student_achievements_badge_id
  ON public.student_achievements (badge_id);

CREATE INDEX IF NOT EXISTS idx_fk_student_favorite_courses_course_id
  ON public.student_favorite_courses (course_id);

CREATE INDEX IF NOT EXISTS idx_fk_transactions_plan_id
  ON public.transactions (plan_id);

CREATE INDEX IF NOT EXISTS idx_fk_xp_transactions_lesson_id
  ON public.xp_transactions (lesson_id);
