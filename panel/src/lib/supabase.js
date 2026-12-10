import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

// Todo el panel trabaja en el esquema `obras` de la base compartida con ACEVAR GROUP.
export const supabase = createClient(SUPABASE_URL || 'http://localhost', SUPABASE_ANON_KEY || 'sin-configurar', {
  db: { schema: 'obras' },
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
