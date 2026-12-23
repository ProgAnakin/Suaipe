-- What the live database really looked like on 2026-12-23, as differences from the migrations up to 202606 (metadata only,
-- read from its catalogue). run.sh applies this BEFORE the later migrations, to prove they repair it.
CREATE POLICY "anon manage custom products" ON public.custom_products FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "anon manage global status" ON public.product_global_status FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "anon manage quiz_cards" ON public.quiz_cards FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY auth_write ON public.product_settings FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY public_read ON public.product_settings FOR SELECT USING (true);
CREATE POLICY auth_read ON public.quiz_sessions FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY insert_only ON public.quiz_sessions FOR INSERT WITH CHECK (true);
CREATE POLICY auth_read ON public.quiz_funnel_events FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY insert_only ON public.quiz_funnel_events FOR INSERT WITH CHECK (true);
DROP TRIGGER enforce_email_rate_limit ON public.quiz_sessions;
ALTER TABLE public.quiz_funnel_events DROP CONSTRAINT quiz_funnel_events_event_type_check, DROP CONSTRAINT quiz_funnel_events_funnel_key_check;
DROP INDEX public.uq_funnel_key_event_type, public.idx_funnel_key, public.idx_quiz_sessions_language;
DROP FUNCTION public.verify_staff_pin(text, text), public.verify_staff_pin(text, text, text);
CREATE TABLE public.app_settings (key text PRIMARY KEY, value text NOT NULL);
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY no_direct_access ON public.app_settings AS RESTRICTIVE USING (false);
ALTER TABLE public.product_settings ADD COLUMN image_url text, ADD COLUMN video_url text;
INSERT INTO public.quiz_funnel_events(funnel_key, event_type, store_id) VALUES ('sample-key-1', 'quiz_started', 'milano');
