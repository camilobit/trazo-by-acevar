import { Link } from '../../lib/router.jsx';
import { Cargando, Aviso, Boton, useDatos } from '../../components/UI.jsx';
import { Sello } from '../../components/Shell.jsx';
import { num, fecha, ESTADOS_CORTE, MODALIDADES } from '../../lib/formato.js';
import { datosActa, agrupar } from '../../lib/calculos.js';
import { cargarObra } from './datos.js';

// Acta de corte imprimible (Ctrl+P o el botón "Imprimir / PDF").
export default function Acta({ id, corteId }) {
  const { cargando, datos: d, error } = useDatos(() => cargarObra(id), [id]);
  if (cargando) return <main className="centro"><Cargando /></main>;
  if (error) return <main className="centro"><Aviso tipo="error">{error}</Aviso></main>;
  const corte = d.cortes.find((c) => c.id === corteId);
  if (!corte) return <main className="centro"><Aviso tipo="error">Este corte no existe o no tienes acceso.</Aviso></main>;

  const a = datosActa(corte, d.cortes, d.avances, d.items);
  const pagosCorte = d.pagos.filter((p) => p.corte_id === corte.id);
  const p = d.resumen;
  const pesos = d.$;

  return (
    <div className="acta-p">
      <div className="acta-p__barra no-imp">
        <Link to={`/obra/${id}/cortes`} className="enlace-b">Volver a la obra</Link>
        <Boton tipo="tinta" icono="imprimir" onClick={() => window.print()}>Imprimir / PDF</Boton>
      </div>
      <article className="acta">
        <header className="acta__enc">
          <div className="acta__marca"><Sello tam={40} /><div><b>{p.empresa_nombre}</b><span>Acta de corte de obra{p.moneda === 'USD' ? ', valores en USD' : ''}</span></div></div>
          <div className="acta__num"><span>Corte</span><b>N.º {corte.numero}</b><span className={`acta__est est-${corte.estado}`}>{ESTADOS_CORTE[corte.estado]}</span></div>
        </header>
        <dl className="acta__datos">
          <div><dt>Obra</dt><dd>{p.nombre}</dd></div>
          <div><dt>Código</dt><dd>{p.codigo}</dd></div>
          <div><dt>Cliente</dt><dd>{p.cliente_nombre || '—'}</dd></div>
          <div><dt>Ciudad</dt><dd>{p.ciudad}</dd></div>
          <div><dt>Fecha de corte</dt><dd>{fecha(corte.fecha)}</dd></div>
          <div><dt>Modalidad</dt><dd>{MODALIDADES[p.modalidad]}</dd></div>
        </dl>
        <table className="acta__tabla">
          <thead>
            <tr>
              <th>Actividad</th><th>Und</th><th className="n">Presup.</th><th className="n">Anterior</th><th className="n">Este corte</th><th className="n">Acumulado</th><th className="n">Vr. unitario</th><th className="n">Vr. este corte</th>
            </tr>
          </thead>
          {agrupar(a.filas, 'capitulo').map(([cap, filas]) => (
            <tbody key={cap}>
              <tr className="fila-cap"><th colSpan={8}>{cap}</th></tr>
              {filas.map((f) => (
                <tr key={f.id}>
                  <td>{f.codigo && <span className="cod">{f.codigo}</span>}{f.descripcion}</td><td>{f.unidad}</td>
                  <td className="n">{num(f.cantidad)}</td><td className="n">{num(f.anterior)}</td><td className="n"><b>{num(f.este)}</b></td>
                  <td className={`n ${f.acumulado > Number(f.cantidad) ? 't-mal' : ''}`}>{num(f.acumulado)}</td>
                  <td className="n">{pesos(f.vu)}</td><td className="n"><b>{pesos(f.vrEste)}</b></td>
                </tr>
              ))}
            </tbody>
          ))}
          <tfoot>
            <tr><td colSpan={7}>Valor de este corte</td><td className="n">{pesos(a.totalEste)}</td></tr>
          </tfoot>
        </table>
        <div className="acta__res">
          <dl>
            <div><dt>Valor del presupuesto</dt><dd>{pesos(a.presupuesto)}</dd></div>
            <div><dt>Ejecutado acumulado (con este corte)</dt><dd>{pesos(a.totalAcumulado)}</dd></div>
            <div><dt>Avance acumulado</dt><dd>{a.presupuesto ? `${num((a.totalAcumulado / a.presupuesto * 100).toFixed(1))} %` : '—'}</dd></div>
            <div><dt>Pagado sobre este corte</dt><dd>{pesos(pagosCorte.reduce((s, x) => s + Number(x.valor), 0))}</dd></div>
            <div className="fuerte"><dt>Saldo de este corte</dt><dd>{pesos(a.totalEste - pagosCorte.reduce((s, x) => s + Number(x.valor), 0))}</dd></div>
          </dl>
          {corte.observaciones && <p><b>Observaciones:</b> {corte.observaciones}</p>}
          <p className="acta__nota">Las cantidades corresponden a obra medida en sitio. Los valores unitarios son los del presupuesto aprobado.</p>
        </div>
        <footer className="acta__firmas">
          <div><span /><b>Director de obra</b><small>{p.empresa_nombre}</small></div>
          <div><span /><b>Cliente</b><small>{p.cliente_nombre || ''}</small></div>
        </footer>
      </article>
    </div>
  );
}
