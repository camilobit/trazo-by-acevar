// Verificación en dos pasos (TOTP de Supabase Auth).
// Propietarios, administradores, contabilidad y el superadministrador la necesitan: sin una
// sesión "aal2" la base no les muestra ningún dato. El panel la pide al entrar.
import { supabase } from './supabase.js';

export async function nivelActual() {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.currentLevel || 'aal1';
}

export async function factoresVerificados() {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  return (data?.totp || []).filter((f) => f.status === 'verified');
}

export async function verificarCodigo(factorId, codigo) {
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: String(codigo).replace(/\D/g, '') });
  if (error) throw new Error(/invalid|expired/i.test(error.message) ? 'Código incorrecto o vencido. Usa el que muestra la app en este momento.' : error.message);
}

// Inscribe un factor nuevo. Antes borra los intentos sin terminar (Supabase rechaza nombres repetidos).
export async function inscribir() {
  const { data: lista } = await supabase.auth.mfa.listFactors();
  for (const f of (lista?.all || []).filter((x) => x.status !== 'verified')) {
    await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Trazo ${new Date().toISOString().slice(0, 10)}` });
  if (error) throw error;
  return { id: data.id, qr: data.totp.qr_code, secreto: data.totp.secret };
}

export async function quitar(factorId) {
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw error;
}
