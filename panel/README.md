# Panel de obra · Ingeniería ACEVAR

Plataforma de control e interventoría de obra. React 18 + Vite + Supabase (la misma base de ACEVAR GROUP, esquema `obras`).
Se despliega como un **segundo proyecto en Vercel** desde este mismo repositorio (carpeta `panel/`).

## Roles

| | Admin (tú) | Residente (ej. José) | Cliente |
|---|---|---|---|
| Ver avance, presupuesto, bitácora y fotos | ✓ | ✓ (sin valores en pesos) | ✓ |
| Registrar avances, bitácora y fotos | ✓ | ✓ | |
| Ver cortes y pagos | ✓ | | ✓ |
| Ver costos reales y utilidad | ✓ | | |
| Editar presupuesto, cortes, pagos, accesos | ✓ | | |
| Publicar en el sitio web | ✓ | | |

Estas reglas no dependen de la pantalla: las aplica la base de datos (RLS). Aunque alguien manipule la app,
un cliente no puede leer costos ni un residente pagos.

## Cómo se trabaja una obra

1. **Nueva obra** (Tablero): nombre, cliente, ciudad, fechas de inicio y fin previsto. Las fechas activan el
   semáforo (avance vs. tiempo) y la curva S.
2. **Presupuesto**: agrega ítems o usa **Pegar desde Excel**. Columnas en este orden:
   Capítulo, Código, Descripción, Unidad, Cantidad, Vr. mano de obra, Vr. material.
   El valor unitario es mano de obra + material (material en 0 si el cliente compra los materiales).
3. **Accesos**: escribe el correo del cliente o del residente. Si ya tiene cuenta queda vinculado; si no,
   la invitación se activa sola cuando cree su cuenta con ese correo. Hay un botón para mandarle el enlace por WhatsApp.
4. **Avances**: cada medición en sitio (cantidad ejecutada de un ítem). Es la base de todo lo que se cobra.
   Cantidad negativa = corrección. Si una medición supera lo presupuestado, el panel avisa y la obra queda con alerta.
5. **Cortes**: agrupan las mediciones sin cortar hasta una fecha. Revisa el **acta** (imprimible o PDF), y
   **apruébala**: desde ese momento sus mediciones y los valores unitarios de esos ítems quedan bloqueados.
   Si hay que corregir, se reabre (solo si no tiene pagos).
6. **Pagos**: registra anticipos o pagos de corte. Cuando los pagos de un corte cubren su valor, queda "Pagado" solo.
7. **Costos** (privado): nómina, materiales, transporte, equipos… con soporte opcional (foto o PDF de la factura).
   El panel calcula la **utilidad** = valor ejecutado − costos reales, y el margen.
8. **Bitácora**: el día a día con fotos. Apaga "Visible para el cliente" para notas internas.
9. **Archivos**: fotos, videos, modelos 3D y documentos. Las fotos se reducen solas antes de subir.
   Para el sitio web, etiqueta fotos como **Antes**, **Después** o **Portada** y márcalas con el ícono del mundo.
10. **Sitio web**: activa "Mostrar en el sitio", escribe el resumen y pulsa **Publicar en el sitio**.
    Las cifras (presupuestado vs. ejecutado) solo se publican si lo autorizas **y** la obra está terminada.

### Indicadores

- **Avance (%)**: valor ejecutado / valor presupuestado (ponderado por plata, no por número de ítems).
- **Tiempo (%)**: días transcurridos / días entre inicio y fin previsto. La línea amarilla en las barras.
- **Semáforo**: al día si el avance está a menos de 5 puntos del tiempo; ligeramente atrasada hasta 15; atrasada si es más.
- **Por facturar**: ejecutado que aún no está en un corte aprobado.
- **Por cobrar**: cortes aprobados menos todos los pagos (incluidos anticipos).

## Desarrollo local

```bash
cd panel
cp .env.example .env     # pon la URL y la anon key de Supabase
npm install
npm run dev              # http://localhost:5174
```

## Estructura

```
src/
  lib/          supabase.js (esquema obras), api.js (datos y archivos), auth.jsx, router.jsx, calculos.js, formato.js
  components/   UI, Shell (menú), Medios (subir, galería, enlaces), Curva (curva S), ProyectoForm
  pages/        Entrar, Restablecer, MisObras
  pages/admin/  Tablero, Solicitudes, Ajustes
  pages/obra/   Obra (pestañas) + Resumen, Presupuesto, Avances, Cortes, Pagos, Costos, Bitacora, Archivos, Accesos, SitioWeb, Acta
```

## Límites a tener en cuenta

- **Tamaño de archivos**: el plan gratuito de Supabase limita cada subida (50 MB por defecto). Videos largos:
  súbelos a YouTube como "oculto" y agrégalos con **Agregar enlace de video**. Si pasas a un plan Pro, sube el límite
  en Supabase y cambia `LIMITE_MB` en `src/lib/config.js`.
- **Correos de acceso**: el correo incorporado de Supabase envía pocos mensajes por hora. Para producción
  configura un SMTP propio (por ejemplo Resend) en Authentication → Emails.
