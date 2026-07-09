-- ============================================================
--  Marginalia — Supabase Setup SQL
--  Run this entire file in your Supabase project's SQL Editor:
--  Dashboard → SQL Editor → New Query → Paste → Run
-- ============================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- COURSES TABLE
-- ============================================================
CREATE TABLE public.courses (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  icon          TEXT DEFAULT '📘',
  level         TEXT,
  date_created  DATE NOT NULL DEFAULT CURRENT_DATE,
  time_created  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  default_mode  TEXT DEFAULT 'writing'
);

CREATE INDEX idx_courses_user_id ON public.courses(user_id);
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "courses: select own" ON public.courses FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "courses: insert own" ON public.courses FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "courses: update own" ON public.courses FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "courses: delete own" ON public.courses FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- ============================================================
-- PAGES TABLE
-- ============================================================
CREATE TABLE public.pages (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  course_id      UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  page_index     INTEGER NOT NULL,
  mode           TEXT DEFAULT 'writing',
  storage_path   TEXT,
  UNIQUE(course_id, page_index)
);

CREATE INDEX idx_pages_course_id ON public.pages(course_id);
ALTER TABLE public.pages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pages: select own" ON public.pages FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.courses WHERE courses.id = pages.course_id AND courses.user_id = (SELECT auth.uid())
  ));
CREATE POLICY "pages: insert own" ON public.pages FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.courses WHERE courses.id = pages.course_id AND courses.user_id = (SELECT auth.uid())
  ));
CREATE POLICY "pages: update own" ON public.pages FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.courses WHERE courses.id = pages.course_id AND courses.user_id = (SELECT auth.uid())
  ));
CREATE POLICY "pages: delete own" ON public.pages FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.courses WHERE courses.id = pages.course_id AND courses.user_id = (SELECT auth.uid())
  ));

-- ============================================================
-- STORAGE BUCKET RLS
-- Run these AFTER creating the "smartnote-files" bucket in the
-- Supabase Dashboard (Storage → New Bucket → name: smartnote-files → Private)
-- ============================================================

CREATE POLICY "storage: upload own"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'smartnote-files' AND (storage.foldername(name))[1] = (SELECT auth.uid()::text));

CREATE POLICY "storage: read own"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'smartnote-files' AND (storage.foldername(name))[1] = (SELECT auth.uid()::text));

CREATE POLICY "storage: update own"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'smartnote-files' AND (storage.foldername(name))[1] = (SELECT auth.uid()::text));

CREATE POLICY "storage: delete own"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'smartnote-files' AND (storage.foldername(name))[1] = (SELECT auth.uid()::text));
