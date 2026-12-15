# LEBENAR v24 — Portal privado (implementación inicial)
Código nuevo, no copia del Apps Script v23. El frontend publicado se encuentra en main: portal/index.html. Esta rama contiene el backend y el cotizador de prueba en transporte/cotizador-prueba.html.

## Alcance
- Inicio de sesión por usuario, contraseña y sesión de servidor con cookie HttpOnly.
- Roles ADMIN_TOTAL, OPERADOR_MESA, CLIENTE_CORP y PARTICULAR.
- Consulta de hasta 100 servicios; filtro por company_id del usuario en servidor. Administrador/operador pueden actualizar estados con auditoría. El operador no tiene gestión de usuarios.
- No se incluye todavía creación de viajes, liquidación, facturación, validación del cliente, recuperación de contraseña, MFA, paginación ni sincronización con Sheets. La edición de estado aún no dispara las automatizaciones originales.
- Ningún usuario, contraseña, dirección de cliente o clave API real debe quedar en GitHub.

## Configuración y migración
1. Crear Worker y D1 privados desde Cloudflare. Vincular DB y aplicar schema.sql (base de prueba primero). Configurar AUTH_PEPPER como secreto aleatorio de al menos 32 caracteres, conservarlo en un gestor de secretos. Nunca en git ni en el navegador.
2. Crear usuarios en entorno privado: hash = scrypt(HMAC-SHA256(pepper, contraseña), salt aleatorio de 16 bytes, N=32768,r=8,p=3, longitud 32, maxmem 64MiB), salt y hash en hexadecimal. Usar contraseñas nuevas fuertes y únicas; las antiguas aparecían en texto plano en la hoja exportada, por lo que no se deben reutilizar. No habilitar usuarios hasta confirmar identidad. Usar identificadores de empresa estables y asignación explícita por persona; PARTICULAR debe tener un identificador individual exclusivo, jamás compartido. ADMIN_TOTAL debe ser una cuenta separada del operador. Añadir MFA y flujo de recuperación antes de uso operativo.
3. Exportar desde la hoja privada v23 únicamente en entorno autorizado: Control de Accesos (identidad, nombre, rol, bonificación, sin contraseña), Registro de Traslados (fecha, empresa, proyecto, servicio, origen, paradas, destino, tarifa, factura, estado, conformidad, chofer, categoría). Resolver IDs, duplicados, estados históricos y validaciones; verificar correspondencia de empresas antes de importar. Mantener respaldo y no escribir en la hoja original.
4. Configurar ruta HTTPS lebenar.com.ar/api/portal/* en zona Cloudflare con DNS proxied, sin cambiar la web raíz todavía. Worker sin workers.dev. Usar entorno privado de pruebas y ajustar ORIGIN temporalmente para ese entorno.
5. Probar autenticación, rendimiento de scrypt en el plan contratado, aislamiento entre dos empresas ficticias, denegación de edición para clientes, expiración y logout, rate limiting y auditoría. Añadir limpieza periódica de sesiones e intentos, MFA, protección de login, revisión de seguridad y prueba de cargas. Solo entonces poner PORTAL_ENABLED=true y desplegar con un administrador activo. Si health no está listo, el frontend no solicita credenciales.
6. Para despliegue desde GitHub configurar Workers Builds con raíz backend/portal y rama logistica-v24; posteriormente consolidar ramas en main según revisión. Las escrituras al repo no despliegan por sí solas Cloudflare.

## Pendientes de v23
Recuperar fuente Apps Script para contrastar reglas exactas de permisos, tarifas, calendarios, facturas y liquidaciones. El documento v23 README describe motor tarifario: (nafta/rendimiento + seguro/kmMes + patente/kmMes + service/10000 + neumáticos/50000) × multiplicador; demoras en ambos servicios, parada solo logística. Integrar Google Maps con clave restringida, calcular ida y retorno y validar precios antes de cotizar. Nunca copiar las claves existentes a código público. 
