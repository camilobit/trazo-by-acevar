import { useEffect, useState } from 'react';
import { useAuth } from '../../lib/auth.jsx';
import { Link, Redirigir } from '../../lib/router.jsx';
import { Cargando, Aviso, Insignia, Boton, useDatos } from '../../components/UI.jsx';
import ProyectoForm from '../../components/ProyectoForm.jsx';
import Icon from '../../components/Icon.jsx';
import { ESTADOS, MODALIDADES } from '../../lib/formato.js';
import { semaforo } from '../../lib/calculos.js';
import { cargarObra } from './datos.js';
import Resumen from './Resumen.jsx';
import Presupuesto from './Presupuesto.jsx';
import Avances from './Avances.jsx';
import Cortes from './Cortes.jsx';
import Pagos from './Pagos.jsx';
import Costos from './Costos.jsx';
import Bitacora from './Bitacora.jsx';
import Archivos from './Archivos.jsx';
import Accesos from './Accesos.jsx';
import SitioWeb from './SitioWeb.jsx';

// Pestañas según lo que el rol puede hacer en esta obra (la base aplica los mismos permisos).
function pestanas(d) {
  const p = d.permisos;
  const cliente = d.rol === 'cliente';
  return [
    ['resumen', 'Resumen'],
    ['presupuesto', p.dinero ? 'Presupuesto' : 'Cantidades'],
    p.equipo && ['avances', 'Avances'],
    p.dinero && ['cortes', cliente ? 'Cortes y pagos' : 'Cortes'],
    p.dinero && !cliente && ['pagos', 'Pagos'],
    p.costos && ['costos', 'Costos'],
    ['bitacora', 'Bitácora'],
    ['archivos', cliente ? 'Fotos y archivos' : 'Archivos'],
    p.accesos && ['accesos', 'Accesos'],
    p.publicar && ['sitio', 'Sitio web'],
  ].filter(Boolean);
}
const COMPONENTES = { resumen: Resumen, presupuesto: Presupuesto, avances: Avances, cortes: Cortes, pagos: Pagos, costos: Costos, bitacora: Bitacora, archivos: Archivos, accesos: Accesos, sitio: SitioWeb };

export default function Obra({ id, tab = 'resumen' }) {
  const [editar, setEditar] = useState(false);
  const { cargando, datos: d, error, recargar } = useDatos(() => cargarObra(id), [id]);
  const { empresa, setEmpresaId } = useAuth();
  const empresaId = d?.resumen?.empresa_id;
  useEffect(() => { if (empresaId && empresa(empresaId)) setEmpresaId(empresaId); }, [empresaId, empresa, setEmpresaId]);

  if (cargando && !d) return <div className="pag"><Cargando /></div>;
  if (error && !d) return <div className="pag"><Aviso tipo="error">{error}</Aviso><Link to="/" className="enlace-b">Volver</Link></div>;

  const lista = pestanas(d);
  if (!lista.some(([k]) => k === tab)) return <Redirigir a={`/obra/${id}`} />;
  const Comp = COMPONENTES[tab];
  const p = d.resumen;
  const s = semaforo(p);

  return (
    <div className="pag">
      <header className="obra-enc">
        {d.permisos.equipo && <Link to={`/e/${p.empresa_id}`} className="migas-p"><Icon name="flecha" size={15} />{p.empresa_nombre}</Link>}
        <div className="obra-enc__fila">
          <div>
            <h1>{p.nombre}</h1>
            <p className="obra-enc__meta">
              <span>{p.codigo}</span><span>{p.ciudad}</span>
              {p.cliente_nombre && d.rol !== 'cliente' && <span>{p.cliente_nombre}</span>}
              {d.rol === 'cliente' && <span>{p.empresa_nombre}</span>}
              {p.moneda === 'USD' && <span>USD</span>}
              <span>{MODALIDADES[p.modalidad]}</span>
            </p>
          </div>
          <div className="obra-enc__acc">
            <Insignia tono={s.tono}>{p.estado === 'ejecucion' ? s.texto : ESTADOS[p.estado]}</Insignia>
            {d.permisos.editar && <Boton icono="editar" onClick={() => setEditar(true)}>Editar datos</Boton>}
          </div>
        </div>
        <nav className="pestanas-p" aria-label="Secciones de la obra">
          {lista.map(([k, t]) => (
            <Link key={k} to={k === 'resumen' ? `/obra/${id}` : `/obra/${id}/${k}`} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined}>{t}</Link>
          ))}
        </nav>
      </header>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Comp d={d} recargar={recargar} />
      {d.permisos.editar && <ProyectoForm abierto={editar} onCerrar={() => setEditar(false)} proyecto={d.proyecto} onGuardado={recargar} />}
    </div>
  );
}
