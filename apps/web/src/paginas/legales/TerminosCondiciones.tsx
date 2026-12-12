import { DIAS_VIGENCIA_PRESUPUESTO, PORCENTAJE_SENA } from '@confluens/shared';

import { CONDICIONES_DE_CONTRATACION, EMPRESA } from '@/paginas/solicitudes/datos-institucionales';

import { SeccionLegal } from './SeccionLegal';

// Términos y condiciones de uso del sitio. Ordenan lo que no estaba escrito en ningún lado (la
// cuenta, qué vale un presupuesto online, qué ley se aplica) y reúnen las condiciones de
// contratación de la landing, que son las mismas del presupuesto formal. Se aceptan al crear la
// cuenta, junto con la política de privacidad (AccesoCliente.tsx). Es un texto para validar con un
// abogado antes del deploy.
//
// No hay cláusula de jurisdicción a propósito: fijar tribunales lejos del domicilio del cliente es
// una cláusula abusiva (art. 37 de la Ley 24.240) y se tiene por no escrita.
export function TerminosCondiciones({ onVerPrivacidad }: { onVerPrivacidad: () => void }) {
  return (
    <>
      <SeccionLegal titulo="Quiénes somos">
        <p>
          Este sitio es de {EMPRESA.razonSocial} (CUIT {EMPRESA.cuit}), con domicilio en{' '}
          {EMPRESA.domicilio}. Al crear una cuenta aceptás estos términos y la{' '}
          <button type="button" onClick={onVerPrivacidad} className="text-bordo underline">
            política de privacidad
          </button>
          .
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Tu cuenta">
        <ul className="list-disc space-y-1 pl-5">
          <li>Para crear una cuenta tenés que ser mayor de 18 años.</li>
          <li>
            Los datos que cargás tienen que ser verdaderos y estar al día: con ellos te contactamos
            y armamos tus presupuestos.
          </li>
          <li>
            La cuenta es personal. Cuidá tu contraseña: lo que se haga con tu cuenta se toma como
            hecho por vos. Si creés que alguien más la usa, cambiá la contraseña y avisanos.
          </li>
        </ul>
      </SeccionLegal>

      <SeccionLegal titulo="Los presupuestos del sitio">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            El presupuesto que generás en el cotizador es <strong>estimado</strong>: lo revisa y lo
            confirma un responsable de eventos. Vale por {DIAS_VIGENCIA_PRESUPUESTO} días desde que
            se emite.
          </li>
          <li>
            Generar un presupuesto no reserva el salón ni la fecha. La reserva queda firme cuando
            abonás la seña del {PORCENTAJE_SENA}% del total y nuestro equipo la registra.
          </li>
          <li>
            Los precios se muestran con IVA incluido, junto al precio sin impuestos nacionales.
          </li>
          <li>
            En los eventos sociales no hay presupuesto automático: nos dejás tu consulta y el
            presupuesto lo armamos con vos.
          </li>
        </ul>
      </SeccionLegal>

      <SeccionLegal titulo="Condiciones de contratación">
        <p>Al contratar se aplican estas condiciones, las mismas que figuran en tu presupuesto:</p>
        <ul className="list-disc space-y-1 pl-5">
          {CONDICIONES_DE_CONTRATACION.map(({ condicion, detalle }) => (
            <li key={condicion}>
              <strong>{condicion}:</strong> {detalle}
            </li>
          ))}
        </ul>
      </SeccionLegal>

      <SeccionLegal titulo="Fotos y contenido">
        <p>
          Las fotos de salones y servicios son ilustrativas. Los textos, las fotos y la marca del
          sitio son de {EMPRESA.razonSocial} y no se pueden usar sin autorización.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Funcionamiento del sitio">
        <p>
          Hacemos lo posible para que el sitio funcione siempre, pero puede tener interrupciones por
          mantenimiento o fallas técnicas. Si algo no anda, tu consulta la podés hacer igual con
          nuestro equipo.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Cambios en estos términos">
        <p>
          Si los cambiamos, publicamos la versión nueva con su fecha de actualización. Un cambio no
          afecta a un evento que ya reservaste: para ese evento siguen valiendo las condiciones de
          tu presupuesto.
        </p>
      </SeccionLegal>

      <SeccionLegal titulo="Ley aplicable">
        <p>
          Se aplican las leyes de la República Argentina, incluida la Ley 24.240 de Defensa del
          Consumidor. Si tenés un reclamo, escribinos primero; también podés acudir a la autoridad
          de defensa del consumidor de tu jurisdicción.
        </p>
      </SeccionLegal>
    </>
  );
}
