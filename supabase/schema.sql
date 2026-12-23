-- =============================================================================
-- MediPulse Queue — Supabase PostgreSQL Schema
-- Built by Team Ctrl + Alt + Defeat
-- Paste this entire file into your Supabase SQL Editor and click "Run".
-- =============================================================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Patients Table
CREATE TABLE IF NOT EXISTS public.patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  age INTEGER CHECK (age IS NULL OR (age >= 0 AND age <= 130)),
  email TEXT,
  preferred_lang TEXT NOT NULL DEFAULT 'en',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Visits / Queue Tokens Table
CREATE TABLE IF NOT EXISTS public.visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  token_number TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'emergency', 'followup')),
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'serving', 'completed', 'skipped')),
  symptoms TEXT,
  doctor_notes TEXT,
  prescription TEXT,
  wait_minutes INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  called_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

-- 3. Clinic State Singleton Table
CREATE TABLE IF NOT EXISTS public.clinic_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  is_paused BOOLEAN NOT NULL DEFAULT FALSE,
  emergency_active BOOLEAN NOT NULL DEFAULT FALSE,
  emergency_delay_mins INTEGER NOT NULL DEFAULT 0,
  avg_consult_mins NUMERIC(5,2) NOT NULL DEFAULT 6.00,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed singleton row for clinic_state
INSERT INTO public.clinic_state (id, is_paused, emergency_active, emergency_delay_mins, avg_consult_mins)
VALUES (1, FALSE, FALSE, 0, 6.00)
ON CONFLICT (id) DO NOTHING;

-- Helpful Indexes for fast live queue lookups
CREATE INDEX IF NOT EXISTS idx_visits_status_created_at
  ON public.visits (status, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_visits_patient_id
  ON public.visits (patient_id);

CREATE INDEX IF NOT EXISTS idx_visits_token_number
  ON public.visits (token_number);

CREATE INDEX IF NOT EXISTS idx_patients_phone
  ON public.patients (phone);

-- Enable Row Level Security (RLS)
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinic_state ENABLE ROW LEVEL SECURITY;

-- Demo-friendly RLS Policies (Open access for anon/authenticated clients)
-- Note: For strict production multi-hospital deployments, replace these with
-- Supabase Auth + hospital_id scoped policies.
DROP POLICY IF EXISTS "Allow public read patients" ON public.patients;
DROP POLICY IF EXISTS "Allow public insert patients" ON public.patients;
DROP POLICY IF EXISTS "Allow public update patients" ON public.patients;
CREATE POLICY "Allow public read patients" ON public.patients FOR SELECT USING (true);
CREATE POLICY "Allow public insert patients" ON public.patients FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update patients" ON public.patients FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read visits" ON public.visits;
DROP POLICY IF EXISTS "Allow public insert visits" ON public.visits;
DROP POLICY IF EXISTS "Allow public update visits" ON public.visits;
DROP POLICY IF EXISTS "Allow public delete visits" ON public.visits;
CREATE POLICY "Allow public read visits" ON public.visits FOR SELECT USING (true);
CREATE POLICY "Allow public insert visits" ON public.visits FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update visits" ON public.visits FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow public delete visits" ON public.visits FOR DELETE USING (true);

DROP POLICY IF EXISTS "Allow public read clinic_state" ON public.clinic_state;
DROP POLICY IF EXISTS "Allow public update clinic_state" ON public.clinic_state;
CREATE POLICY "Allow public read clinic_state" ON public.clinic_state FOR SELECT USING (true);
CREATE POLICY "Allow public update clinic_state" ON public.clinic_state FOR UPDATE USING (true) WITH CHECK (true);

-- Enable Supabase Realtime publication for live updates across all screens
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'visits'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.visits;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'clinic_state'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.clinic_state;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'patients'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.patients;
  END IF;
END $$;

-- Optional: Helper function to automatically update clinic_state.updated_at
CREATE OR REPLACE FUNCTION public.touch_clinic_state_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_clinic_state_updated_at ON public.clinic_state;
CREATE TRIGGER trg_clinic_state_updated_at
  BEFORE UPDATE ON public.clinic_state
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_clinic_state_updated_at();

-- Optional: Seed demo patients & visits for instant testing (comment out if undesired)
INSERT INTO public.patients (phone, name, age, email, preferred_lang)
VALUES
  ('9876543210', 'Lakshmi Narayanan', 64, 'lakshmi.n@example.com', 'ta'),
  ('9876543211', 'Arjun Verma', 32, 'arjun.verma@example.com', 'hi'),
  ('9876543212', 'Priya Nair', 28, 'priya.nair@example.com', 'ml'),
  ('9876543213', 'Ramesh Kulkarni', 51, 'ramesh.k@example.com', 'mr')
ON CONFLICT (phone) DO NOTHING;

-- Insert one completed historical visit for Lakshmi so the Doctor portal immediately shows visit history
INSERT INTO public.visits (patient_id, token_number, priority, status, symptoms, doctor_notes, prescription, wait_minutes, created_at, called_at, completed_at)
SELECT
  id, 'T-000', 'followup', 'completed',
  'Routine blood pressure check & dizziness',
  'BP 142/88 mmHg. Advised low-sodium diet and daily morning walk.',
  'Tab. Amlodipine 5mg OD (30 days), Tab. Paracetamol 500mg SOS',
  8,
  now() - interval '7 days',
  now() - interval '7 days' + interval '8 minutes',
  now() - interval '7 days' + interval '14 minutes'
FROM public.patients WHERE phone = '9876543210'
AND NOT EXISTS (
  SELECT 1 FROM public.visits WHERE token_number = 'T-000'
);
