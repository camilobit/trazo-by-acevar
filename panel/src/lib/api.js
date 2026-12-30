import { supabase } from './supabase.js';
import { LIMITE_MB } from './config.js';
import { slugify } from './formato.js';

// Los errores de la base vienen como "CODIGO: mensaje". Mostramos solo el mensaje.
export function mensajeDeError(e) {
  const m = String(e?.message || e || 'Ocurrió un error');
  const i = m.indexOf(': ');
  if (i > 0 && /^[A-Z_]{4,}$/.test(m.slice(0, i))) return m.slice(i + 2);
  if (/row-level security|permission denied/i.test(m)) return 'No tienes permiso para esta acción.';
  if (/duplicate key/i.test(m)) return /slug/.test(m) ? 'Esa dirección web ya la usa otro proyecto.' : 'Ese registro ya existe.';
  if (/violates check constraint/i.test(m)) return 'Revisa los datos: hay un valor que no es válido.';
  if (/violates foreign key/i.test(m)) return 'No se puede borrar: hay registros que dependen de este.';
  if (/schema must be one of|Invalid schema/i.test(m)) return 'Falta exponer el esquema "obras" en Supabase (Integrations > Data API > Exposed schemas).';
  if (/payload too large|exceeded the maximum allowed size|413/i.test(m)) return `El archivo supera el límite de subida (${LIMITE_MB} MB). Usa un enlace externo para videos grandes.`;
  if (/Failed to fetch|NetworkError/i.test(m)) return 'No hay conexión con el servidor. Revisa tu internet.';
  return m;
}

const lanzar = (error) => { if (error) throw new Error(mensajeDeError(error)); };

export async function rpc(nombre, args = {}) {
  const { data, error } = await supabase.rpc(nombre, args);
  lanzar(error);
  return data;
}

// Acceso genérico a tablas y vistas del esquema obras.
export const db = {
  async listar(tabla, { select = '*', eq = [], orden, asc = true, limite } = {}) {
    let q = supabase.from(tabla).select(select);
    for (const [c, v] of eq) q = q.eq(c, v);
    if (orden) for (const o of [].concat(orden)) q = q.order(o, { ascending: asc });
    if (limite) q = q.limit(limite);
    const { data, error } = await q;
    lanzar(error);
    return data || [];
  },
  async uno(tabla, id, select = '*') {
    const { data, error } = await supabase.from(tabla).select(select).eq('id', id).maybeSingle();
    lanzar(error);
    return data;
  },
  // select: columnas que devuelve. En 'items' usa 'id' (el equipo no lee los precios de la tabla).
  // select = null: no pide la fila de vuelta (para obras nuevas, cuyo permiso de lectura depende
  // de la misma fila; el id se genera en el navegador).
  async insertar(tabla, fila, select = '*') {
    if (select === null) {
      const { error } = await supabase.from(tabla).insert(fila);
      lanzar(error);
      return fila;
    }
    const { data, error } = await supabase.from(tabla).insert(fila).select(select).single();
    lanzar(error);
    return data;
  },
  async insertarVarios(tabla, filas) {
    const { error } = await supabase.from(tabla).insert(filas);
    lanzar(error);
  },
  async actualizar(tabla, id, cambios, campo = 'id') {
    const { error } = await supabase.from(tabla).update(cambios).eq(campo, id);
    lanzar(error);
  },
  async borrar(tabla, id, campo = 'id') {
    const { error } = await supabase.from(tabla).delete().eq(campo, id);
    lanzar(error);
  },
  async borrarDonde(tabla, filtros) {
    let q = supabase.from(tabla).delete();
    for (const [c, v] of filtros) q = q.eq(c, v);
    const { error } = await q;
    lanzar(error);
  },
};

// ───────── Archivos ─────────

export function tipoDeArchivo(file) {
  const n = file.name.toLowerCase();
  if (file.type.startsWith('image/')) return 'foto';
  if (file.type.startsWith('video/')) return 'video';
  if (/\.(ply|splat|ksplat|spz|sog)$/.test(n)) return 'splat';
  return 'documento';
}

// Reduce fotos grandes antes de subirlas (ahorra espacio y datos del cliente).
async function reducirImagen(file, max = 1920, calidad = 0.82) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const escala = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (escala === 1 && file.size < 1.5 * 1024 * 1024) return file;
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(bmp.width * escala);
    lienzo.height = Math.round(bmp.height * escala);
    lienzo.getContext('2d').drawImage(bmp, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise((r) => lienzo.toBlob(r, 'image/jpeg', calidad));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

function rutaPara(proyectoId, nombre) {
  const ext = (nombre.match(/\.(\w{1,6})$/) || [, 'bin'])[1].toLowerCase();
  const base = slugify(nombre.replace(/\.\w+$/, '')) || 'archivo';
  return `${proyectoId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}-${base}.${ext}`;
}

export async function subirArchivo(proyectoId, file, { publico = false, ...datos } = {}) {
  const tipo = datos.tipo || tipoDeArchivo(file);
  const final = tipo === 'foto' ? await reducirImagen(file) : file;
  if (final.size > LIMITE_MB * 1024 * 1024) {
    throw new Error(`"${file.name}" pesa ${(final.size / 1048576).toFixed(0)} MB y el límite es ${LIMITE_MB} MB. Súbelo a YouTube (oculto) o a otro alojamiento y agrégalo como enlace.`);
  }
  const bucket = publico ? 'publico' : 'obras';
  const ruta = rutaPara(proyectoId, final.name);
  const { error } = await supabase.storage.from(bucket).upload(ruta, final, { contentType: final.type || 'application/octet-stream', upsert: false });
  lanzar(error);
  try {
    return await db.insertar('medios', { proyecto_id: proyectoId, tipo, bucket, ruta, publico, titulo: datos.titulo || file.name.replace(/\.\w+$/, ''), ...datos });
  } catch (e) {
    await supabase.storage.from(bucket).remove([ruta]);
    throw e;
  }
}

export async function borrarMedio(m) {
  await db.borrar('medios', m.id);
  if (m.ruta) await supabase.storage.from(m.bucket).remove([m.ruta]);
}

// Pasa un archivo entre el bucket privado y el público (para mostrarlo o no en el sitio web).
export async function cambiarPublico(m, publico) {
  if (!m.ruta) return db.actualizar('medios', m.id, { publico });
  const origen = m.bucket, destino = publico ? 'publico' : 'obras';
  if (origen === destino) return;
  const { data: blob, error: e1 } = await supabase.storage.from(origen).download(m.ruta);
  lanzar(e1);
  const { error: e2 } = await supabase.storage.from(destino).upload(m.ruta, blob, { contentType: blob.type || 'application/octet-stream', upsert: true });
  lanzar(e2);
  await db.actualizar('medios', m.id, { bucket: destino, publico });
  await supabase.storage.from(origen).remove([m.ruta]);
}

// Enlaces para ver los archivos: públicos directos; privados firmados por 1 hora.
export async function enlacesDe(medios) {
  const res = {};
  const privados = medios.filter((m) => m.ruta && m.bucket === 'obras').map((m) => m.ruta);
  if (privados.length) {
    const { data, error } = await supabase.storage.from('obras').createSignedUrls(privados, 3600);
    lanzar(error);
    for (const d of data || []) if (d.signedUrl) res[d.path] = d.signedUrl;
  }
  for (const m of medios) {
    if (m.url_externa) res[m.id] = m.url_externa;
    else if (m.bucket === 'publico') res[m.id] = supabase.storage.from('publico').getPublicUrl(m.ruta).data.publicUrl;
    else res[m.id] = res[m.ruta];
  }
  return res;
}

// "Publicar en el sitio": dispara una nueva compilación del sitio en Cloudflare Pages.
export async function publicarSitio() {
  const hook = await rpc('deploy_hook');
  if (!hook) throw new Error('Configura primero el Deploy Hook de Cloudflare en Ajustes.');
  await fetch(hook, { method: 'POST', mode: 'no-cors' });
}
