// Textos legales (BORRADOR, del doc "Legales de inmoya"). Falta revisión de abogado: lo que está entre corchetes se completa después.
// Formato: "## Título" = sección, "- " = viñeta, "**negrita**", "|a|b|c|" = fila de tabla (la primera es encabezado). El resto, párrafos.
export type LegalDoc = { slug: string; title: string; intro?: string; body: string };

const TERMINOS = `
**1. Quiénes somos.** inmoya (www.inmoya.com.ar) es un servicio de [RAZÓN SOCIAL], CUIT [NÚMERO], con domicilio en [DOMICILIO], Mendoza, Argentina (en adelante, "inmoya"). Contacto: hola@inmoya.com.ar.
**2. Aceptación.** Al usar el sitio, la app o el asistente Moya aceptás estos Términos, la Política de privacidad y la Política de cookies. Si no estás de acuerdo, no uses el servicio.
**3. Qué es inmoya y qué no es.** inmoya es únicamente un medio de publicidad y visualización. Muestra avisos de propiedades, comercios y servicios que publican y gestionan terceros (inmobiliarias, corredores, dueños, comercios y prestadores, en adelante "Anunciantes") y te permite contactarlos. Cada Anunciante gestiona por su cuenta sus avisos, sus propiedades, sus clientes y sus operaciones.
- inmoya **no es** propietaria, locadora, vendedora, administradora ni corredora de las propiedades publicadas.
- inmoya **no interviene** en la negociación, reserva, seña, firma, pago ni entrega. Cualquier acuerdo es exclusivamente entre vos y el Anunciante.
**4. Contenido de los avisos.** Precios, fotos, medidas, estado, disponibilidad, expensas, aptitud crediticia y demás datos son cargados y son responsabilidad exclusiva de cada Anunciante. inmoya no verifica ni garantiza que sean exactos, completos, actuales o legales. Antes de pagar o firmar, te recomendamos visitar la propiedad, pedir el título y los informes de dominio e inhibición, verificar la matrícula del corredor y consultar con un profesional.
**5. Ubicaciones, mapas y estimaciones.** Las ubicaciones en el mapa pueden ser aproximadas. Los tiempos de viaje, zonas sugeridas, precios de referencia, calculadoras, tasaciones online y cualquier resultado de "Buscá tu casa" son orientativos y no constituyen tasación profesional ni asesoramiento.
**6. Asistente automático.** El asistente Moya usa sistemas automatizados para sugerir propiedades y responder preguntas. Puede equivocarse. Sus respuestas no son asesoramiento legal, financiero ni inmobiliario y no reemplazan la información del Anunciante.
**7. Publicidad y destacados.** Algunos avisos aparecen como "Destacado" o "Publicidad" porque el Anunciante pagó por más visibilidad. Siempre están identificados como tales.
**8. Contenido externo.** Videos, recorridos 360°, publicaciones de Instagram y otros contenidos pueden mostrarse embebidos desde servicios de terceros (YouTube, Instagram, etc.). inmoya no los aloja ni controla; se rigen por los términos y políticas de esas plataformas.
**9. Cuenta.** Para guardar búsquedas, favoritos o alertas podés registrarte. Tenés que ser mayor de 18 años, dar datos verdaderos y cuidar el acceso a tu cuenta.
**10. Uso permitido.** No podés: (a) usar el servicio para fines ilícitos o engañosos; (b) copiar, extraer o recolectar avisos o datos de forma masiva o automatizada (scraping) sin autorización escrita; (c) enviar spam o contactar Anunciantes para fines ajenos a la consulta; (d) suplantar a otra persona; (e) interferir con el funcionamiento técnico del sitio.
**11. Denuncias.** Si ves un aviso falso, engañoso, discriminatorio o que infringe derechos, usá "Denunciar aviso" o escribí a hola@inmoya.com.ar. Podemos pausar o eliminar avisos y cuentas que incumplan estos Términos.
**12. Propiedad intelectual.** La marca inmoya, el diseño, las ilustraciones, el software y la organización de la información son de [RAZÓN SOCIAL]. Los contenidos de los avisos pertenecen a sus Anunciantes o a quienes les dieron licencia.
**13. Responsabilidad.** En la medida permitida por la ley, inmoya no responde por: el contenido de los avisos; el cumplimiento, calidad o legalidad de las operaciones entre usuarios y Anunciantes; ni por daños derivados de contenido de terceros. Nada en estos Términos limita los derechos que te reconoce la Ley 24.240 de Defensa del Consumidor ni excluye la responsabilidad de inmoya por dolo o culpa grave propia.
**14. Disponibilidad.** Hacemos lo posible para que el servicio funcione siempre, pero puede haber interrupciones por mantenimiento o fallas. Podemos modificar o discontinuar funciones.
**15. Cambios en los Términos.** Si cambiamos algo importante te avisaremos en el sitio o por email con al menos [10] días de anticipación. Si seguís usando el servicio después de esa fecha, se entiende que aceptás los cambios.
**16. Baja.** Podés eliminar tu cuenta en cualquier momento escribiendo a hola@inmoya.com.ar.
**17. Ley y jurisdicción.** Se aplica la ley argentina. Si sos consumidor, podés reclamar ante la autoridad de defensa del consumidor y los tribunales de tu domicilio (art. 36, Ley 24.240). En los demás casos, son competentes los tribunales ordinarios de la Ciudad de Mendoza.
**18. Defensa del consumidor.** Podés hacer reclamos ante la Dirección de Defensa del Consumidor de Mendoza o en www.argentina.gob.ar/produccion/defensadelconsumidor.
`;

const ANUNCIANTES = `
**1. Quién puede anunciar.** Inmobiliarias, corredores inmobiliarios, propietarios particulares, desarrolladoras, comercios y prestadores de servicios mayores de 18 años o personas jurídicas válidamente constituidas. Al registrarte declarás que los datos que cargás (nombre, CUIT, zona, matrícula) son verdaderos.
**2. Rol de inmoya.** inmoya es solo un medio de publicidad y visualización: presta un espacio para exhibir avisos y herramientas (panel, estadísticas, asistente). Todo lo publicado lo gestiona cada negocio: carga, precios, disponibilidad, atención de consultas, visitas, contratos, cobros y trato con sus clientes. inmoya no actúa como corredor, mandatario, agente, administrador ni garante de ninguna de las partes, no participa en la operación y no responde por ella.
**3. Matrícula de corredores.** Si ofrecés propiedades de terceros como intermediario, declarás estar matriculado como corredor público inmobiliario según la ley de la provincia donde está el inmueble (en Mendoza, ante el Colegio correspondiente; [VERIFICAR LEY Y COLEGIO]) y cumplir el régimen de corretaje del Código Civil y Comercial (arts. 1345 a 1355). Mostraremos tu número de matrícula en tus avisos. inmoya puede pedir constancia y pausar avisos si no la presentás. Las inmobiliarias responden por las publicaciones de sus agentes.
**4. Responsabilidad por el contenido.** Sos el único responsable de lo que publicás: precio, moneda, medidas, estado, disponibilidad, situación dominial, expensas, aptitud para crédito y cualquier otro dato. Te comprometés a que los avisos:
- correspondan a propiedades reales y disponibles, que tenés autorización para ofrecer;
- cumplan la Ley 24.240 (información veraz, clara y detallada; precio final) y la ley de lealtad comercial;
- no sean discriminatorios (Ley 23.592) ni engañosos;
- se actualicen o den de baja cuando la propiedad se vende o alquila.
Vas a mantener indemne a inmoya frente a reclamos de terceros causados por tus avisos, en la medida que lo permita la ley.
**5. Fotos, videos e importación.** Al subir, importar o vincular contenido declarás que sos el autor o tenés licencia suficiente (Ley 11.723), y que las personas que aparecen prestaron su consentimiento. Esto incluye:
- **Importación desde tu CRM o feed** (ej. Tokko, Xintel, XML): nos autorizás a leer y copiar esos datos para publicarlos en inmoya.
- **Link de tu aviso en otro portal:** solo podés importar avisos tuyos. Al pegar el link declarás que el contenido es tuyo y que no infringís los términos de ese portal. Vos revisás la ficha antes de publicarla.
- **Contenido embebido** (YouTube, Instagram, recorridos 360°): queda alojado en esas plataformas y sujeto a sus reglas.
Nos otorgás una licencia gratuita, no exclusiva y por el tiempo que el aviso esté publicado (más un plazo razonable de caché) para mostrar, adaptar el tamaño y difundir ese contenido dentro de inmoya y en sus redes o campañas. No vendemos tus fotos a terceros. Si alguien denuncia una infracción, podemos bajar el contenido mientras se aclara.
**6. Revisión de fichas automáticas.** Las fichas generadas o completadas automáticamente son borradores. Tenés que revisarlas antes de publicar; lo publicado se considera tuyo.
**7. Planes, destacados y pagos.** Los planes, precios y beneficios vigentes se publican en inmoya.com.ar/para-inmobiliarias, en pesos argentinos. Se cobran por adelantado mensualmente y se renuevan solos hasta que los des de baja. Podés cancelar cuando quieras desde el panel; el plan sigue hasta el fin del período pagado. Si sos consumidor, tenés derecho a arrepentirte dentro de los 10 días corridos de contratar (art. 34, Ley 24.240) y a dar de baja por el mismo medio por el que contrataste ("botón de baja"). Los destacados se muestran siempre identificados como publicidad y no garantizan contactos ni ventas. Podemos cambiar precios avisando con [30] días de anticipación.
**8. Estadísticas.** Te damos estadísticas de visitas, origen, tiempo y clics de tus avisos, siempre agregadas y sin identificar a personas. Los datos de contacto de quien te consulta los recibís solo cuando esa persona te escribe; tenés que usarlos únicamente para responder esa consulta y tratarlos según la Ley 25.326 (sos responsable de esa base de datos).
**9. Conducta prohibida.** No podés: publicar la misma propiedad varias veces para ganar visibilidad; poner precios falsos o "desde" engañosos; usar fotos de otra propiedad; publicar avisos de propiedades que no existen para captar clientes; enviar spam a usuarios.
**10. Suspensión.** Podemos pausar o eliminar avisos o cuentas que incumplan estos términos, avisándote el motivo, salvo que haya urgencia o lo impida la ley. Si la baja es por incumplimiento grave, no corresponde reintegro del período en curso.
**11. Limitación de responsabilidad.** La responsabilidad total de inmoya frente a un anunciante profesional se limita a lo que pagó en los últimos [3] meses, salvo dolo o culpa grave. Esta limitación no se aplica a quienes sean consumidores.
**12. Jurisdicción.** Ley argentina. Para anunciantes profesionales, tribunales ordinarios de la Ciudad de Mendoza.
`;

const PRIVACIDAD = `
**1. Responsable.** [RAZÓN SOCIAL], CUIT [NÚMERO], domicilio [DOMICILIO], Mendoza, es responsable de la base de datos de inmoya, inscripta en el Registro Nacional de Bases de Datos de la Agencia de Acceso a la Información Pública (AAIP) bajo el n.º [NÚMERO]. Contacto de privacidad: hola@inmoya.com.ar.
## 2. Qué datos tratamos y para qué
|Datos|De dónde salen|Para qué los usamos|Base|
|Nombre, email, teléfono|Registro|Crear y gestionar tu cuenta|Consentimiento / contrato|
|Búsquedas, favoritos, alertas y preferencias de "Buscá tu casa"|Lo que cargás o elegís|Mostrarte propiedades y avisos útiles|Contrato|
|Mensajes y consultas a anunciantes|Formularios, WhatsApp|Hacer llegar tu consulta al anunciante|Consentimiento|
|Conversaciones con el asistente Moya|Lo que escribís|Responder y mejorar el asistente|Consentimiento|
|Datos de negocio: razón social, CUIT, matrícula, zona, logo|Alta de negocios|Publicar avisos, facturar, verificar matrícula|Contrato / obligación legal|
|Datos de pago|Pasarela de pago externa|Cobrar planes (inmoya no guarda tarjetas)|Contrato|
|Uso del sitio: páginas, clics, tiempo, dispositivo, ciudad aproximada|Cookies y tecnologías similares|Estadísticas agregadas, seguridad, mejoras|Consentimiento (ver Cookies)|
No pedimos datos sensibles (salud, religión, origen étnico, etc.). No los cargues en mensajes ni avisos.
## 3. Con quién compartimos datos
- **Con el anunciante que contactás:** solo los datos que vos enviás en la consulta. A partir de ahí, el anunciante es responsable de cómo los usa.
- **Con proveedores que nos ayudan a operar:** hosting, envío de emails y WhatsApp, pasarela de pago, mapas [LISTAR PROVEEDORES]. Solo usan los datos para prestarnos el servicio.
- **Con autoridades:** cuando una ley u orden judicial lo exija.
No vendemos tus datos personales. A los anunciantes les damos estadísticas agregadas que no permiten identificarte.
**4. Transferencia internacional.** Si algún proveedor está fuera de Argentina, cuando el país no tiene un nivel de protección adecuado según la AAIP usamos las cláusulas contractuales modelo aprobadas por la AAIP u otras garantías previstas en la Ley 25.326 (art. 12).
**5. Cuánto tiempo los guardamos.** Mientras tengas la cuenta activa. Después de la baja, los borramos o anonimizamos dentro de [90] días, salvo lo que la ley obligue a conservar (por ejemplo, datos de facturación por 10 años). Las estadísticas se guardan anonimizadas.
**6. Tus derechos.** Podés pedir gratis acceso a tus datos (cada 6 meses, salvo interés legítimo), y su rectificación, actualización o supresión (arts. 14 a 16, Ley 25.326), y retirar tu consentimiento cuando quieras. Escribí a hola@inmoya.com.ar. Respondemos el acceso en 10 días corridos y la rectificación o supresión en 5 días hábiles.
*La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales.*
**7. Comunicaciones.** Te mandamos alertas y avisos que vos activaste. Para novedades o promociones pedimos tu permiso y podés darte de baja desde cada mensaje. Respetamos el Registro Nacional "No Llame" (Ley 26.951).
**8. Decisiones automatizadas.** El asistente y los resultados personalizados ordenan y sugieren propiedades de forma automatizada según lo que buscás. No tomamos decisiones con efectos legales sobre vos de forma automatizada. No uses el asistente para compartir datos personales de terceros.
**9. Seguridad.** Usamos cifrado en tránsito, control de accesos y copias de seguridad. Ningún sistema es 100% seguro; si ocurre un incidente que afecte tus datos, te avisaremos según la normativa vigente.
**10. Menores.** inmoya no está dirigido a menores de 18 años.
**11. Cambios.** Si cambiamos esta política de forma importante, te avisaremos antes de que entre en vigencia.
`;

const COOKIES = `
Usamos cookies y tecnologías parecidas (pequeños archivos o identificadores guardados en tu navegador). Solo las necesarias se activan solas; las demás, únicamente si las aceptás en el aviso de cookies.
|Tipo|Para qué|¿Se activa sin tu permiso?|
|Necesarias|Iniciar sesión, seguridad, recordar tu elección de cookies, idioma, tamaño de letra y moneda (pesos/dólares)|Sí|
|Estadísticas|Contar visitas, origen, tiempo y clics de forma agregada, para nosotros y para los anunciantes|No|
|Funcionales|Recordar zonas favoritas, búsquedas recientes, mapa|No|
|De terceros (contenido embebido)|Reproducir videos de YouTube, publicaciones de Instagram, recorridos 360°|No: mostramos una vista previa y se cargan al tocar|
|Publicidad|No usamos cookies de publicidad de terceros|—|
**Contenido de terceros.** Cuando reproducís un video o una publicación embebida, esa plataforma puede poner sus propias cookies según su política.
**Cómo desactivarlas.** Podés borrar o bloquear cookies desde la configuración de tu navegador. Si bloqueás las necesarias, algunas funciones pueden dejar de andar.
`;

export const LEGAL: Record<string, LegalDoc> = {
  terminos: { slug: 'terminos', title: 'Términos y condiciones de uso', body: TERMINOS },
  anunciantes: { slug: 'anunciantes', title: 'Términos para anunciantes y negocios', intro: 'Se suman a los Términos de uso.', body: ANUNCIANTES },
  privacidad: { slug: 'privacidad', title: 'Política de privacidad', body: PRIVACIDAD },
  cookies: { slug: 'cookies', title: 'Política de cookies', body: COOKIES },
};
