import { useState } from 'react';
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

const PESTANAS = {
  admin: [['resumen', 'Resumen'], ['presupuesto', 'Presupuesto'], ['avances', 'Avances'], ['cortes', 'Cortes'], ['pagos', 'Pagos'], ['costos', 'Costos'], ['bitacora', 'Bitácora'], ['archivos', 'Archivos'], ['accesos', 'Accesos'], ['sitio', 'Sitio web']],
  residente: [['resumen', 'Resumen'], ['avances', 'Avances'], ['presupuesto', 'Cantidades'], ['bitacora', 'Bitácora'], ['archivos', 'Archivos']],
  cliente: [['resumen', 'Resumen'], ['presupuesto', 'Presupuesto'], ['cortes', 'Cortes y pagos'], ['bitacora', 'Bitácora'], ['archivos', 'Fotos y archivos']],
};
const COMPONENTES = { resumen: Resumen, presupuesto: Presupuesto, avances: Avances, cortes: Cortes, pagos: Pagos, costos: Costos, bitacora: Bitacora, archivos: Archivos, accesos: Accesos, sitio: SitioWeb };

export default function Obra({ id, tab = 'resumen' }) {
  const [editar, setEditar] = useState(false);
  const { cargando, datos: d, error, recargar } = useDatos(() => cargarObra(id), [id]);

  if (cargando && !d) return <div className="pag"><Cargando /></div>;
  if (error && !d) return <div className="pag"><Aviso tipo="error">{error}</Aviso><Link to="/" className="enlace-b">Volver</Link></div>;

  const pestanas = PESTANAS[d.rol] || PESTANAS.cliente;
  if (!pestanas.some(([k]) => k === tab)) return <Redirigir a={`/obra/${id}`} />;
  const Comp = COMPONENTES[tab];
  const p = d.resumen;
  const s = semaforo(p);

  return (
    <div className="pag">
      <header className="obra-enc">
        {d.rol === 'admin' && <Link to="/admin" className="migas-p"><Icon name="flecha" size={15} />Tablero</Link>}
        <div className="obra-enc__fila">
          <div>
            <h1>{p.nombre}</h1>
            <p className="obra-enc__meta">
              <span>{p.codigo}</span><span>{p.ciudad}</span>
              {p.cliente_nombre && d.rol !== 'cliente' && <span>{p.cliente_nombre}</span>}
              <span>{MODALIDADES[p.modalidad]}</span>
            </p>
          </div>
          <div className="obra-enc__acc">
            <Insignia tono={s.tono}>{p.estado === 'ejecucion' ? s.texto : ESTADOS[p.estado]}</Insignia>
            {d.rol === 'admin' && <Boton icono="editar" onClick={() => setEditar(true)}>Editar datos</Boton>}
          </div>
        </div>
        <nav className="pestanas-p" aria-label="Secciones de la obra">
          {pestanas.map(([k, t]) => (
            <Link key={k} to={k === 'resumen' ? `/obra/${id}` : `/obra/${id}/${k}`} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined}>{t}</Link>
          ))}
        </nav>
      </header>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Comp d={d} recargar={recargar} />
      {d.rol === 'admin' && <ProyectoForm abierto={editar} onCerrar={() => setEditar(false)} proyecto={d.proyecto} onGuardado={recargar} />}
    </div>
  );
}
