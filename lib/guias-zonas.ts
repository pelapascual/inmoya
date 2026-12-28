// Texto de fábrica de las guías de zona (/barrios/godoy-cruz): barrios, cómo moverse, para quién es y preguntas.
// Solo va lo que no cambia de un mes a otro. Los precios salen siempre de avisos reales (lib/mercado.ts).
import type { ZoneId } from './types';

export interface GuiaZona {
  paraQuien: string;
  moverse: string;
  barrios: { name: string; text: string }[];
  faq: { q: string; a: string }[];
}

export const GUIA_ZONA: Partial<Record<ZoneId, GuiaZona>> = {
  ciudad: {
    paraQuien: 'Para quien quiere resolver todo a pie: estudiantes, parejas y quienes trabajan en el centro. Hay más departamentos que casas, y las casas suelen estar en las secciones residenciales.',
    moverse: 'Es el punto donde se cruzan los colectivos del Gran Mendoza y también la recorre el Metrotranvía. Para el que va en auto, lo que más conviene mirar es la cochera: estacionar en la calle cuesta en las zonas con más comercio.',
    barrios: [
      { name: '3ª Sección', text: 'Residencial y cerca del centro, con casas antiguas y edificios bajos.' },
      { name: '4ª Sección', text: 'La parte más antigua de la ciudad, con el Área Fundacional y la plaza Pedro del Castillo.' },
      { name: '5ª Sección', text: 'Entre el centro y el Parque General San Martín, con la calle Arístides Villanueva y su movida de bares y restaurantes.' },
      { name: '6ª Sección', text: 'Residencial y tranquila, con buena llegada al parque.' },
      { name: 'Barrio Cívico', text: 'Alrededor de la Casa de Gobierno y los tribunales, con mucho movimiento de oficinas en la semana.' },
    ],
    faq: [
      { q: '¿Qué sección de la Ciudad de Mendoza conviene para vivir?', a: 'Si querés estar cerca del parque y de los bares, mirá la 5ª Sección. Si preferís más tranquilidad sin alejarte, la 6ª. La 3ª y la 4ª tienen casas más antiguas y quedan a mano del centro.' },
      { q: '¿Se puede vivir sin auto en la Ciudad de Mendoza?', a: 'Sí, es la zona del Gran Mendoza donde resulta más fácil: hay comercios a pie, colectivos a todos los departamentos y Metrotranvía.' },
    ],
  },
  gc: {
    paraQuien: 'Para familias y parejas que quieren casa o departamento cerca del centro sin vivir en el centro. Se consigue desde la casa de barrio con patio hasta el departamento a estrenar.',
    moverse: 'El Metrotranvía une Godoy Cruz con la Ciudad, Maipú y Las Heras. En auto, el Acceso Sur y la Panamericana (Corredor del Oeste) te dejan rápido en el centro o en Luján de Cuyo.',
    barrios: [
      { name: 'Bº Bombal', text: 'Pegado a la Ciudad, con calles arboladas y casas amplias. Es de los barrios más pedidos del departamento.' },
      { name: 'Centro de Godoy Cruz', text: 'La plaza departamental, el teatro, comercios y servicios, todo a pie.' },
      { name: 'Villa Hipódromo', text: 'Barrio de casas alrededor del hipódromo, con vida de barrio y salida hacia el oeste.' },
      { name: 'Palmares', text: 'La zona del centro comercial Palmares, con barrios cerrados y edificios nuevos sobre la Panamericana.' },
      { name: 'Trapiche', text: 'Barrio residencial de casas, tranquilo y con comercios de cercanía.' },
    ],
    faq: [
      { q: '¿Godoy Cruz queda lejos del centro de Mendoza?', a: 'No. Limita con la Ciudad de Mendoza hacia el sur, y barrios como Bombal están prácticamente pegados. Se llega en auto, en colectivo o en Metrotranvía.' },
      { q: '¿Qué barrios de Godoy Cruz mirar primero?', a: 'Bombal si querés estar cerca de la Ciudad, Villa Hipódromo o Trapiche si buscás casa en un barrio tranquilo, y Palmares si preferís construcciones nuevas o barrio cerrado.' },
    ],
  },
  guay: {
    paraQuien: 'Para quien busca más metros por la misma plata sin alejarse del centro. Hay casas con patio, departamentos chicos y también lotes hacia el este.',
    moverse: 'La zona oeste (San José y Dorrego) está al lado de la Ciudad y de la Terminal de Ómnibus. Hacia el este los tiempos crecen: conviene probar el viaje en el horario en que lo vas a hacer todos los días.',
    barrios: [
      { name: 'Dorrego', text: 'Cerca de la Ciudad y de Godoy Cruz, con casas, comercios y acceso rápido a las avenidas principales.' },
      { name: 'Villa Nueva', text: 'La cabecera del departamento: municipalidad, plaza, colegios y comercio.' },
      { name: 'San José', text: 'Junto a la Terminal de Ómnibus y al centro de Mendoza. Práctico para quien se mueve sin auto.' },
      { name: 'Bermejo', text: 'Hacia el noreste, más verde y tranquilo, con casas y terrenos grandes.' },
    ],
    faq: [
      { q: '¿Qué parte de Guaymallén está más cerca del centro?', a: 'San José y Dorrego: están del otro lado del canal Cacique Guaymallén, que marca el límite con la Ciudad.' },
      { q: '¿Dónde buscar terreno en Guaymallén?', a: 'Hacia el este y el noreste, por ejemplo en Bermejo, hay lotes más grandes. Antes de reservar, preguntá por los servicios, el turno de riego si tiene y qué permite construir el municipio.' },
    ],
  },
  lasheras: {
    paraQuien: 'Para quien quiere vista al cerro y aire de montaña, o necesita estar cerca del aeropuerto y de los accesos del norte.',
    moverse: 'El Metrotranvía llega a Las Heras desde la Ciudad. A El Challao y a la zona alta se va mejor en auto.',
    barrios: [
      { name: 'El Challao', text: 'Piedemonte puro: vistas, campings, casas con terreno y el santuario de la Virgen de Lourdes.' },
      { name: 'El Plumerillo', text: 'Cerca del aeropuerto y del Campo Histórico El Plumerillo, con barrios de casas.' },
      { name: 'Bº Dalvian', text: 'Barrio privado en el piedemonte, en el límite con la Ciudad, cerca de la Universidad Nacional de Cuyo.' },
      { name: 'Panquehua', text: 'Barrio de casas, conectado con el centro por el Metrotranvía.' },
    ],
    faq: [
      { q: '¿Qué tener en cuenta para comprar en el piedemonte de Las Heras?', a: 'Preguntá por la escritura, los servicios (agua, gas y cloacas no llegan a todos lados) y si el terreno está en una zona de escurrimiento de agua cuando hay tormentas fuertes.' },
      { q: '¿Las Heras tiene transporte directo al centro de Mendoza?', a: 'Sí. Hay colectivos y el Metrotranvía une el departamento con la Ciudad, Godoy Cruz y Maipú.' },
    ],
  },
  maipu: {
    paraQuien: 'Para quien busca terreno, tranquilidad y paisaje de viñedos, con un centro propio para no depender de la Ciudad para todo.',
    moverse: 'El Metrotranvía une Maipú con Godoy Cruz y la Ciudad. Para Russell, Coquimbito y las zonas de fincas conviene tener auto.',
    barrios: [
      { name: 'Russell', text: 'Casas con terreno y barrios nuevos entre viñedos y bodegas.' },
      { name: 'Ciudad de Maipú', text: 'El centro del departamento, con plaza, comercios, colegios y servicios.' },
      { name: 'Coquimbito', text: 'Viñedos, olivares y bodegas, con ritmo de pueblo.' },
      { name: 'Luzuriaga', text: 'Del lado de Godoy Cruz, con el Metrotranvía cerca para ir al centro.' },
    ],
    faq: [
      { q: '¿Conviene comprar un lote en Maipú?', a: 'Es de las zonas con lotes más grandes del Gran Mendoza. Mirá que tenga escritura, factibilidad de luz, gas y agua, y confirmá en la municipalidad qué se puede construir.' },
      { q: '¿Cómo se va de Maipú al centro de Mendoza?', a: 'En Metrotranvía o colectivo desde la ciudad de Maipú y Luzuriaga, y en auto por los accesos Sur y Este según dónde estés.' },
    ],
  },
  chacras: {
    paraQuien: 'Para quien prioriza verde, silencio y casa con jardín, y no tiene problema en usar el auto para casi todo. También es fuerte en alquiler temporario.',
    moverse: 'La Panamericana la conecta con Godoy Cruz y la Ciudad. Hay colectivos, aunque la mayoría de los vecinos se mueve en auto. En el pueblo se camina.',
    barrios: [
      { name: 'Centro de Chacras', text: 'La plaza, la feria, cafés y restaurantes, con casas antiguas y calles angostas arboladas.' },
      { name: 'Barrios privados', text: 'Alrededor del pueblo hay barrios cerrados con seguridad. Sumá las expensas al hacer la cuenta.' },
      { name: 'Casas quinta', text: 'Terrenos amplios con pileta y arboleda, algunos con derecho de riego por acequia.' },
    ],
    faq: [
      { q: '¿Chacras de Coria es parte de Luján de Cuyo?', a: 'Sí, es un distrito de Luján de Cuyo. La mostramos aparte porque mucha gente la busca por su nombre.' },
      { q: '¿Conviene Chacras de Coria para alquilar por temporada?', a: 'Es una de las zonas elegidas por quienes vienen a recorrer bodegas, por eso hay casas y cabañas de alquiler temporario. En vendimia y en vacaciones conviene reservar con tiempo.' },
    ],
  },
  lujan: {
    paraQuien: 'Para quien quiere casa amplia, barrio privado o terreno con la cordillera de frente, y acepta un viaje algo más largo al centro.',
    moverse: 'El Acceso Sur (Ruta 40) y la Panamericana son las salidas principales hacia Godoy Cruz y la Ciudad. Sin auto se puede desde Carrodilla y Mayor Drummond; más al sur se complica.',
    barrios: [
      { name: 'Vistalba', text: 'Viñedos, bodegas y barrios privados, con casas de terreno amplio.' },
      { name: 'Mayor Drummond', text: 'Zona residencial donde está el Museo Fader, con casas de barrio y barrios cerrados.' },
      { name: 'Carrodilla', text: 'La parte de Luján más cercana a Godoy Cruz, con comercios y buena conexión.' },
      { name: 'Perdriel', text: 'Al sur del río Mendoza, zona de bodegas y viñedos, con lotes y barrios nuevos.' },
    ],
    faq: [
      { q: '¿Qué zona de Luján de Cuyo queda más cerca del centro?', a: 'Carrodilla, que limita con Godoy Cruz. Después siguen Mayor Drummond, Chacras de Coria y Vistalba.' },
      { q: '¿Qué mirar antes de comprar en un barrio privado de Luján?', a: 'El valor de las expensas, el reglamento de construcción, si el lote ya tiene escritura y qué servicios están conectados de verdad.' },
    ],
  },
};
