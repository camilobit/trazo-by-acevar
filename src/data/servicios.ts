// ─────────────────────────────────────────────────────────────
// SERVICIOS Y MÉTODO DE TRABAJO
// ─────────────────────────────────────────────────────────────

export const SERVICIOS = [
  {
    id: 'presupuesto',
    t: 'Cotización y análisis de presupuesto',
    d: 'Medimos tu obra, calculamos cantidades de cada actividad y armamos un presupuesto desglosado. También revisamos cotizaciones que ya tengas para saber si están bien.',
    recibes: ['Metraje por actividad', 'Presupuesto con valores unitarios', 'Lista de materiales con cantidades'],
  },
  {
    id: 'remodelacion',
    t: 'Remodelación de apartamentos y casas',
    d: 'Pisos, baños, cocinas, muros, cielos rasos, pintura e instalaciones. Desde un espacio hasta el inmueble completo.',
    recibes: ['Cronograma por etapas', 'Cortes de obra medidos', 'Entrega con recorrido final'],
  },
  {
    id: 'construccion',
    t: 'Construcción',
    d: 'Obra nueva de vivienda y locales: desde la planeación y las cantidades hasta los acabados.',
    recibes: ['Planeación y control de costos', 'Seguimiento de avance', 'Coordinación de oficios'],
  },
  {
    id: 'mano-de-obra',
    t: 'Solo mano de obra',
    d: 'Tú compras los materiales; nosotros ponemos el equipo y cobramos por cantidad ejecutada. Te decimos exactamente qué comprar y cuánto.',
    recibes: ['Precio por m² o por unidad', 'Lista exacta de compras', 'Control del desperdicio'],
  },
  {
    id: 'acompanamiento',
    t: 'Supervisión de obra',
    d: 'Si ya tienes contratista, te acompañamos: verificamos cantidades, calidad y que lo cobrado corresponda a lo ejecutado.',
    recibes: ['Visitas de control', 'Verificación de cortes', 'Informe de hallazgos'],
  },
];

// El método es una secuencia real; por eso va numerado.
export const METODO = [
  { t: 'Visita técnica', d: 'Vamos al sitio, escuchamos qué quieres hacer y revisamos el estado real del espacio.' },
  { t: 'Metraje', d: 'Medimos cada superficie y cada punto. Esas cantidades son la base de todo lo que se cobra.' },
  { t: 'Presupuesto desglosado', d: 'Actividad por actividad: unidad, cantidad, valor unitario y total. Tú eliges la modalidad.' },
  { t: 'Obra por cortes', d: 'Ejecutamos por etapas. En cada corte se mide lo hecho y se cobra solo eso.' },
  { t: 'Entrega', d: 'Recorrido final contigo, ajustes pendientes y cierre de cuentas con el metraje final.' },
];

export const PREGUNTAS = [
  {
    p: '¿Por qué no publican sus precios reales?',
    r: 'Porque cada obra cambia según el estado del espacio, el material y la ciudad. Los valores del sitio son de ejemplo para que entiendas cómo se arma la cuenta; el precio real sale del metraje en tu visita técnica.',
  },
  {
    p: '¿Qué pasa si al final se ejecuta menos de lo presupuestado?',
    r: 'Pagas lo ejecutado. El presupuesto es un estimado basado en el metraje; la cuenta final se hace con lo realmente construido y medido.',
  },
  {
    p: '¿Y si aparece algo que no estaba previsto?',
    r: 'Te lo mostramos antes de hacerlo, con su cantidad y su valor. Nada se ejecuta ni se cobra sin tu aprobación.',
  },
  {
    p: '¿Puedo comprar yo los materiales?',
    r: 'Sí. En la modalidad de solo mano de obra te entregamos la lista con cantidades exactas, incluido el desperdicio normal, para que compres donde prefieras.',
  },
  {
    p: '¿En qué ciudades trabajan?',
    r: 'Hemos ejecutado obras en Bogotá, Cajicá, Villavicencio e Ibagué. Si estás en otra ciudad, escríbenos y lo revisamos.',
  },
];
