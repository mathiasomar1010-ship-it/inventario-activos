# Inventario de activos fijos

Aplicación web para registrar activos, generar una ficha pública por activo (con foto), un enlace permanente `/activos/AF-001` y un código QR descargable/imprimible.

- **Base de datos y fotos:** Supabase (PostgreSQL + Storage). Persistente.
- **Alojamiento:** Vercel (sitio estático, sin compilación).
- **Seguridad:** las fichas son públicas y de solo lectura; solo el administrador puede crear, editar o eliminar (políticas RLS en `supabase/schema.sql`).

## Estructura

```
index.html            Portada mínima
admin.html            Panel privado (ruta /admin)
ficha.html            Ficha pública (ruta /activos/CÓDIGO)
css/styles.css        Estilos
js/config.js          ← ÚNICO archivo a editar
js/common.js, admin.js, ficha.js
supabase/schema.sql   Tablas, seguridad y almacenamiento
vercel.json           Rutas /activos/:codigo y /admin
```

## Publicación paso a paso

### 1. Supabase (gratis)
1. Entra a https://supabase.com → **New project**. Guarda la contraseña de la base.
2. **SQL Editor → New query**: pega todo `supabase/schema.sql` y pulsa **Run**.
3. **Authentication → Users → Add user**: crea tu correo y contraseña (marca *Auto confirm*).
4. **Authentication → Sign In / Providers**: desactiva *Allow new users to sign up*.
5. En el SQL Editor ejecuta (con tu correo) para volverte administrador:
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'tu@correo.com';
   ```
6. **Project Settings → API**: copia **Project URL** y **anon public key**.

### 2. Configurar
Edita `js/config.js`: pega la URL y la anon key, el nombre de la institución y, cuando conozcas tu dominio, `SITE_URL` (p. ej. `https://activos.miinstitucion.com`). `SITE_URL` es el que se graba dentro de los QR.

### 3. Vercel (gratis)
1. Sube la carpeta a un repositorio de GitHub.
2. https://vercel.com → **Add New → Project** → importa el repositorio.
3. *Framework Preset:* **Other**. Deja vacíos Build Command y Output Directory. **Deploy**.
4. Tu enlace será `https://NOMBRE.vercel.app`. Pon esa URL (o tu dominio propio) en `SITE_URL`, vuelve a publicar y **regenera los QR** si ya los habías impreso.

> Importante: elige el dominio definitivo **antes** de imprimir los QR. Si luego cambias de dominio, los QR impresos dejarían de funcionar.

## Uso

Ingresa a `https://TU-DOMINIO/admin`.

- **Nuevo activo:** completa el formulario y sube la foto (se optimiza sola).
- **Inventario:** buscar por código o nombre; filtrar por categoría, ubicación y estado; editar, eliminar, ver ficha, exportar a Excel.
- **Importar Excel:** carga masiva. Encabezados reconocidos: Código, Nombre, Categoría, Marca, Modelo, Número de serie, Descripción, Ubicación, Responsable, Fecha de adquisición, Valor de adquisición, Estado. Un código existente se actualiza.
- **Fotos en lote:** selecciona varias imágenes cuyo nombre sea el código (`AF-001.jpg`, `AF-002.png`…); se asocian solas.
- **Códigos QR:** PNG individual, PNG con código y nombre, ZIP con todos, impresión individual o masiva (hoja de 3 columnas).

Las fichas se abren sin iniciar sesión y no se pueden editar. Registrar activos nuevos no requiere tocar el código.

## Respaldo
Usa **Exportar a Excel** periódicamente. Las fotos están en Supabase → Storage → bucket `fotos`.

## Notas
- El proyecto gratuito de Supabase se pausa tras 7 días sin actividad; las fichas dejan de cargar hasta reactivarlo. Considera el plan Pro para uso institucional.
- Las librerías (Supabase JS, qrcode, JSZip, SheetJS) se cargan desde jsDelivr.
