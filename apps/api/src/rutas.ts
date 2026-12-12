import { Router } from 'express';

import { rutasAuditoria } from './modulos/auditoria/auditoria.rutas.js';
import { rutasAuth } from './modulos/auth/auth.rutas.js';
import { rutasClientes } from './modulos/clientes/clientes.rutas.js';
import { rutasConfiguracionPrecios } from './modulos/configuracion-precios/configuracion-precios.rutas.js';
import { rutasEtiquetas } from './modulos/etiquetas/etiquetas.rutas.js';
import { rutasEventos } from './modulos/eventos/eventos.rutas.js';
import { rutasFeriados } from './modulos/feriados/feriados.rutas.js';
import { rutasFormatosArmado } from './modulos/formatos-armado/formatos-armado.rutas.js';
import { rutasFotos } from './modulos/fotos/fotos.rutas.js';
import { rutasMediosPago, rutasPagos } from './modulos/pagos/pagos.rutas.js';
import { rutasPresupuestos } from './modulos/presupuestos/presupuestos.rutas.js';
import { rutasReportes } from './modulos/reportes/reportes.rutas.js';
import { rutasSalones } from './modulos/salones/salones.rutas.js';
import { rutasSalud } from './modulos/salud/salud.rutas.js';
import { rutasServicios } from './modulos/servicios/servicios.rutas.js';
import { rutasSolicitudes } from './modulos/solicitudes/solicitudes.rutas.js';
import { rutasUsuarios } from './modulos/usuarios/usuarios.rutas.js';

// Router raíz de la API: cada módulo se monta acá bajo su prefijo.
export const rutasApi = Router();

rutasApi.use('/auditoria', rutasAuditoria);
rutasApi.use('/clientes', rutasClientes);
rutasApi.use('/configuracion-precios', rutasConfiguracionPrecios);
rutasApi.use('/etiquetas', rutasEtiquetas);
rutasApi.use('/eventos', rutasEventos);
// Los pagos son un recurso anidado del evento (/eventos/:id/pagos), pero son un módulo aparte: se
// monta un segundo router bajo el mismo prefijo y Express lo prueba cuando rutasEventos no matchea.
rutasApi.use('/eventos', rutasPagos);
rutasApi.use('/feriados', rutasFeriados);
rutasApi.use('/formatos-armado', rutasFormatosArmado);
rutasApi.use('/fotos', rutasFotos);
rutasApi.use('/medios-pago', rutasMediosPago);
rutasApi.use('/presupuestos', rutasPresupuestos);
rutasApi.use('/reportes', rutasReportes);
rutasApi.use('/salud', rutasSalud);
rutasApi.use('/servicios', rutasServicios);
rutasApi.use('/auth', rutasAuth);
rutasApi.use('/solicitudes', rutasSolicitudes);
rutasApi.use('/salones', rutasSalones);
rutasApi.use('/usuarios', rutasUsuarios);
