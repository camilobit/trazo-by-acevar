import { useEffect, useState } from 'react';
import { db, publicarSitio } from '../../lib/api.js';
import { Campo, Boton, Aviso, Cargando } from '../../components/UI.jsx';

export default function Ajustes() {
  const [hook, setHook] = useState('');
  const [cargando, setCargando] = useState(true);
  const [msg, setMsg] = useState({ tipo: 'info', texto: '' });
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    db.listar('ajustes').then((r) => setHook(r[0]?.deploy_hook || '')).catch((e) => setMsg({ tipo: 'error', texto: e.message })).finally(() => setCargando(false));
  }, []);

  async function guardar() {
    setMsg({ tipo: 'info', texto: '' });
    const v = hook.trim();
    if (v && !/^https:\/\/api\.cloudflare\.com\/client\/v4\/pages\/webhooks\/deploy_hooks\//.test(v)) { setMsg({ tipo: 'error', texto: 'El Deploy Hook de Cloudflare empieza por https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/' }); return; }
    setOcupado(true);
    try { await db.actualizar('ajustes', 1, { deploy_hook: v || null, actualizado: new Date().toISOString() }); setMsg({ tipo: 'info', texto: 'Guardado.' }); }
    catch (e) { setMsg({ tipo: 'error', texto: e.message }); } finally { setOcupado(false); }
  }

  async function probar() {
    setMsg({ tipo: 'info', texto: '' });
    try { await publicarSitio(); setMsg({ tipo: 'info', texto: 'Listo: Cloudflare está reconstruyendo el sitio. Los cambios se ven en 1 o 2 minutos.' }); }
    catch (e) { setMsg({ tipo: 'error', texto: e.message }); }
  }

  if (cargando) return <div className="pag"><Cargando /></div>;
  return (
    <div className="pag pag--angosta">
      <header className="pag__enc"><div><h1>Ajustes</h1><p>Conexión del panel con el sitio público.</p></div></header>
      <section className="tarjeta">
        <h2>Publicar en el sitio web</h2>
        <p className="nota">
          El sitio se reconstruye con los proyectos marcados como públicos. En Cloudflare, abre el proyecto del sitio
          (Workers &amp; Pages), ve a Settings → Builds → Deploy hooks, crea uno llamado "Panel" para la rama principal y pega aquí la URL.
        </p>
        <Campo etiqueta="Deploy Hook de Cloudflare" ayuda="Solo tú puedes ver esta dirección.">
          <input value={hook} onChange={(e) => setHook(e.target.value)} placeholder="https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/…" />
        </Campo>
        <div className="acciones">
          <Boton tipo="tinta" onClick={guardar} cargando={ocupado}>Guardar</Boton>
          <Boton icono="mundo" onClick={probar} disabled={!hook}>Publicar ahora</Boton>
        </div>
        <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>
      </section>
      <section className="tarjeta">
        <h2>Quién puede hacer qué</h2>
        <table className="tabla tabla--roles">
          <thead><tr><th /><th>Admin</th><th>Residente</th><th>Cliente</th></tr></thead>
          <tbody>
            {[
              ['Ver avance, presupuesto y bitácora', '✓', '✓', '✓'],
              ['Registrar avances, bitácora y fotos', '✓', '✓', ''],
              ['Ver cortes y pagos', '✓', '', '✓'],
              ['Ver costos reales y utilidad', '✓', '', ''],
              ['Editar presupuesto, cortes y pagos', '✓', '', ''],
              ['Publicar en el sitio web', '✓', '', ''],
            ].map(([t, ...c]) => <tr key={t}><td>{t}</td>{c.map((v, i) => <td key={i} className="c">{v}</td>)}</tr>)}
          </tbody>
        </table>
        <p className="nota">El administrador se define en la tabla <code>public.admins</code> de la base (la misma de ACEVAR GROUP). Residentes y clientes se invitan desde la pestaña Accesos de cada obra.</p>
      </section>
    </div>
  );
}
