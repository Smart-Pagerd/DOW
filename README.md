# DOWIE · Generador de cotizaciones

Página estática (HTML + CSS + JavaScript, sin frameworks ni build).

## Uso
1. Subir el PDF de cotización de Neutral Logistics / Pier 17.
2. Revisar y editar la cotización DOWIE generada.
3. Descargar el PDF o guardarla en el catálogo.

## Publicar en GitHub Pages
1. Subir estos archivos a la raíz de un repositorio.
2. Settings → Pages → Branch: `main`, carpeta `/ (root)` → Save.
3. La página queda en `https://USUARIO.github.io/REPOSITORIO/`.

## Archivos
- `index.html`: estructura
- `styles.css`: estilos
- `app.js`: lectura del PDF, cálculo de precio, generación del PDF y catálogo
- `ce.js`: Confirmación de zarpe
- `bl.js` / `bl-assets.js`: House BL
- `ops.js` / `ops-seed.js`: operaciones y documentos (y los datos del Control Mensual)
- `supabase-operaciones.sql`: tablas `operaciones` y `documentos` + almacenamiento
- `supabase-bl.sql`: tabla `house_bls`
- `si.js` / `si-assets.js`: Shipping Instruction (lógica, logo y plantilla de Excel)
- `supabase-shipping.sql`: tablas `clientes` y `shipping_instructions`
- `config.js`: URL y clave pública de Supabase
- `logo.js` / `logo.png`: logo de DOWIE

## Catálogo (Supabase)
1. En Supabase, ejecutar el SQL de la tabla `cotizaciones` (SQL Editor).
2. Abrir `config.js` y pegar la `anon public key` en `SUPABASE_KEY`.
3. Subir los cambios. El catálogo queda compartido entre todos los dispositivos.

Si `SUPABASE_KEY` sigue con el texto de ejemplo, la página guarda solo en el
navegador (`localStorage`). **Exportar** / **Importar** genera y carga un `.json`.

Nunca poner la clave `service_role` en estos archivos.

## Shipping Instruction
Pestaña nueva: se sube el Packing List (.xlsx, .xls, .ods, .csv o PDF con texto) y se genera
el Shipping Instruction en **PDF** o **Excel**. Acepta también facturas comerciales (Excel, ODS o PDF con texto) (la plantilla de Excel va
incrustada en `si-assets.js`, por eso el archivo sale idéntico).
- Hay que elegir **LCL o FCL** antes de descargar.
- El CNEE se puede elegir de la lista de clientes (rellena nombre y RNC) o dejarlo personalizado.
- Notify party viene prellenado con los datos de DOWIE.
- Los clientes y el historial se guardan en Supabase: ejecutar `supabase-shipping.sql` una vez.
- Para agregar un cliente fijo: editar `SI_CLIENTS` en `si.js` o usar el botón «Guardar como cliente».

## Confirmación de zarpe
Pestaña nueva: se llenan referencia, cliente, lugar de zarpe, destino, fecha y hora de zarpe (y ETA opcional)
y se genera un aviso con el logo de DOWIE de fondo, para descargar como imagen o PDF, copiar el texto o compartir.

## House BL
Pestaña nueva: se sube el BL de la naviera (PDF con texto) y se genera el House BL de DOWIE, usando el
formato oficial incrustado en `bl-assets.js` (página 1 rellenada y página 2 con los términos y condiciones).
Notify party va con los datos de DOWIE. Muestra la condición del flete, sin monto (si es PREPAID cambia la banda
naranja). El historial se guarda en Supabase: ejecutar `supabase-bl.sql` una vez.

## Navegación
- **Crear documento**: elige el documento (Cotización, Shipping Instruction, Confirmación de zarpe o House BL) y abre su página.
- **Buscar documentos**: tabla tipo Excel de operaciones. Al hacer clic en el ID se abre la operación con todos sus documentos
  (se pueden subir varios archivos, buscar por nombre y filtrar por tipo). Desde la operación, «Crear documento para esta
  operación» hace que lo que se descargue se guarde también en ella.
- La tabla es un espejo del **Control Mensual** (hoja `Registro_principal`): las 41 operaciones vienen cargadas en `ops-seed.js`.
  Para volver a cargar un Excel actualizado: **Importar desde Excel** (reconoce las columnas por su título, muestra una vista previa y
  deja elegir si actualiza o no las que ya existen). Se puede ordenar por apertura, ETD, ETA, orden en que se agregaron, etc.
- **Cálculo automático:** el *Compromiso* son 6 jornadas laborables desde la apertura (lunes a viernes, 08:30 a 17:30, sin feriados
  dominicanos; los feriados están en `OP_HOL` de `ops.js` y hay que agregar los de cada año nuevo). La *Meta de coordinación* se calcula
  sola al escribir la *Confirmación Booking*: dentro del compromiso = Confirmada en meta; después = Confirmada fuera de meta; sin booking y
  con el plazo vencido = Vencida; sin booking y en plazo = En plazo; cancelada = Cancelado.
- La tabla muestra solo hasta *Próximo paso* y *Confirmación Booking*; el resto de los datos está dentro de cada operación.
- En cada operación se puede cambiar su **referencia interna (ID)**; los documentos pasan a la nueva referencia.
- Para activar la nube: ejecutar `supabase-operaciones.sql` una vez (tablas `operaciones` y `documentos` y el bucket `documentos`).
  Sin eso, todo se guarda solo en el navegador.

## Ajustar el precio
La función `ratioFor` en `app.js` define cuánto se reduce el monto original
(≈82 % menos en USD 500, ≈5.5 % menos en USD 20,000).

## Dependencias (CDN)
pdf.js 3.11.174 y jsPDF 2.5.1 desde cdnjs.
