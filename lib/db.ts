import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

export const dbConfigured =
  /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(supabaseUrl) &&
  supabaseAnonKey.length > 20;

// Keep module initialization safe, but never silently treat placeholder values as valid configuration.
export const db = createClient(
  dbConfigured ? supabaseUrl : 'https://missing-project.supabase.co',
  dbConfigured ? supabaseAnonKey : 'missing-anon-key-placeholder',
);
