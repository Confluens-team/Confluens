import { hoyEnZonaEventos, proyectarPrecioPorMeses } from '@confluens/shared';
import { describe, expect, it, vi } from 'vitest';

import { Prisma } from '../../generated/prisma/client.js';
import type { PresupuestosRepositorio } from './presupuestos.repositorio.js';
import {
  cambioDeSalonRecalcula,
  cambioDeServicioRecalcula,
  decidirPrecios,
  firmaDeLineas,
  lineasQueCambiaron,
  marcarPreciosDesactualizados,
  recalcularLineas,
} from './presupuestos.servicio.js';

// HU-54 (dominio.md, «Recálculo»): las líneas con los precios de hoy. Desde el 10/12/2026 (Franco) un
// cambio del catálogo no las recalcula solo: marca el presupuesto y el Responsable de Eventos decide.

const D = (valor: string) => new Prisma.Decimal(valor);

// Un aumento por mes, con esos porcentajes.
const proyeccion = (porcentajes: string[]) => ({
  aumentos: porcentajes.map((porcentaje, i) => ({
    fecha: `2027-${String(i + 1).padStart(2, '0')}-01`,
    porcentaje,
    primeroDelMes: true,
  })),
});

const parana = {
  id: 5,
  nombre: 'Paraná',
  precioJornadaCompleta: D('100000'),
  precioMediaJornada: D('80000'),
};

const linea = (datos: Record<string, unknown>) => ({
  servicioId: null,
  salonId: null,
  cantidad: 1,
  modalidad: 'Normal' as const,
  precioBase: null,
  aCotizar: false,
  horaEstimada: null,
  servicio: null,
  salon: null,
  ...datos,
});

type LineaParaRecalcular = Parameters<typeof recalcularLineas>[0][number];

// Un presupuesto con una línea de cada clase, con precios viejos: el salón, un coffee continuo, un
// tercerizado con precio, uno a cotizar y un adicional escrito a mano.
const lineasGuardadas = [
  linea({
    salonId: 5,
    salon: parana,
    descripcion: 'Salón Paraná (jornada completa)',
    precioUnitario: D('90000'),
    subtotal: D('90000'),
  }),
  linea({
    servicioId: 1,
    servicio: { id: 1, nombre: 'Coffee break', precio: D('1000'), tercerizado: false },
    descripcion: 'Coffee break',
    cantidad: 10,
    modalidad: 'Continuo',
    precioBase: D('900'),
    precioUnitario: D('1080'),
    subtotal: D('10800'),
    horaEstimada: '10:30',
  }),
  linea({
    servicioId: 2,
    servicio: { id: 2, nombre: 'Audiovisual', precio: D('6000'), tercerizado: true },
    descripcion: 'Audiovisual',
    precioBase: D('5000'),
    precioUnitario: D('5000'),
    subtotal: D('5000'),
  }),
  linea({
    servicioId: 3,
    servicio: { id: 3, nombre: 'Pantallas LED', precio: null, tercerizado: true },
    descripcion: 'Pantallas LED',
    precioUnitario: D('0'),
    subtotal: D('0'),
    aCotizar: true,
  }),
  linea({
    descripcion: 'Arreglo floral',
    cantidad: 2,
    precioUnitario: D('300'),
    subtotal: D('600'),
    observacion: 'Para la mesa principal',
  }),
] as LineaParaRecalcular[];

describe('recalcularLineas (HU-54)', () => {
  const { lineas, total } = recalcularLineas(lineasGuardadas, proyeccion(['10']));

  it('el salón toma el precio de su jornada, proyectado con el porcentaje nuevo (RN-13)', () => {
    expect(lineas[0]).toMatchObject({
      salonId: 5,
      descripcion: 'Salón Paraná (jornada completa)',
      precioUnitario: '110000.00',
      subtotal: '110000.00',
    });
  });

  it('un servicio del catálogo toma su base proyectada y conserva modalidad, cantidad y hora (RN-11)', () => {
    expect(lineas[1]).toMatchObject({
      servicioId: 1,
      modalidad: 'Continuo',
      precioBase: '1100.00',
      precioUnitario: '1320.00',
      cantidad: 10,
      subtotal: '13200.00',
      horaEstimada: '10:30',
    });
  });

  it('no cambian los tercerizados, lo que está a cotizar ni los adicionales escritos a mano', () => {
    expect(lineas[2]).toMatchObject({ precioUnitario: '5000.00', subtotal: '5000.00' });
    expect(lineas[3]).toMatchObject({ aCotizar: true, subtotal: '0.00' });
    expect(lineas[4]).toMatchObject({
      servicioId: null,
      salonId: null,
      precioUnitario: '300.00',
      subtotal: '600.00',
      // HU-51: el servicio propio conserva su observación.
      observacion: 'Para la mesa principal',
    });
  });

  it('el total suma las líneas recalculadas', () => {
    expect(total.toFixed(2)).toBe('128800.00');
  });
});

// Un evento de este mismo mes: sin meses de proyección, los precios son los del catálogo.
const hoy = () => new Date(`${hoyEnZonaEventos()}T00:00:00.000Z`);
const TRAMOS = [{ desde: '2000-01-01', hasta: null, porcentaje: '10' }];

// Un Estimado de un evento EnConsulta con el salón a 90000 y el coffee a 900 de base: el catálogo
// ya los tiene a 100000 y 1000.
const presupuestoViejo = (cambios: Record<string, unknown> = {}) => ({
  id: 31,
  estado: 'Estimado',
  total: D('100800'),
  envioFormalEn: null as Date | null,
  preciosDesactualizadosEn: null as Date | null,
  recalculoDescartado: null as string | null,
  evento: { estado: 'EnConsulta', fecha: hoy(), fechaFin: hoy() },
  lineas: [lineasGuardadas[0], lineasGuardadas[1]],
  ...cambios,
});

describe('marcarPreciosDesactualizados (Franco, 10/12/2026)', () => {
  const tx = { soy: 'tx' } as unknown as Prisma.TransactionClient;
  const repoCon = (presupuestos: unknown[]) =>
    ({
      listarEstimadosParaRecalcular: vi.fn().mockResolvedValue(presupuestos),
      marcarPreciosDesactualizados: vi.fn(),
    }) as unknown as PresupuestosRepositorio;

  it('marca el que quedó con los precios anteriores, sin tocar sus líneas', async () => {
    const repo = repoCon([presupuestoViejo()]);

    expect(await marcarPreciosDesactualizados(TRAMOS, tx, {}, repo)).toBe(1);
    expect(repo.listarEstimadosParaRecalcular).toHaveBeenCalledWith(tx);
    expect(repo.marcarPreciosDesactualizados).toHaveBeenCalledWith(
      { marcar: [31], desmarcar: [] },
      tx,
    );
  });

  it('desmarca el que ya coincide con el catálogo', async () => {
    const alDia = recalcularLineas(presupuestoViejo().lineas as never, proyeccion([])).lineas;
    const repo = repoCon([
      presupuestoViejo({
        lineas: alDia.map((l, i) => ({ ...presupuestoViejo().lineas[i], ...l })),
        preciosDesactualizadosEn: new Date(),
      }),
    ]);

    expect(await marcarPreciosDesactualizados(TRAMOS, tx, {}, repo)).toBe(0);
    expect(repo.marcarPreciosDesactualizados).toHaveBeenCalledWith(
      { marcar: [], desmarcar: [31] },
      tx,
    );
  });

  it('no vuelve a marcar el recálculo que el Responsable de Eventos ya descartó', async () => {
    const descartado = firmaDeLineas(
      recalcularLineas(presupuestoViejo().lineas as never, proyeccion([])).lineas,
    );
    const repo = repoCon([presupuestoViejo({ recalculoDescartado: descartado })]);

    expect(await marcarPreciosDesactualizados(TRAMOS, tx, {}, repo)).toBe(0);
    expect(repo.marcarPreciosDesactualizados).toHaveBeenCalledWith(
      { marcar: [], desmarcar: [] },
      tx,
    );
  });

  it('con el servicio o el salón que cambió, solo mira los presupuestos que lo usan', async () => {
    const repo = repoCon([presupuestoViejo()]);

    await marcarPreciosDesactualizados(TRAMOS, tx, { servicioId: 99 }, repo);
    expect(repo.marcarPreciosDesactualizados).toHaveBeenCalledWith(
      { marcar: [], desmarcar: [] },
      tx,
    );

    await marcarPreciosDesactualizados(TRAMOS, tx, { salonId: 5 }, repo);
    expect(repo.marcarPreciosDesactualizados).toHaveBeenLastCalledWith(
      { marcar: [31], desmarcar: [] },
      tx,
    );
  });
});

describe('el aumento mensual no deja precios viejos (RN-10, RN-13)', () => {
  it('subir el precio de lista un mes y proyectar uno menos da lo mismo, al centavo', () => {
    const precio = '1234.57';
    const porcentajes = ['3.5', '2.25', '4'];
    const coffee = (precioDeLista: string) =>
      linea({
        servicioId: 1,
        servicio: { id: 1, nombre: 'Coffee', precio: D(precioDeLista), tercerizado: false },
        descripcion: 'Coffee',
        cantidad: 7,
        precioBase: D('0'),
        precioUnitario: D('0'),
        subtotal: D('0'),
      }) as LineaParaRecalcular;

    const antes = recalcularLineas([coffee(precio)], proyeccion(porcentajes));
    const despues = recalcularLineas(
      [coffee(proyectarPrecioPorMeses(precio, ['3.5']))],
      proyeccion(porcentajes.slice(1)),
    );
    expect(firmaDeLineas(despues.lineas)).toBe(firmaDeLineas(antes.lineas));
  });
});

describe('decidirPrecios (Franco, 10/12/2026)', () => {
  const consulta = { id: 31 };
  const repoCon = (presupuesto: unknown) =>
    ({
      buscarParaRecalcular: vi.fn().mockResolvedValue(presupuesto),
      obtenerTramosIncremento: vi.fn().mockResolvedValue(TRAMOS),
      crearEnTransaccion: vi.fn((fn: (tx: unknown) => unknown) => fn('tx')),
      bloquearEvento: vi.fn().mockResolvedValue({ estado: 'EnConsulta' }),
      reemplazarLineas: vi.fn(),
      actualizarPresupuesto: vi.fn(),
      // obtenerConsulta, al final: lo que devuelve no es lo que se prueba acá.
      buscarPresupuestoDetallado: vi.fn().mockRejectedValue(consulta),
    }) as unknown as PresupuestosRepositorio;

  it('recalcular toma los precios de hoy, reinicia la vigencia y saca la marca', async () => {
    const repo = repoCon(presupuestoViejo({ preciosDesactualizadosEn: new Date() }));

    await expect(decidirPrecios(31, { accion: 'recalcular' }, repo)).rejects.toBe(consulta);

    const [, lineas] = vi.mocked(repo.reemplazarLineas).mock.calls[0]!;
    expect(lineas.map((l) => l.subtotal)).toEqual(['100000.00', '12000.00']);
    const [, datos] = vi.mocked(repo.actualizarPresupuesto).mock.calls[0]!;
    expect(datos).toMatchObject({
      total: '112000.00',
      preciosDesactualizadosEn: null,
      recalculoDescartado: null,
    });
    expect(datos.fechaEmision).toBeInstanceOf(Date);
    expect(datos.venceEn).toBeInstanceOf(Date);
    // Sin PDF mandado no hay nada que reenviar.
    expect(datos).not.toHaveProperty('cambioTrasEnvioEn');
  });

  it('con el PDF ya mandado y otro total, pide reenviarlo', async () => {
    const repo = repoCon(presupuestoViejo({ envioFormalEn: new Date('2026-12-01') }));

    await expect(decidirPrecios(31, { accion: 'recalcular' }, repo)).rejects.toBe(consulta);

    const [, datos] = vi.mocked(repo.actualizarPresupuesto).mock.calls[0]!;
    expect(datos.cambioTrasEnvioEn).toBeInstanceOf(Date);
  });

  it('mantener no toca las líneas: saca la marca y recuerda el recálculo descartado', async () => {
    const repo = repoCon(presupuestoViejo({ preciosDesactualizadosEn: new Date() }));

    await expect(decidirPrecios(31, { accion: 'mantener' }, repo)).rejects.toBe(consulta);

    expect(repo.reemplazarLineas).not.toHaveBeenCalled();
    const [, datos] = vi.mocked(repo.actualizarPresupuesto).mock.calls[0]!;
    expect(datos).toEqual({
      preciosDesactualizadosEn: null,
      recalculoDescartado: firmaDeLineas(
        recalcularLineas(presupuestoViejo().lineas as never, proyeccion([])).lineas,
      ),
    });
  });

  it('con seña los precios no cambian: rechaza un presupuesto Confirmado', async () => {
    const repo = repoCon(presupuestoViejo({ estado: 'Confirmado' }));

    await expect(decidirPrecios(31, { accion: 'recalcular' }, repo)).rejects.toMatchObject({
      status: 422,
    });
    expect(repo.crearEnTransaccion).not.toHaveBeenCalled();
  });

  it('un presupuesto que no existe es 404', async () => {
    await expect(decidirPrecios(99, { accion: 'mantener' }, repoCon(null))).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('recalcularLineas con tramos y porcentaje propio (HU-34)', () => {
  const lunch = (porcentajeIncremento: Prisma.Decimal | null) =>
    linea({
      servicioId: 7,
      servicio: {
        id: 7,
        nombre: 'Lunch',
        precio: D('1000'),
        tercerizado: false,
        porcentajeIncremento,
      },
      descripcion: 'Lunch',
      cantidad: 2,
      precioBase: D('900'),
      precioUnitario: D('900'),
      subtotal: D('1800'),
    }) as LineaParaRecalcular;

  it('el salón y un servicio sin porcentaje propio usan el general de cada mes', () => {
    const { lineas } = recalcularLineas(
      [lineasGuardadas[0]!, lunch(null)],
      proyeccion(['10', '5']),
    );
    // 100000 × 1,10 × 1,05 y 1000 × 1,10 × 1,05.
    expect(lineas[0]).toMatchObject({ precioUnitario: '115500.00' });
    expect(lineas[1]).toMatchObject({ precioBase: '1155.00', subtotal: '2310.00' });
  });

  it('un servicio con porcentaje propio usa el suyo en cada mes, no el general', () => {
    const { lineas } = recalcularLineas([lunch(D('2'))], proyeccion(['10', '5']));
    // 1000 × 1,02 × 1,02.
    expect(lineas[0]).toMatchObject({ precioBase: '1040.40', subtotal: '2080.80' });
  });

  it('sin meses por delante no se proyecta, tenga o no porcentaje propio', () => {
    const { lineas } = recalcularLineas([lunch(D('2'))], proyeccion([]));
    expect(lineas[0]).toMatchObject({ precioBase: '1000.00' });
  });
});

describe('qué cambios del catálogo recalculan (Franco, 01/12/2026)', () => {
  const servicio = {
    precio: new Prisma.Decimal('1000'),
    porcentajeIncremento: null as Prisma.Decimal | null,
    tercerizado: false,
  };

  it('en un servicio: el precio, el porcentaje propio o si es tercerizado', () => {
    expect(
      cambioDeServicioRecalcula(servicio, { ...servicio, precio: new Prisma.Decimal('1100') }),
    ).toBe(true);
    expect(
      cambioDeServicioRecalcula(servicio, {
        ...servicio,
        porcentajeIncremento: new Prisma.Decimal('3'),
      }),
    ).toBe(true);
    expect(cambioDeServicioRecalcula(servicio, { ...servicio, tercerizado: true })).toBe(true);
    expect(cambioDeServicioRecalcula(servicio, { ...servicio, precio: null })).toBe(true);
  });

  it('el mismo precio escrito distinto no recalcula', () => {
    expect(
      cambioDeServicioRecalcula(servicio, { ...servicio, precio: new Prisma.Decimal('1000.00') }),
    ).toBe(false);
  });

  it('en un salón: el precio de cualquiera de sus jornadas', () => {
    const salon = {
      precioJornadaCompleta: new Prisma.Decimal('500000'),
      precioMediaJornada: new Prisma.Decimal('300000'),
    };
    expect(cambioDeSalonRecalcula(salon, { ...salon })).toBe(false);
    expect(
      cambioDeSalonRecalcula(salon, { ...salon, precioMediaJornada: new Prisma.Decimal('310000') }),
    ).toBe(true);
    expect(
      cambioDeSalonRecalcula(salon, { ...salon, precioJornadaCompleta: new Prisma.Decimal('1') }),
    ).toBe(true);
  });
});

describe('lineasQueCambiaron (aviso de reenvío, Franco 01/12/2026)', () => {
  const D = (valor: string) => new Prisma.Decimal(valor);

  it('trae todas las líneas que cambiaron desde el PDF, no solo la última', () => {
    const enviadas = [
      { descripcion: 'Salón Auditorio', subtotal: '1140026.72' },
      { descripcion: 'Almuerzo', subtotal: '681323.00' },
      { descripcion: 'Coffee Refresh', subtotal: '108144.60' },
    ];
    const actuales = [
      { descripcion: 'Salón Auditorio', subtotal: D('1140026.72') },
      { descripcion: 'Almuerzo', subtotal: D('700000') },
      { descripcion: 'Coffee Refresh', subtotal: D('129773.50') },
    ];

    expect(lineasQueCambiaron(enviadas, actuales)).toEqual([
      { descripcion: 'Almuerzo', antes: '681323.00', ahora: '700000.00' },
      { descripcion: 'Coffee Refresh', antes: '108144.60', ahora: '129773.50' },
    ]);
  });

  it('marca las líneas que se agregaron o se sacaron, y empareja las repetidas en orden', () => {
    const enviadas = [
      { descripcion: 'Salón Iguazú', subtotal: '100' },
      { descripcion: 'Salón Iguazú', subtotal: '100' },
      { descripcion: 'Pantalla', subtotal: '50' },
    ];
    const actuales = [
      { descripcion: 'Salón Iguazú', subtotal: D('100') },
      { descripcion: 'Salón Iguazú', subtotal: D('120') },
      { descripcion: 'Brindis', subtotal: D('30') },
    ];

    expect(lineasQueCambiaron(enviadas, actuales)).toEqual([
      { descripcion: 'Salón Iguazú', antes: '100.00', ahora: '120.00' },
      { descripcion: 'Brindis', antes: null, ahora: '30.00' },
      { descripcion: 'Pantalla', antes: '50.00', ahora: null },
    ]);
  });
});
