import { createClient } from '@supabase/supabase-js';
export const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://unset.invalid', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'unset');
