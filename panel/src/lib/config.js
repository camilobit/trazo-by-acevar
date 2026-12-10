const env = import.meta.env;

export const SUPABASE_URL = (env.VITE_SUPABASE_URL || '').trim();
export const SUPABASE_ANON_KEY = (env.VITE_SUPABASE_ANON_KEY || '').trim();
export const URL_SITIO = (env.VITE_URL_SITIO || '').trim().replace(/\/+$/, '');
export const MARCA = (env.VITE_MARCA || 'Ingeniería ACEVAR').trim();
export const CONFIGURADO = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

// Límite de subida del plan gratuito de Supabase (ajústalo si tienes plan Pro).
export const LIMITE_MB = 50;
