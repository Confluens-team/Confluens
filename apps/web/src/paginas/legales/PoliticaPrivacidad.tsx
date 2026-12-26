import { enlaceWhatsApp } from '@/lib/whatsapp';
import { CONTACTO, EMPRESA } from '@/paginas/solicitudes/datos-institucionales';

import { SeccionLegal as Seccion } from './SeccionLegal';

// Política de privacidad del canal público (Ley 25.326 de Protección de Datos Personales). Cubre
// lo que pide el art. 6 al recolectar datos (quién es el responsable, para qué se usan, a quién se
// comunican y cómo ejercer los derechos), el consentimiento para la transferencia internacional a
// los proveedores (art. 12) y la leyenda de la AAIP como órgano de control. La acepta el cliente al
// crear su cuenta (AccesoCliente.tsx) y se lee en VentanaLegal. Es un texto para validar con un
// abogado antes del deploy.
//
// Si cambia algo de fondo (proveedores, finalidades, canal de contacto), actualizar la fecha de
// VentanaLegal.

// Dónde corre cada proveedor (render.yaml, ADR 0006, 0009, 0015 y 0016).
const PROVEEDORES = [
  { servicio: 'Servidor de la aplicación', proveedor: 'Render', pais: 'Estados Unidos' },
  { servicio: 'Base de datos', proveedor: 'Neon', pais: 'Brasil' },
  { servicio: 'Sitio web', proveedor: 'Cloudflare', pais: 'Estados Unidos' },
  { servicio: 'Envío de correos', proveedor: 'Resend', pais: 'Estados Unidos' },
  {
    servicio: 'Código de verificación del celular (WhatsApp o SMS)',
    proveedor: 'Bird',
    pais: 'Estados Unidos',
  },
  { servicio: 'Fotos del sitio', proveedor: 'Cloudinary', pais: 'Estados Unidos' },
  { servicio: 'Mapa de la ubicación', proveedor: 'Google Maps', pais: 'Estados Unidos' },
] as const;

// El canal para ejercer los derechos: WhatsApp con el responsable de eventos y, si hay, un email.
// Mientras el dato no esté confirmado (CONTACTO en null) se nombra el canal sin el número.
function CanalDeContacto() {
  const whatsapp = CONTACTO.whatsapp ? enlaceWhatsApp(CONTACTO.whatsapp) : null;
  return (
    <p>
      Escribile por WhatsApp al responsable de eventos
      {whatsapp && CONTACTO.whatsapp && (
        <>
          {' '}
          al{' '}
          <a href={whatsapp} target="_blank" rel="noreferrer" className="text-bordo underline">
            {CONTACTO.whatsapp}
          </a>
        </>
      )}
      {CONTACTO.email && (
        <>
          {' '}
          o mandá un correo a{' '}
          <a href={`mailto:${CONTACTO.email}`} className="text-bordo underline">
            {CONTACTO.email}
          </a>
        </>
      )}
      , desde el celular o el correo de tu cuenta, contando qué querés hacer con tus datos.
    </p>
  );
}

export function PoliticaPrivacidad() {
  return (
    <>
      <Seccion titulo="Quién es responsable de tus datos">
        <p>
          {EMPRESA.razonSocial} (CUIT {EMPRESA.cuit}), con domicilio en {EMPRESA.domicilio}, es la
          responsable de la base de datos donde se guarda la información que cargás en este sitio,
          en los términos de la Ley 25.326 de Protección de Datos Personales.
        </p>
      </Seccion>

      <Seccion titulo="Qué datos guardamos">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Tu cuenta:</strong> nombre, apellido, correo, celular y contraseña. La
            contraseña se guarda cifrada: nadie, ni siquiera nuestro equipo, puede verla.
          </li>
          <li>
            <strong>Tus consultas y eventos:</strong> fechas, horarios, cantidad de personas,
            salones, servicios elegidos y los comentarios que nos dejes.
          </li>
          <li>
            <strong>Tus pagos:</strong> el monto, la fecha y el medio de pago que registra nuestro
            equipo. No guardamos datos de tarjetas ni de cuentas bancarias.
          </li>
        </ul>
        <p>
          Darnos estos datos es voluntario, pero sin ellos no podemos armar tu presupuesto ni
          gestionar tu evento.
        </p>
      </Seccion>

      <Seccion titulo="Para qué los usamos">
        <ul className="list-disc space-y-1 pl-5">
          <li>Armar tus presupuestos y gestionar la reserva, los pagos y la organización.</li>
          <li>
            Contactarte por WhatsApp o por correo sobre tus consultas y eventos, y verificar tu
            celular.
          </li>
          <li>Mantener la seguridad de tu cuenta.</li>
        </ul>
        <p>
          No usamos tus datos para publicidad, no los vendemos ni los cedemos a terceros para otros
          fines.
        </p>
      </Seccion>

      <Seccion titulo="Quiénes más los procesan">
        <p>
          El sitio funciona sobre servicios de terceros que procesan tus datos solo para prestarnos
          ese servicio. Algunos tienen sus servidores fuera de Argentina:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          {PROVEEDORES.map(({ servicio, proveedor, pais }) => (
            <li key={proveedor}>
              {servicio}: {proveedor} ({pais}).
            </li>
          ))}
        </ul>
        <p>
          Al aceptar esta política prestás tu consentimiento expreso para que tus datos se
          transfieran a esos proveedores, incluso a países que no tienen una legislación de
          protección de datos equivalente a la argentina (art. 12 de la Ley 25.326).
        </p>
      </Seccion>

      <Seccion titulo="Cuánto tiempo los guardamos">
        <p>
          Conservamos tus datos mientras tengas tu cuenta, para que puedas consultar tus eventos y
          volver a contratar sin cargar todo de nuevo. Si nos pedís que los borremos, los
          eliminamos, salvo los que tengamos que conservar por obligaciones legales (por ejemplo,
          contables o impositivas).
        </p>
      </Seccion>

      <Seccion titulo="Tus derechos y cómo ejercerlos">
        <p>
          Podés pedirnos en cualquier momento acceder a tus datos, corregirlos, actualizarlos o
          borrarlos. Para hacerlo:
        </p>
        <CanalDeContacto />
        <p>
          Respondemos los pedidos de acceso dentro de los 10 días corridos y los de corrección o
          borrado dentro de los 5 días hábiles.
        </p>
        <p className="rounded-lg bg-muted px-4 py-3 text-xs">
          El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los
          mismos en forma gratuita a intervalos no inferiores a seis meses, salvo que se acredite un
          interés legítimo al efecto conforme lo establecido en el artículo 14, inciso 3 de la Ley
          N° 25.326. La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de
          Control de la Ley N° 25.326, tiene la atribución de atender las denuncias y reclamos que
          interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas
          vigentes en materia de protección de datos personales.
        </p>
      </Seccion>

      <Seccion titulo="Seguridad">
        <p>
          El sitio usa conexión cifrada, las contraseñas se guardan cifradas y solo el personal
          autorizado de {EMPRESA.razonSocial} accede a tus datos, cada uno según su función.
        </p>
      </Seccion>

      <Seccion titulo="Cookies">
        <p>
          Usamos una sola cookie, necesaria para mantener tu sesión iniciada. No usamos cookies de
          publicidad ni de medición de visitas. El mapa de la ubicación lo muestra Google Maps, que
          puede registrar la visita según su propia política.
        </p>
      </Seccion>

      <Seccion titulo="Mayoría de edad">
        <p>Para crear una cuenta y contratar tenés que ser mayor de 18 años.</p>
      </Seccion>

      <Seccion titulo="Cambios en esta política">
        <p>
          Si cambiamos esta política, publicamos la versión nueva con su fecha de actualización.
        </p>
      </Seccion>
    </>
  );
}
