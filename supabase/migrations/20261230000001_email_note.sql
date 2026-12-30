-- A few words of the shop in the customer's e-mail (Manager → E-mail → "A word from the store"), per language.
-- Additive: the pages and the e-mail function work with and without it. Safe to run twice.
ALTER TABLE public.email_template ADD COLUMN IF NOT EXISTS note text NOT NULL DEFAULT '';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'email_template_note_length' AND conrelid = 'public.email_template'::regclass) THEN
    ALTER TABLE public.email_template ADD CONSTRAINT email_template_note_length CHECK (char_length(note) <= 600);
  END IF;
END $$;
