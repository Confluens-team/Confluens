# Confluens

Sistema Integral de Gestión de Eventos para Los Abuelos Servicios Gastronómicos SRL (Hotel Dr. César Carman). Centraliza el ciclo completo del evento —consulta, presupuesto, prereserva, confirmación, comanda de cocina y cobro. Incluye landing pública con los salones y acceso directo a la reserva. Proyecto de tesis, Analista en Sistemas (UTN).

## Levantar el proyecto

Requisitos: Node 20.19 o superior (`nvm use` toma la versión de `.nvmrc`) y Docker.

```bash
git clone https://github.com/Confluens-team/Confluens.git && cd Confluens
cp .env.example .env
npm install
npm run db:up && npm run prisma:deploy -w @confluens/api
npm run prisma:seed -w @confluens/api
npm run dev
```

- Web: http://localhost:5173
- API: http://localhost:3000/api/salud
- Documentación de la API (Swagger): http://localhost:3000/api/docs

## Despliegue

Tres servicios, todos en capa gratuita: **Neon** (PostgreSQL), **Render** (API) y **Cloudflare
Workers** (web).
El `.env` de la raíz sigue apuntando a la base de Docker para desarrollar en local: las credenciales
de la nube **no** se escriben ahí, se cargan en los paneles de Render y Cloudflare.

### 1. Neon

Crear el proyecto (PostgreSQL 16, región `sa-east-1`) y copiar las dos connection strings que da el
panel. Son distintas y ambas hacen falta:

| Variable       | Cuál copiar                                   | Para qué                      |
| -------------- | --------------------------------------------- | ----------------------------- |
| `DATABASE_URL` | la **pooled** (el host incluye `-pooler`)     | la API en runtime             |
| `DIRECT_URL`   | la **directa** (el host no incluye `-pooler`) | migraciones del CLI de Prisma |

No hace falta habilitar `btree_gist` a mano: lo hace la migración
`20260913000000_habilitar_btree_gist`.

Para aplicar el esquema y los datos iniciales contra Neon desde la máquina local, sin tocar el
`.env` de Docker (una variable del shell tiene precedencia sobre el `.env`):

```bash
DIRECT_URL="<la-directa-de-neon>" npm run prisma:deploy -w @confluens/api
DATABASE_URL="<la-pooled-de-neon>" npm run prisma:seed -w @confluens/api
```

Las migraciones usan `DIRECT_URL` y el seed `DATABASE_URL`: es la que lee la API, y el seed escribe
con el mismo cliente.

Contra una base que no es local, el seed carga solo el catálogo (salones, servicios, medios de pago
y la configuración de precios). **No** carga los usuarios de prueba, que tienen la contraseña
escrita en el repo. Al personal se lo da de alta con el script interactivo, que pide la contraseña
por la terminal y guarda solo el hash:

```bash
DATABASE_URL="<la-pooled-de-neon>" npm run usuario:crear -w @confluens/api
```

### 2. Render (API)

`render.yaml` ya define el servicio: build del monorepo, `prisma migrate deploy`, health check en
`/api/salud` y `JWT_SECRET` generado por Render. En Render: **New → Blueprint** y elegir el repo.

Solo pide tres variables a mano: `DATABASE_URL`, `DIRECT_URL` y `FRONTEND_URL` (la URL pública
de la web, sin barra final).

> El plan free suspende el servicio tras 15 minutos de inactividad y el primer request después
> tarda cerca de un minuto. Conviene despertar la API antes de una demostración.

### 3. Cloudflare Workers (web)

`wrangler.jsonc` define qué se publica y el rewrite a `index.html` que necesita react-router
([ADR 0016](docs/tecnico/adr/0016-web-en-cloudflare-workers.md)). En Cloudflare: **Workers & Pages →
Create → importar el repo**, con el nombre `confluens-web`, y cargar en **Settings → Build**:

| Campo             | Valor                                                                   |
| ----------------- | ----------------------------------------------------------------------- |
| Production branch | `main`                                                                  |
| Root directory    | la raíz del repo                                                        |
| Build command     | `npm run build -w @confluens/shared && npm run build -w @confluens/web` |
| Deploy command    | `npx wrangler@4.177.0 deploy`                                           |
| Preview command   | `npx wrangler@4.177.0 preview`                                          |

Y estas variables de build (**Build variables and secrets**):

- `VITE_API_URL` = la URL pública de la API, **sin** `/api` al final.
- `NODE_VERSION` = `22`. Wrangler exige Node 22.19 o más y `.nvmrc` fija el 20: confirmar en el log
  del primer build que use la 22.

Vite incorpora las variables `VITE_*` en el bundle **durante el build**, así que hay que cargarlas
antes del primer deploy; si se cambian después, hay que volver a deployar.

En la URL `workers.dev` y en las previews la web carga, pero no se conecta con la API: CORS solo
admite el origen de `FRONTEND_URL`.

### 4. Dominio

El DNS de `losabuelos.com.ar` está en Cloudflare. Para que `www` apunte al Worker:

1. Anotar los registros actuales de `www` y del dominio sin `www`: son la vuelta atrás.
2. Borrar el registro de `www` (Cloudflare no conecta un dominio que ya tiene un CNAME) y agregar
   `www.losabuelos.com.ar` en el Worker: **Settings → Domains & Routes → Add → Custom Domain**. Entre
   los dos pasos el sitio no responde.
3. Dejar el registro del dominio sin `www` con el proxy activado y crear una **Redirect Rule** de
   `http*://losabuelos.com.ar/*` a `https://www.losabuelos.com.ar/${2}`, con código 301 y conservando
   la query string.
4. Activar **Always Use HTTPS** (**SSL/TLS → Edge Certificates**). Vercel redirigía solo de HTTP a
   HTTPS; sin esto, el login falla al entrar por `http://`.

No tocar los registros de `api` ni los de correo (MX, SPF y DKIM).

Los pasos 3 y 4 no cortan `www`: conviene hacerlos antes que el 2. En el 3, crear primero la regla y
después activar el proxy.

Para volver a Vercel: quitar el Custom Domain del Worker y volver a crear el CNAME de `www` anotado en
el paso 1, sin proxy. Sirve mientras exista el proyecto de Vercel.

### Variables cruzadas

`FRONTEND_URL` (Render) y `VITE_API_URL` (Cloudflare) apuntan una a la otra. Con dominios propios se
conocen de antemano: `https://www.losabuelos.com.ar` y `https://api.losabuelos.com.ar`.

## Documentación

- **[AGENTS.md](AGENTS.md)**: stack, ramas y commits, formato de la API, límites entre grupos y reglas para agentes de IA. Leer antes de contribuir.
- [docs/](docs/README.md): dominio, sprint en curso, modelo de datos, convenciones y tarifario. El README indica qué abrir según la tarea.
