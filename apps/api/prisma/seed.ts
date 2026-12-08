// Seed de salones, distribuciones, catálogo de servicios y usuarios de prueba.
// Fuente única: docs/negocio/tarifario-2026.md. Todos los precios en pesos, sin IVA (RN-05).
// Es idempotente: se puede correr varias veces (upsert por nombre/email).
// Uso: npm run prisma:seed -w @confluens/api
// Los usuarios de prueba solo se cargan en una base local (ver cargaUsuariosDePrueba más abajo).
import { hoyEnZonaEventos, MEDIOS_PAGO_INICIALES } from '@confluens/shared';

import { esBaseLocal } from '../src/lib/base-local.js';
import { hashearContrasena } from '../src/lib/contrasena.js';
import { prisma } from '../src/lib/prisma.js';

interface SeedSalon {
  nombre: string;
  superficie: number;
  precioJornadaCompleta: string;
  precioMediaJornada: string;
  distribuciones: { nombre: string; capacidad: number }[];
}

// Las tres columnas de capacidad del tarifario son las distribuciones de cada salón.
const SALONES: SeedSalon[] = [
  {
    nombre: 'Auditorio',
    superficie: 289,
    precioJornadaCompleta: '920290',
    precioMediaJornada: '830136',
    distribuciones: [
      { nombre: 'Conferencia', capacidad: 280 },
      { nombre: 'Mesas de trabajo', capacidad: 200 },
      { nombre: 'Banquete', capacidad: 160 },
    ],
  },
  {
    nombre: 'Pucará',
    superficie: 121,
    precioJornadaCompleta: '508000',
    precioMediaJornada: '448000',
    distribuciones: [
      { nombre: 'Conferencia', capacidad: 90 },
      { nombre: 'Mesas de trabajo', capacidad: 60 },
      { nombre: 'Banquete', capacidad: 60 },
    ],
  },
  {
    nombre: 'Bariloche',
    superficie: 84,
    precioJornadaCompleta: '476436',
    precioMediaJornada: '402650',
    distribuciones: [
      { nombre: 'Conferencia', capacidad: 70 },
      { nombre: 'Mesas de trabajo', capacidad: 40 },
      { nombre: 'Banquete', capacidad: 50 },
    ],
  },
  {
    nombre: 'Iguazú',
    superficie: 49,
    precioJornadaCompleta: '379374',
    precioMediaJornada: '319219',
    distribuciones: [
      { nombre: 'Conferencia', capacidad: 40 },
      { nombre: 'Mesas de trabajo', capacidad: 30 },
      { nombre: 'Banquete', capacidad: 30 },
    ],
  },
  {
    nombre: 'Paraná',
    superficie: 24,
    precioJornadaCompleta: '142200',
    precioMediaJornada: '107900',
    distribuciones: [
      { nombre: 'Conferencia', capacidad: 10 },
      { nombre: 'Mesas de trabajo', capacidad: 10 },
      { nombre: 'Banquete', capacidad: 12 },
    ],
  },
];

interface SeedServicio {
  nombre: string;
  descripcion: string;
  precio: number;
  porPersona: boolean;
  admiteModalidad?: boolean;
}

const COFFEE_BREAKS: SeedServicio[] = [
  {
    nombre: 'Coffee Refresh',
    descripcion: 'Café, tés, leche, jugo, agua con y sin gas',
    precio: 8730,
    porPersona: true,
  },
  {
    nombre: 'Coffee Intermedio',
    descripcion: 'Café, tés, leche, jugo, agua con y sin gas y panificación base',
    precio: 10500,
    porPersona: true,
  },
  {
    nombre: 'Coffee Express',
    descripcion: 'Café, leche, jugo de naranja, aguas, criollos y medialunas',
    precio: 11860,
    porPersona: true,
  },
  {
    nombre: 'Coffee Especial',
    descripcion:
      'Café, tés, leche, jugo de naranja, aguas, criollos, medialunas y confitería artesanal',
    precio: 14700,
    porPersona: true,
  },
  {
    nombre: 'Coffee César Carman',
    descripcion:
      'Café, tés, leche, jugo de naranja, aguas, gaseosas, criollos, medialunas, confitería artesanal, chips en pan de la casa y ensalada de frutas',
    precio: 15750,
    porPersona: true,
  },
];

// Los recargos de los coffee breaks (continuo en salón +20%, en mesas con mozo +30%, RN-11) no son
// servicios aparte: son la modalidad que se elige en cada línea del presupuesto (ADR 0012). Las
// variantes con el recargo incluido del Sprint 1 las da de baja la migración
// modalidad_y_configuracion_precios.
const COFFEE_CON_MODALIDAD: SeedServicio[] = COFFEE_BREAKS.map((coffee) => ({
  ...coffee,
  admiteModalidad: true,
}));

const DISPENSER: SeedServicio = {
  nombre: 'Dispenser con vasos descartables',
  // "Precio fijo, no por persona" describía la forma de cobro, no el servicio: eso ya lo dice
  // `porPersona: false` y no tiene sentido en la landing, donde no se muestran precios (HU-07).
  descripcion: 'Dispenser de agua fría y caliente con vasos descartables',
  precio: 65250,
  porPersona: false,
};

const DESAYUNOS: SeedServicio[] = [
  {
    nombre: 'Desayuno César Carman',
    descripcion:
      'Infusiones, jugo, aguas, yogurts, criollos, medialunas, confitería, tostadas, panes, mermeladas, dulce de leche, manteca, cereales, ensalada de frutas, jamón y queso',
    precio: 14800,
    porPersona: true,
  },
  {
    nombre: 'Desayuno Especial',
    descripcion:
      'Café, leche, té, frutas, frutos secos, sándwich de jamón y queso, budín, jugos detox, agua',
    precio: 14000,
    porPersona: true,
  },
  {
    nombre: 'Desayuno Continental',
    descripcion: 'Infusiones, jugo, aguas, criollos, medialunas, mermeladas y manteca',
    precio: 12990,
    porPersona: true,
  },
];

const DEGUSTACION: SeedServicio[] = [
  {
    nombre: 'Break salado (tentempié) — Opción 1',
    descripcion:
      'Chips en pan de la casa, cuadraditos de pan inglés de jamón y queso, mafaldas, bebida',
    precio: 18000,
    porPersona: true,
  },
];

// "Opción N" se repite entre Lunch / Cocktail y Almuerzo / Cena: se prefija la categoría porque el
// nombre de servicio es único.
const BEBIDA_LUNCH = 'Bebida: gaseosas, saborizadas y agua';

const LUNCH_COCKTAIL: SeedServicio[] = [
  {
    nombre: 'Lunch / Cocktail — Opción 2',
    descripcion: `Petit empanadas, brouschettas, grignoter, cazuela de cacciatora (pollo), helado de la casa. ${BEBIDA_LUNCH}`,
    precio: 28000,
    porPersona: true,
  },
  {
    nombre: 'Lunch / Cocktail — Opción 3',
    descripcion: `Petit empanadas, sushi, grignoter, brouschettas, ceviche de mariscos, tabla de fiambres y quesos, cazuela de cerdo braseado, toc de crema helada. ${BEBIDA_LUNCH}`,
    precio: 32900,
    porPersona: true,
  },
  {
    nombre: 'Lunch / Cocktail — Opción 4',
    descripcion: `Petit empanadas, sushi, grignoter, ceviche de mariscos, tabla de fiambres y quesos, pinchos de cerdo, cazuela de lomo, toc de crema helada. ${BEBIDA_LUNCH}`,
    precio: 34500,
    porPersona: true,
  },
  {
    nombre: 'Lunch / Cocktail — Opción 5',
    descripcion: `Tartelets variados, sushi, grignoter, ceviche, tabla de fiambres ahumados, tabla de quesos especiales, pinchos de cerdo, carpaccio de salmón, brusquettas, cazuela de lomo, toc crema helada. ${BEBIDA_LUNCH}`,
    precio: 48200,
    porPersona: true,
  },
  {
    nombre: 'Lunch / Cocktail — Opción 6',
    descripcion: `Tartelets variados, sushi, grignoter, ceviche, tabla de fiambres ahumados, tabla de quesos especiales, pinchos de cerdo, carpaccio de salmón, brusquettas, cazuela de lomo, cazuela de mariscos, toc crema helada. ${BEBIDA_LUNCH}`,
    precio: 60700,
    porPersona: true,
  },
];

const BEBIDA_ALMUERZO = 'Bebida: gaseosas y aguas. Vinos, champagne y café se cotizan aparte';

const ALMUERZO_CENA: SeedServicio[] = [
  {
    nombre: 'Almuerzo / Cena — Opción 2',
    descripcion: `Torre de tomates confitados con muzzarella, roll de pollo con mozzarella y morrones, pavlova. ${BEBIDA_ALMUERZO}`,
    precio: 38900,
    porPersona: true,
  },
  {
    nombre: 'Almuerzo / Cena — Opción 3',
    descripcion: `Tabla de fiambres serranos y quesos, ojo de bife en crocante con mousse de espárragos, pavlova. ${BEBIDA_ALMUERZO}`,
    precio: 51900,
    porPersona: true,
  },
  {
    nombre: 'Almuerzo / Cena — Opción 4',
    descripcion: `Cuchara de mariscos, brusquetas de salmón ahumado, jabalí ahumado, sorrentinos de hongos y lomo César Carman, trifflé Martini helado. ${BEBIDA_ALMUERZO}`,
    precio: 59500,
    porPersona: true,
  },
];

// La categoría es cómo el tarifario del cliente presenta el catálogo, y es también cómo la landing
// lo agrupa (HU-07). Se deriva del grupo al que pertenece cada servicio en vez de repetirla en
// cada literal: los grupos ya existen arriba y son la misma división.
function conCategoria(servicios: SeedServicio[], categoria: string): SeedServicioCargable[] {
  return servicios.map((servicio) => ({ ...servicio, categoria }));
}

type SeedServicioCargable = SeedServicio & { categoria: string };

const SERVICIOS: SeedServicioCargable[] = [
  ...conCategoria([...COFFEE_CON_MODALIDAD, DISPENSER], 'Coffee breaks'),
  ...conCategoria(DESAYUNOS, 'Desayunos'),
  ...conCategoria(DEGUSTACION, 'Degustación'),
  ...conCategoria(LUNCH_COCKTAIL, 'Lunch y cocktail'),
  ...conCategoria(ALMUERZO_CENA, 'Almuerzo y cena'),
];

interface SeedUsuario {
  email: string;
  rol: 'RESPONSABLE_EVENTOS' | 'RESPONSABLE_FINANZAS' | 'GERENTE_GENERAL' | 'ADMINISTRADOR_SISTEMA';
}

// Un usuario de prueba por cada rol activo en Sprint 1 (CLIENTE se activa recién
// en Sprint 2, ver modelo-datos.md). Contraseña única y a propósito débil: es SOLO
// para desarrollo/QA local, nunca se usa en producción.
const CONTRASENA_DESARROLLO = 'confluens2026';

// Esa contraseña está escrita acá, en el repo: cuatro cuentas del personal con ella —una de
// Administrador del Sistema— en una base alcanzable desde internet son una puerta abierta. Antes lo
// único que lo evitaba era no correr el seed contra Neon, y el catálogo de Neon se carga con este
// mismo seed. Ahora los usuarios se cargan solo si la base es local (la de Docker). Contra cualquier
// otra, el seed carga el catálogo y nada más, y al personal lo da de alta `npm run usuario:crear`.
// SEED_USUARIOS_DE_PRUEBA=1 los fuerza a propósito, para una base de QA que no sea la de producción.
const cargaUsuariosDePrueba =
  esBaseLocal(process.env['DATABASE_URL']) || process.env['SEED_USUARIOS_DE_PRUEBA'] === '1';

const USUARIOS: SeedUsuario[] = [
  { email: 're@confluens.test', rol: 'RESPONSABLE_EVENTOS' },
  { email: 'rf@confluens.test', rol: 'RESPONSABLE_FINANZAS' },
  { email: 'gg@confluens.test', rol: 'GERENTE_GENERAL' },
  { email: 'admin@confluens.test', rol: 'ADMINISTRADOR_SISTEMA' },
];

async function cargarUsuarios(): Promise<void> {
  const hashContrasena = await hashearContrasena(CONTRASENA_DESARROLLO);
  for (const { email, rol } of USUARIOS) {
    await prisma.usuario.upsert({
      where: { email },
      create: { email, rol, hashContrasena },
      update: { rol, hashContrasena },
    });
  }
}

async function cargarSalones(): Promise<void> {
  for (const { distribuciones, ...datos } of SALONES) {
    // Capacidad máxima del salón = la mayor de sus distribuciones (decisión del Sprint 1).
    const capacidadMaxima = Math.max(...distribuciones.map((d) => d.capacidad));
    const salon = await prisma.salon.upsert({
      where: { nombre: datos.nombre },
      create: { ...datos, capacidadMaxima },
      update: { ...datos, capacidadMaxima },
    });

    for (const distribucion of distribuciones) {
      await prisma.distribucion.upsert({
        where: { salonId_nombre: { salonId: salon.id, nombre: distribucion.nombre } },
        create: { ...distribucion, salonId: salon.id },
        update: { capacidad: distribucion.capacidad },
      });
    }
  }
}

async function cargarServicios(): Promise<void> {
  for (const servicio of SERVICIOS) {
    const datos = {
      ...servicio,
      precio: String(servicio.precio),
      unidadMedida: servicio.porPersona ? 'persona' : 'unidad',
      tercerizado: false,
      admiteModalidad: servicio.admiteModalidad ?? false,
    };
    await prisma.servicio.upsert({
      where: { nombre: servicio.nombre },
      create: datos,
      update: datos,
    });
  }
}

// El catálogo inicial de medios de pago (RN-14), con su habilitación para cobros con factura, sin
// factura o los dos; vive en shared porque la regla la aplican la web y la API. Después el personal
// da de alta otros desde el panel (HU-19); acá solo la precarga, sin la que no se puede cobrar.
//
// La precarga que vale es la de las migraciones 20261013201842_medios_de_pago_rn_14 y
// 20261016211752_medios_de_pago_habilitacion_factura, porque el deploy corre `prisma migrate
// deploy` y nunca el seed. Esto queda para la base que se levanta a mano y para que el seed se
// describa solo; al ser idempotente, no choca con las migraciones. «Tarjeta», el medio de la
// versión anterior, queda dado de baja y sin habilitar: los pagos históricos que lo referencian
// quedan intactos y se siguen mostrando, pero ya no se ofrece ni se acepta.

async function cargarMediosPago(): Promise<void> {
  for (const { nombre, conFactura, sinFactura } of MEDIOS_PAGO_INICIALES) {
    // Solo `create`: si el medio ya existe no se toca, porque pudo haberse dado de baja a propósito
    // y el seed se corre varias veces sobre la misma base.
    await prisma.medioPago.upsert({
      where: { nombre },
      create: { nombre, conFactura, sinFactura },
      update: {},
    });
  }
}

// RN-13 con tramos (HU-34): el primer tramo del incremento general, en 0% y sin fin. Lo crea también
// la migración; acá solo si no hay ninguno, para no pisar los que haya cargado el personal.
async function cargarConfiguracionPrecios(): Promise<void> {
  if ((await prisma.tramoIncremento.count()) > 0) return;
  await prisma.tramoIncremento.create({
    data: { desde: new Date(`${hoyEnZonaEventos()}T00:00:00.000Z`), hasta: null, porcentaje: '0' },
  });
}

try {
  await cargarSalones();
  await cargarServicios();
  if (cargaUsuariosDePrueba) await cargarUsuarios();
  await cargarMediosPago();
  await cargarConfiguracionPrecios();
  const catalogo = `${SALONES.length} salones, ${SERVICIOS.length} servicios y ${MEDIOS_PAGO_INICIALES.length} medios de pago`;
  console.log(
    cargaUsuariosDePrueba
      ? `Seed completo: ${catalogo}, más ${USUARIOS.length} usuarios de prueba (contraseña: "${CONTRASENA_DESARROLLO}").`
      : `Seed completo: ${catalogo}. La base no es local: no se cargaron los usuarios de prueba. ` +
          'Para dar de alta al personal: npm run usuario:crear -w @confluens/api',
  );
} finally {
  await prisma.$disconnect();
}
