CREATE TABLE public.content_calendar (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  scheduled_date DATE,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_content_calendar_user_id ON public.content_calendar(user_id);
CREATE INDEX idx_content_calendar_scheduled_date ON public.content_calendar(scheduled_date);

ALTER TABLE public.content_calendar ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own content calendar" ON public.content_calendar
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own content calendar" ON public.content_calendar
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own content calendar" ON public.content_calendar
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own content calendar" ON public.content_calendar
  FOR DELETE USING (auth.uid() = user_id);
