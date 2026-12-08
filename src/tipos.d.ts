// La librería del visor 3D no trae tipos de TypeScript.
declare module '@mkkellogg/gaussian-splats-3d';

interface ImportMetaEnv {
  readonly PUBLIC_WHATSAPP?: string;
  readonly PUBLIC_EMAIL?: string;
  readonly PUBLIC_URL_GROUP?: string;
  readonly PUBLIC_SUPABASE_URL?: string;
  readonly PUBLIC_SUPABASE_ANON_KEY?: string;
}
