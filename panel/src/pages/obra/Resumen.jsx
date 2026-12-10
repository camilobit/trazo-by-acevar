import { Barra, Dato } from '../../components/UI.jsx';
import Curva from '../../components/Curva.jsx';
import { Galeria } from '../../components/Medios.jsx';
import { Link } from '../../lib/router.jsx';
import { pesos, pct, fecha, hoyISO, num } from '../../lib/formato.js';
import { curvaS, agrupar } from '../../lib/calculos.js';
import Icon from '../../components/Icon.jsx';

export default function Resumen({ d }) {
  const p = d.resumen;
  const { real, programado } = curvaS(d.avances, d.items, p);
  const capitulos = agrupar(d.items, 'capitulo').map(([cap, its]) => {
    const pres = its.reduce((s, i) => s + Number(i.vr_presupuestado), 0);
    const ej = its.reduce((s, i) => s + Number(i.vr_ejecutado), 0);
    return { cap, pct: pres ? (ej / pres) * 100 : 0, pres, ej };
  });
  const excedidos = d.items.filter((i) => Number(i.ejecutado) > Number(i.cantidad));
  const diasRest = p.fecha_fin_prevista && p.estado !== 'terminada'
    ? Math.round((new Date(p.fecha_fin_prevista) - new Date(hoyISO())) / 86400000) : null;
  const saldo = Number(p.facturado || 0) - Number(p.pagado || 0);
  const utilidad = Number(p.ejecutado) - Number(p.costo || 0);
  const ultimas = d.bitacora.slice(0, 3);
  const fotos = d.medios.filter((m) => m.tipo === 'foto').slice(-6).reverse();

  return (
    <div className="resumen">
      <section className="tarjeta resumen__av">
        <div className="resumen__pct">
          <span className="dato__e">Avance de la obra</span>
          <b>{pct(p.pct_ejecutado)}</b>
          <Barra valor={p.pct_ejecutado} marca={p.pct_tiempo} grande etiqueta="Avance de la obra" />
          <p className="nota">
            {p.pct_tiempo !== null ? <>Tiempo transcurrido: {pct(p.pct_tiempo)}. </> : 'Sin fechas de cronograma. '}
            {diasRest !== null && (diasRest >= 0 ? `Faltan ${diasRest} días para la entrega prevista.` : `La entrega prevista se pasó hace ${-diasRest} días.`)}
          </p>
        </div>
        <dl className="ficha-p">
          <dt>Inicio</dt><dd>{fecha(p.fecha_inicio)}</dd>
          <dt>Entrega prevista</dt><dd>{fecha(p.fecha_fin_prevista)}</dd>
          {p.fecha_fin_real && <><dt>Entrega real</dt><dd>{fecha(p.fecha_fin_real)}</dd></>}
          {p.area && <><dt>Área</dt><dd>{num(p.area)} m²</dd></>}
        </dl>
      </section>

      {d.dinero && (
        <section className="datos-f">
          <Dato etiqueta="Presupuesto" valor={pesos(p.presupuestado)} />
          <Dato etiqueta="Ejecutado" valor={pesos(p.ejecutado)} sub="Cantidad medida × valor unitario" />
          <Dato etiqueta="Facturado en cortes" valor={pesos(p.facturado)} />
          <Dato etiqueta="Pagado" valor={pesos(p.pagado)} sub={saldo > 0 ? `Saldo por pagar ${pesos(saldo)}` : 'Al día'} tono={saldo > 0 ? 'alerta' : 'ok'} />
          {d.rol === 'admin' && <Dato etiqueta="Utilidad" valor={pesos(utilidad)} sub={`Costos reales ${pesos(p.costo)}${Number(p.ejecutado) > 0 ? `, margen ${pct((utilidad / Number(p.ejecutado) * 100).toFixed(1))}` : ''}`} tono={utilidad < 0 ? 'mal' : 'ok'} />}
        </section>
      )}

      <div className="resumen__dos">
        <section className="tarjeta">
          <h2>Curva de avance</h2>
          <Curva real={real} programado={programado} />
        </section>
        <section className="tarjeta">
          <h2>Avance por capítulo</h2>
          {!capitulos.length ? <p className="nota">Aún no hay presupuesto cargado.</p> : (
            <ul className="caps">
              {capitulos.map((c) => (
                <li key={c.cap}><div><span>{c.cap}</span><b>{pct(c.pct.toFixed(1))}</b></div><Barra valor={c.pct} etiqueta={`Avance de ${c.cap}`} /></li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {d.rol === 'admin' && excedidos.length > 0 && (
        <section className="tarjeta tarjeta--alerta">
          <h2><Icon name="alerta" /> Ítems por encima de lo presupuestado</h2>
          <ul className="lista-simple">
            {excedidos.map((i) => <li key={i.id}>{i.descripcion}: {num(i.ejecutado)} de {num(i.cantidad)} {i.unidad} (+{pesos((Number(i.ejecutado) - Number(i.cantidad)) * Number(i.vr_unitario))})</li>)}
          </ul>
          <p className="nota">Avísale al cliente y acuerda la mayor cantidad antes de incluirla en el próximo corte.</p>
        </section>
      )}

      <div className="resumen__dos">
        <section className="tarjeta">
          <div className="tarjeta__enc"><h2>Últimas novedades</h2><Link to={`/obra/${d.id}/bitacora`} className="enlace-b">Ver bitácora</Link></div>
          {!ultimas.length ? <p className="nota">Todavía no hay registros en la bitácora.</p> : (
            <ul className="novedades">
              {ultimas.map((b) => <li key={b.id}><time>{fecha(b.fecha)}</time><b>{b.titulo}</b>{b.texto && <p>{b.texto}</p>}</li>)}
            </ul>
          )}
        </section>
        <section className="tarjeta">
          <div className="tarjeta__enc"><h2>Fotos recientes</h2><Link to={`/obra/${d.id}/archivos`} className="enlace-b">Ver todas</Link></div>
          <Galeria medios={fotos} vacio="Aún no hay fotos de la obra." />
        </section>
      </div>
    </div>
  );
}
