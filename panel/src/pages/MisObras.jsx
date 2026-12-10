import { db } from '../lib/api.js';
import { Link } from '../lib/router.jsx';
import { useAuth } from '../lib/auth.jsx';
import { Cargando, Aviso, Vacio, Barra, Insignia } from '../components/UI.jsx';
import { useDatos } from '../components/UI.jsx';
import { ESTADOS, pct } from '../lib/formato.js';

export default function MisObras() {
  const { perfil } = useAuth();
  const { cargando, datos, error } = useDatos(() => db.listar('v_proyectos', { orden: 'creado', asc: false }), []);

  return (
    <div className="pag">
      <header className="pag__enc">
        <div>
          <h1>Hola{perfil?.nombre ? `, ${perfil.nombre.split(' ')[0]}` : ''}</h1>
          <p>Estas son las obras a las que tienes acceso.</p>
        </div>
      </header>
      {cargando ? <Cargando /> : error ? <Aviso tipo="error">{error}</Aviso> : !datos.length ? (
        <Vacio titulo="Todavía no tienes obras asignadas">
          Si te invitaron a una obra, verifica que entraste con el mismo correo de la invitación. Si el problema sigue, escríbele al ingeniero a cargo.
        </Vacio>
      ) : (
        <ul className="lista-obras">
          {datos.map((p) => (
            <li key={p.id}>
              <Link to={`/obra/${p.id}`} className="obra-c">
                <div className="obra-c__enc">
                  <span className="obra-c__cod">{p.codigo}</span>
                  <Insignia tono={p.estado === 'ejecucion' ? 'ok' : 'neutro'}>{ESTADOS[p.estado]}</Insignia>
                </div>
                <h2>{p.nombre}</h2>
                <p className="obra-c__lug">{p.ciudad}{p.mi_rol === 'residente' ? ', como residente' : ''}</p>
                <div className="obra-c__av">
                  <span>Avance</span><b>{pct(p.pct_ejecutado)}</b>
                </div>
                <Barra valor={p.pct_ejecutado} marca={p.pct_tiempo} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
