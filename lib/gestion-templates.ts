// Plantillas de contrato de inmoya Gestión: modelos de base (orientativos) y el reemplazo de {{variables}}.

export const VARS: { k: string; label: string }[] = [
  { k: 'fecha_hoy', label: 'Fecha de hoy' },
  { k: 'ciudad', label: 'Ciudad donde se firma' },
  { k: 'inmobiliaria', label: 'Tu inmobiliaria o administración' },
  { k: 'propietario', label: 'Propietario: nombre' },
  { k: 'propietario_dni', label: 'Propietario: DNI o CUIT' },
  { k: 'propietario_domicilio', label: 'Propietario: domicilio' },
  { k: 'inquilino', label: 'Inquilino: nombre' },
  { k: 'inquilino_dni', label: 'Inquilino: DNI o CUIT' },
  { k: 'inquilino_domicilio', label: 'Inquilino: domicilio' },
  { k: 'garantes', label: 'Garantes (nombre y DNI)' },
  { k: 'propiedad', label: 'Propiedad: nombre' },
  { k: 'direccion', label: 'Propiedad: dirección' },
  { k: 'tipo', label: 'Propiedad: tipo' },
  { k: 'inicio', label: 'Fecha de inicio' },
  { k: 'fin', label: 'Fecha de fin' },
  { k: 'plazo_meses', label: 'Plazo en meses' },
  { k: 'alquiler', label: 'Alquiler (número)' },
  { k: 'alquiler_letras', label: 'Alquiler (en letras)' },
  { k: 'moneda', label: 'Moneda (pesos o dólares)' },
  { k: 'dia_pago', label: 'Día de pago' },
  { k: 'deposito', label: 'Depósito (número)' },
  { k: 'deposito_letras', label: 'Depósito (en letras)' },
  { k: 'indice', label: 'Índice de ajuste' },
  { k: 'frecuencia', label: 'Cada cuánto se ajusta' },
  { k: 'porcentaje', label: 'Porcentaje fijo (si tiene)' },
];

export function render(body: string, vars: Record<string, string>) {
  return body.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, k: string) => (k in vars ? vars[k] || '________' : m));
}

// ——— Números en letras (para montos de contratos) ———
const U = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const D = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const C = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

function upTo999(n: number): string {
  if (n === 0) return '';
  if (n === 100) return 'cien';
  const c = Math.floor(n / 100), r = n % 100;
  const rest = r < 30 ? U[r] : D[Math.floor(r / 10)] + (r % 10 ? ' y ' + U[r % 10] : '');
  return [C[c], rest].filter(Boolean).join(' ');
}

/** 1520000 → "un millón quinientos veinte mil" */
export function enLetras(n: number): string {
  n = Math.round(Math.abs(n));
  if (n === 0) return 'cero';
  const mill = Math.floor(n / 1e6), miles = Math.floor((n % 1e6) / 1000), resto = n % 1000;
  const parts: string[] = [];
  if (mill) parts.push(mill === 1 ? 'un millón' : `${upTo999(mill).replace(/uno$/, 'un')} millones`);
  if (miles) parts.push(miles === 1 ? 'mil' : `${upTo999(miles).replace(/uno$/, 'un')} mil`);
  if (resto) parts.push(upTo999(resto));
  return parts.join(' ');
}

// ——— Modelos de base ———
const COMUN_FINAL = `
DÉCIMA. GASTOS E IMPUESTOS: Están a cargo de LA PARTE LOCATARIA los servicios de luz, gas, agua, internet y las expensas ordinarias. Las expensas extraordinarias y el impuesto inmobiliario son a cargo de LA PARTE LOCADORA, salvo pacto en contrario. LA PARTE LOCATARIA entregará los comprobantes de pago cuando se le pidan.

DÉCIMA PRIMERA. CONSERVACIÓN: LA PARTE LOCATARIA recibe el inmueble en buen estado, según el inventario que firman las partes, y se compromete a devolverlo en el mismo estado, salvo el desgaste por el uso normal. No podrá hacer mejoras ni cambios sin autorización escrita de LA PARTE LOCADORA.

DÉCIMA SEGUNDA. GARANTÍA: Se constituye(n) en fiador(es) solidario(s), liso(s), llano(s) y principal(es) pagador(es) de todas las obligaciones de este contrato: {{garantes}}.

DÉCIMA TERCERA. DOMICILIOS Y JURISDICCIÓN: Las partes constituyen domicilio en los indicados arriba, donde serán válidas todas las notificaciones, y se someten a los tribunales ordinarios de la ciudad de {{ciudad}}.

En prueba de conformidad se firman dos ejemplares de un mismo tenor, en {{ciudad}}, el {{fecha_hoy}}.



______________________________          ______________________________
LA PARTE LOCADORA                         LA PARTE LOCATARIA
{{propietario}}                              {{inquilino}}


______________________________
GARANTE/S
`;

const VIVIENDA = `CONTRATO DE LOCACIÓN DE INMUEBLE CON DESTINO VIVIENDA

Entre {{propietario}}, DNI/CUIT {{propietario_dni}}, con domicilio en {{propietario_domicilio}}, en adelante "LA PARTE LOCADORA", y {{inquilino}}, DNI/CUIT {{inquilino_dni}}, con domicilio en {{inquilino_domicilio}}, en adelante "LA PARTE LOCATARIA", se celebra el presente contrato de locación, sujeto a las siguientes cláusulas y a lo dispuesto por el Código Civil y Comercial de la Nación:

PRIMERA. OBJETO: LA PARTE LOCADORA da en locación a LA PARTE LOCATARIA el inmueble ubicado en {{direccion}} ({{tipo}}), que se destinará exclusivamente a vivienda familiar.

SEGUNDA. PLAZO: El plazo es de {{plazo_meses}} meses, desde el {{inicio}} hasta el {{fin}}, fecha en la que LA PARTE LOCATARIA deberá restituir el inmueble libre de ocupantes.

TERCERA. PRECIO: El alquiler mensual inicial es de {{moneda}} {{alquiler}} ({{moneda}} {{alquiler_letras}}), pagadero por mes adelantado del 1 al {{dia_pago}} de cada mes, por transferencia o en el domicilio que indique LA PARTE LOCADORA o su administradora {{inmobiliaria}}.

CUARTA. ACTUALIZACIÓN: El alquiler se actualizará {{frecuencia}} según {{indice}}{{porcentaje}}, tomando como base el último monto vigente.

QUINTA. DEPÓSITO: LA PARTE LOCATARIA entrega en este acto la suma de {{moneda}} {{deposito}} ({{moneda}} {{deposito_letras}}) en garantía, que será devuelta al finalizar la locación, una vez verificado el estado del inmueble y el pago de servicios e impuestos a su cargo.

SEXTA. MORA: La falta de pago en término produce la mora automática. Los atrasos devengarán un interés punitorio que las partes acuerdan.

SÉPTIMA. RESCISIÓN ANTICIPADA: LA PARTE LOCATARIA podrá rescindir el contrato en los términos del artículo 1221 del Código Civil y Comercial, notificando en forma fehaciente con la anticipación que las partes acuerden.

OCTAVA. PROHIBICIONES: LA PARTE LOCATARIA no podrá ceder el contrato, subalquilar total ni parcialmente, ni cambiar el destino del inmueble.

NOVENA. VISITAS: LA PARTE LOCADORA o su administradora podrán visitar el inmueble, con aviso previo, para verificar su estado.
${COMUN_FINAL}`;

const COMERCIAL = `CONTRATO DE LOCACIÓN DE INMUEBLE CON DESTINO COMERCIAL

Entre {{propietario}}, DNI/CUIT {{propietario_dni}}, con domicilio en {{propietario_domicilio}}, en adelante "LA PARTE LOCADORA", y {{inquilino}}, DNI/CUIT {{inquilino_dni}}, con domicilio en {{inquilino_domicilio}}, en adelante "LA PARTE LOCATARIA", se celebra el presente contrato de locación, sujeto a las siguientes cláusulas y a lo dispuesto por el Código Civil y Comercial de la Nación:

PRIMERA. OBJETO: LA PARTE LOCADORA da en locación a LA PARTE LOCATARIA el inmueble ubicado en {{direccion}} ({{tipo}}), que se destinará a la actividad comercial o profesional de LA PARTE LOCATARIA. Las habilitaciones necesarias corren por su cuenta.

SEGUNDA. PLAZO: El plazo es de {{plazo_meses}} meses, desde el {{inicio}} hasta el {{fin}}.

TERCERA. PRECIO: El alquiler mensual inicial es de {{moneda}} {{alquiler}} ({{moneda}} {{alquiler_letras}}) más IVA si correspondiera, pagadero por mes adelantado del 1 al {{dia_pago}} de cada mes.

CUARTA. ACTUALIZACIÓN: El alquiler se actualizará {{frecuencia}} según {{indice}}{{porcentaje}}, tomando como base el último monto vigente.

QUINTA. DEPÓSITO: LA PARTE LOCATARIA entrega en este acto {{moneda}} {{deposito}} ({{moneda}} {{deposito_letras}}) en garantía, que será devuelto al terminar la locación, una vez verificado el estado del inmueble y el pago de lo que esté a su cargo.

SEXTA. MORA: La falta de pago en término produce la mora automática y devengará los intereses que las partes acuerden.

SÉPTIMA. RESCISIÓN ANTICIPADA: Rige lo dispuesto por el artículo 1221 del Código Civil y Comercial, con el aviso fehaciente que las partes acuerden.

OCTAVA. PROHIBICIONES: No podrá cederse el contrato ni subalquilarse sin autorización escrita de LA PARTE LOCADORA.

NOVENA. SEGUROS: LA PARTE LOCATARIA contratará un seguro de responsabilidad civil e incendio sobre el inmueble durante toda la locación.
${COMUN_FINAL}`;

const TEMPORARIO = `CONTRATO DE LOCACIÓN TEMPORARIA

Entre {{propietario}}, DNI/CUIT {{propietario_dni}}, representado por {{inmobiliaria}}, en adelante "LA PARTE LOCADORA", y {{inquilino}}, DNI/CUIT {{inquilino_dni}}, con domicilio en {{inquilino_domicilio}}, en adelante "LA PARTE LOCATARIA", se celebra este contrato de locación temporaria (artículo 1199 del Código Civil y Comercial):

PRIMERA. OBJETO: Se alquila el inmueble ubicado en {{direccion}} ({{tipo}}) con fines de turismo, descanso o similares, amueblado y equipado según el inventario adjunto.

SEGUNDA. PLAZO: Desde el {{inicio}} hasta el {{fin}}. Al vencer, LA PARTE LOCATARIA dejará el inmueble libre en el horario acordado.

TERCERA. PRECIO: El precio total o mensual es de {{moneda}} {{alquiler}} ({{moneda}} {{alquiler_letras}}).

CUARTA. DEPÓSITO: Se entrega un depósito de {{moneda}} {{deposito}}, que se devolverá al finalizar, descontando roturas o faltantes del inventario.

QUINTA. USO: La cantidad de personas no podrá superar la acordada. No se permiten fiestas ni actividades que molesten a los vecinos. Se respetará el reglamento del edificio o complejo.

En {{ciudad}}, el {{fecha_hoy}}.



______________________________          ______________________________
LA PARTE LOCADORA                         LA PARTE LOCATARIA
`;

export const BUILTIN: { id: string; name: string; body: string }[] = [
  { id: 'vivienda', name: 'Locación de vivienda', body: VIVIENDA },
  { id: 'comercial', name: 'Locación comercial (oficina o local)', body: COMERCIAL },
  { id: 'temporario', name: 'Alquiler temporario', body: TEMPORARIO },
];
