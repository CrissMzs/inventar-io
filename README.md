# Inventar-IO

Sistema de gestión de inventarios local y multiusuario desarrollado con Angular 22 y Tauri v2. Permite administrar productos, existencias y movimientos desde una aplicación de escritorio o desde navegadores conectados a la misma red local, sin depender de servicios en la nube.

**Versión:** 0.1.0 · **Desarrollador:** [CrissMzs](https://github.com/CrissMzs)

# Contraseña primer uso: 3312 (Cambiar en ajustes)

[Descargas](https://github.com/CrissMzs/inventar-io/releases) · [Issues](https://github.com/CrissMzs/inventar-io/issues)

![Vista principal](docs/capturas/dashboard.png)

## Funcionalidades

| Módulo | Descripción |
| --- | --- |
| Dashboard | Indicadores, gráficas, alertas de stock bajo y movimientos recientes. |
| Productos | Catálogo, SKU, códigos de barras, búsqueda, filtros y edición. |
| Inventario | Existencias, valoración, ajustes, transferencias y conteos físicos. |
| Movimientos | Historial de entradas, salidas y ajustes por usuario. |
| Reportes | Movimientos, valorización, stock bajo, productos más movidos y exportación CSV. |
| Aprobaciones | Revisión administrativa de conteos físicos. |
| Configuración | Usuarios, roles, categorías, ubicaciones, personalización, respaldos y datos de demostración. |
| Red y conexiones | Servidor LAN, QR de acceso y administración de sesiones. |

La interfaz utiliza una estética minimalista en escala de grises, temas claro y oscuro, gráficas animadas, modales personalizados y spinners con mensajes dinámicos.

## Arquitectura y acceso por red local

```mermaid
flowchart TD
    A[Anfitrión: Inventar-IO / Tauri] --- B[Datos locales en AppData]
    A --- C[Servidor LAN]
    C --- D[PC: aplicación Angular completa]
    C --- E[Móvil: lector y operaciones de inventario]
```

El anfitrión conserva los datos y procesa las operaciones. Los clientes no necesitan instalar Inventar-IO ni mantener inventarios separados.

### Conectar un dispositivo

1. Abrir Inventar-IO e iniciar sesión como administrador.
2. Activar el servidor desde Configuración → Red.
3. Conectar el dispositivo a la misma red local.
4. Abrir el enlace proporcionado o escanear el QR.
5. Seleccionar un usuario e introducir su contraseña.

El enlace selecciona automáticamente la interfaz. Las rutas `/escritorio/` y `/movil` permiten elegirla manualmente, conservando los datos de acceso del enlace original.

### Cliente web de escritorio

Reutiliza la aplicación Angular completa, incluidos Dashboard, Productos, Inventario, Movimientos, Reportes, Aprobaciones y Configuración, según los permisos del usuario. Las exportaciones se descargan desde el navegador. El inicio y detención del servidor quedan reservados al anfitrión.

### Cliente móvil

Permite consultar productos por código de barras, registrar entradas y salidas, realizar transferencias, consultar movimientos y enviar conteos físicos. La captura mediante fotografía sirve como alternativa cuando el navegador restringe la cámara en vivo por utilizar HTTP.

### Sincronización y conexiones

- Sesiones independientes por navegador.
- Procesamiento centralizado y atribución de movimientos al usuario responsable.
- Actualización periódica cada tres segundos en clientes web con pestaña visible.
- Identificadores de solicitudes para prevenir duplicados al repetir operaciones pendientes.
- Centro de conexiones con usuario, rol, IP, dispositivo y desconexión administrativa.
- Iconos para Windows, macOS, Linux, ChromeOS, iPhone, iPad, Android, Samsung Galaxy, Z Flip y Z Fold, con alternativas genéricas cuando no se identifica el modelo.

## Usuarios y aprobaciones

Los roles Administrador, Almacén y Cajero determinan las acciones disponibles. Las solicitudes remotas se validan en el anfitrión y las contraseñas se almacenan mediante hashes.

### Conteo físico

1. Abrir Inventario → Conteo físico o utilizar el cliente móvil.
2. Seleccionar una ubicación e introducir las cantidades verificadas.
3. Enviar el conteo para aprobación.
4. El administrador revisa las diferencias desde Aprobaciones.
5. Aprobar y confirmar para aplicar los ajustes, o rechazar sin cambiar las existencias.

Enviar un conteo no modifica el stock. Si las existencias cambiaron después del conteo, se bloquea su aprobación para evitar inconsistencias.

## Almacenamiento y respaldos

Los registros se guardan en el directorio de datos de aplicación del anfitrión mediante Tauri. LocalStorage ya no es el almacenamiento principal del inventario; se utiliza para preferencias visuales y migración de datos anteriores.

Configuración permite gestionar y restaurar respaldos mediante confirmación. La restauración remota revoca otras sesiones. Se recomienda conservar copias fuera del anfitrión.

Desde Acerca de se pueden cargar y eliminar datos de demostración para explorar las funcionalidades.

## Capturas de pantalla

### Dashboard

![Dashboard](docs/capturas/dashboard.png)

### Productos

![Productos](docs/capturas/productos.png)

### Inventario y conteo físico

![Inventario y conteo físico](docs/capturas/inventario.png)

### Reportes

![Reportes](docs/capturas/reportes.png)

### Inicio de sesión

![Inicio de sesión](docs/capturas/login.png)

### Conexiones y dispositivos

![Conexiones y dispositivos](docs/capturas/conexiones.png)

### Cliente web de escritorio

![Cliente web de escritorio](docs/capturas/web-escritorio.png)

### Cliente móvil

![Cliente móvil](docs/capturas/movil.png)

### Tema oscuro

![Tema oscuro](docs/capturas/tema-oscuro.png)

## Instalación

Descargar el instalador correspondiente desde [Releases](https://github.com/CrissMzs/inventar-io/releases), cuando esté disponible.

- Windows: ejecutar el instalador `.exe` o `.msi`. Requiere WebView2.
- Linux: instalar el paquete Debian compatible mediante `sudo apt install ./nombre-del-paquete.deb`.
- Clientes web: únicamente requieren navegador y acceso al anfitrión.

## Desarrollo y compilación

Requisitos: Git, Node.js y npm compatibles con Angular 22, Rust, Cargo y las [dependencias nativas de Tauri v2](https://v2.tauri.app/start/prerequisites/).

```bash
git clone https://github.com/CrissMzs/inventar-io.git
cd inventar-io
npm ci
npm run tauri dev
```

Tauri compila Angular antes de iniciar el entorno de desarrollo para incorporar los recursos del cliente web. Puede ser necesario reiniciar Tauri después de modificar la interfaz web integrada.

### Windows

```powershell
npm run tauri build -- --bundles nsis,msi
```

### Linux

```bash
npm run tauri build -- --bundles deb
```

Los instaladores se generan normalmente en `src-tauri/target/release/bundle/`.

## Tecnologías

| Tecnología | Uso |
| --- | --- |
| Angular 22 y TypeScript | Interfaz y lógica de aplicación. |
| Tauri v2 y Rust | Integración nativa, persistencia y servidor LAN. |
| Lucide y SVG | Iconografía. |
| CSS | Temas y animaciones. |
| ZXing | Lectura de códigos de barras. |
| QRCode | Generación de códigos QR. |

## Estructura

```text
inventar-io/
├── src/app/
│   ├── components/       # Pantallas y modales
│   ├── models/           # Modelos de datos
│   └── services/         # Inventario, sesiones y red
├── src-tauri/
│   ├── src/              # Backend Rust y servidor LAN
│   ├── red/              # Cliente móvil
│   └── tauri.conf.json
├── tests/                # Pruebas aisladas
└── README.md
```

## Pruebas

Con las dependencias instaladas:

```bash
node tests/servicio-disco.cjs
node tests/confirmaciones.cjs
node tests/aprobaciones.cjs
node tests/red-escritorio.cjs
node tests/detectar-cliente.cjs
node tests/iconos-conexiones.cjs
```

Las pruebas aisladas no sustituyen la compilación integral ni las pruebas de integración entre dispositivos reales.

## Limitaciones actuales

- El anfitrión debe permanecer encendido con la aplicación y el servidor activos.
- La red utiliza HTTP sin cifrar: utilizar únicamente redes de confianza y no exponer el puerto directamente a Internet.
- La identificación exacta de dispositivos depende de la información disponible en el navegador.
- La sincronización web es periódica, no mediante WebSockets.
- La compilación integral y las pruebas entre equipos reales de la actualización web deben verificarse antes de publicar un instalador.

## Contribuciones

Reportar errores o sugerencias en [Issues](https://github.com/CrissMzs/inventar-io/issues), incluyendo sistema operativo, versión y pasos para reproducir el problema.

## Licencia

Consultar el archivo LICENSE del repositorio si está disponible.

---

Desarrollado por [CrissMzs](https://github.com/CrissMzs).
