# Inventar-IO

Inventar-IO es una aplicación de escritorio para la gestión de inventarios. Permite administrar productos, controlar existencias, registrar entradas y salidas de mercancía y consultar el historial de movimientos desde una misma interfaz.

El proyecto está desarrollado con Angular y Tauri v2. Su funcionamiento es local y no requiere un servidor externo ni una conexión permanente a Internet.

**Versión:** 0.1.0  
**Desarrollador:** [CrissMzs](https://github.com/CrissMzs)

## Contenido

- [Funcionalidades](#funcionalidades)
- [Instalación](#instalación)
- [Tecnologías](#tecnologías)
- [Entorno de desarrollo](#entorno-de-desarrollo)
- [Compilación](#compilación)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Almacenamiento de datos](#almacenamiento-de-datos)
- [Datos de demostración](#datos-de-demostración)
- [Limitaciones actuales](#limitaciones-actuales)
- [Contribuciones](#contribuciones)
- [Manual de usuario](#manual-de-usuario)
  - [Primer inicio](#primer-inicio)
  - [Administrar productos](#administrar-productos)
  - [Control de existencias](#control-de-existencias)
  - [Consultar movimientos](#consultar-movimientos)
  - [Consultar el Dashboard](#consultar-el-dashboard)
  - [Generar reportes](#generar-reportes)
  - [Administrar la configuración](#administrar-la-configuración)
  - [Ejemplo de operación](#ejemplo-de-operación)
  - [Problemas frecuentes](#problemas-frecuentes)

## Funcionalidades

### Dashboard

Vista general del estado del inventario. Presenta el número de productos registrados, las existencias totales, las alertas de stock bajo, los movimientos recientes y la distribución de productos por categoría.

### Productos

Administración del catálogo de productos mediante una vista de lista o cuadrícula. Cada producto contiene los siguientes campos:

| Campo | Descripción |
| --- | --- |
| Nombre | Nombre del producto. |
| SKU | Código único de identificación. |
| Categoría | Clasificación del producto. |
| Precio | Precio unitario. |
| Stock | Cantidad de unidades disponibles. |
| Stock mínimo | Umbral para las alertas de existencias. |
| Ubicación | Lugar de almacenamiento. |
| Estado | Indica si el producto está activo. |
| Descripción | Información adicional del producto. |

El catálogo permite buscar, filtrar, agregar, editar y eliminar productos, así como seleccionar varios registros para su eliminación.

### Inventario

Consulta de existencias y valoración del inventario. Permite identificar productos agotados o con stock bajo, consultar gráficas por categoría y realizar ajustes de existencias. Los ajustes generan registros en el historial de movimientos.

### Movimientos

Historial de las operaciones que modifican las existencias. Permite consultar entradas, salidas y ajustes, junto con su fecha, producto, cantidad y usuario asociado.

### Reportes

Consulta de indicadores y gráficas relacionados con los productos, las existencias y los movimientos registrados.

### Configuración

Administración de los catálogos de categorías y ubicaciones, así como de los perfiles locales de usuario. Los cambios en los catálogos se reflejan en los formularios de productos.

Los perfiles de usuario pueden cambiarse desde la barra lateral. En esta versión, los roles sirven para identificar usuarios y no constituyen un sistema de autenticación ni de control de acceso.

## Instalación

Los instaladores, cuando estén publicados, se encuentran en la sección [Releases](https://github.com/CrissMzs/inventar-io/releases).

### Windows

Descargar el instalador `.exe` (NSIS) o `.msi` correspondiente a la arquitectura del equipo y seguir las instrucciones de instalación.

La aplicación utiliza Microsoft Edge WebView2 como motor de renderizado.

### Linux

Para distribuciones compatibles con paquetes Debian, descargar el archivo `.deb` y ejecutar desde el directorio de descarga:

```bash
sudo apt install ./nombre-del-paquete.deb
```

Sustituir `nombre-del-paquete.deb` por el nombre del archivo descargado. La disponibilidad de las dependencias depende de la distribución y su versión.

## Tecnologías

| Tecnología | Uso |
| --- | --- |
| Angular | Interfaz y lógica de presentación. |
| TypeScript | Lógica de la aplicación. |
| Tauri v2 | Integración y empaquetado de escritorio. |
| Rust | Entorno nativo de Tauri. |
| Lucide | Iconografía. |
| CSS | Estilos, diseño adaptable y animaciones. |
| LocalStorage | Persistencia local de los registros. |

## Entorno de desarrollo

### Requisitos

- Git.
- Node.js y npm, en versiones compatibles con el Angular instalado en el proyecto.
- Rust y Cargo.
- Dependencias nativas de Tauri para el sistema operativo utilizado.

En Windows se requieren las herramientas de compilación de Microsoft C++ y WebView2. Consultar los [requisitos oficiales de Tauri](https://v2.tauri.app/start/prerequisites/) para preparar el entorno.

### Obtener el código fuente

```bash
git clone https://github.com/CrissMzs/inventar-io.git
cd inventar-io
npm ci
```

### Ejecutar en desarrollo

```bash
npm run tauri dev
```

Este comando inicia el entorno de desarrollo de Angular y abre la ventana de escritorio de Tauri.

Para compilar únicamente la interfaz:

```bash
npm run build
```

## Compilación

### Windows

Desde un entorno Windows con las dependencias instaladas:

```powershell
npm run tauri build -- --bundles nsis,msi
```

Los instaladores se generan normalmente en:

```text
src-tauri/target/release/bundle/nsis/
src-tauri/target/release/bundle/msi/
```

### Linux (Debian)

La compilación debe realizarse en un entorno Linux compatible. En Ubuntu o Debian, instalar las dependencias disponibles para la distribución:

```bash
sudo apt update
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

Con Node.js y Rust instalados, ejecutar:

```bash
npm ci
npm run tauri build -- --bundles deb
```

El paquete se genera normalmente en:

```text
src-tauri/target/release/bundle/deb/
```

Si se utiliza WSL, se recomienda trabajar con una copia del proyecto dentro del sistema de archivos de Linux y reinstalar las dependencias allí, sin reutilizar `node_modules` ni los binarios de Windows.

### Iconos

Para regenerar los recursos gráficos de la aplicación a partir de una imagen PNG:

```bash
npm run tauri icon -- ./icon.png --fit contain
```

### Problemas de compilación

Si Tauri informa de versiones incompatibles entre `tauri` y `@tauri-apps/api`, comprobar las dependencias de Rust y npm. Ambas deben coincidir en sus versiones mayor y menor según la comprobación de la CLI.

Si Angular detiene la compilación por el tamaño de los estilos, revisar los límites `budgets` de la configuración de producción en `angular.json`.

## Estructura del proyecto

Organización general de los módulos principales:

```text
inventar-io/
├── src/
│   └── app/
│       ├── components/
│       │   ├── dashboard/
│       │   ├── productos/
│       │   ├── inventario/
│       │   ├── movimientos/
│       │   ├── reportes/
│       │   ├── configuracion/
│       │   └── sidebar/
│       ├── models/
│       └── services/
├── src-tauri/
│   ├── icons/
│   ├── src/
│   ├── Cargo.toml
│   └── tauri.conf.json
├── angular.json
├── package.json
├── package-lock.json
└── README.md
```

Los componentes contienen la interfaz de cada módulo. Los modelos definen la estructura de los registros y `ProductosService` centraliza las operaciones de productos, movimientos y configuración.

## Almacenamiento de datos

Los registros se almacenan localmente mediante LocalStorage. No existe sincronización automática entre equipos ni una base de datos remota.

Los datos se conservan entre sesiones en el mismo entorno de almacenamiento. Eliminar los datos de la aplicación o cambiar de entorno puede impedir el acceso a los registros anteriores. Se recomienda conservar respaldos antes de realizar cambios en el almacenamiento.

## Datos de demostración

En **Configuración > Acerca de > Cargar demo** se pueden generar productos de cómputo y movimientos de ejemplo para probar la aplicación sin capturar manualmente cada registro.

La demostración incluye tarjetas gráficas, monitores, teclados, memorias RAM, procesadores y unidades SSD, con distintas cantidades y estados de existencias. Los movimientos simulados utilizan fechas a partir del 25 de noviembre de 2026 hasta la ejecución del generador.

La carga conserva los registros existentes y está diseñada para evitar duplicados al volver a ejecutarse. Los datos de demostración se incorporan al inventario local; no se recomienda utilizarlos en un inventario de producción.

## Limitaciones actuales

- El almacenamiento es local y no ofrece sincronización entre dispositivos.
- Los perfiles de usuario no incluyen autenticación ni permisos efectivos por rol.
- Algunas preferencias de la sección General son elementos de interfaz reservados para futuras versiones.
- La búsqueda automática de actualizaciones no está implementada.
- No se ha establecido una matriz de compatibilidad de distribuciones Linux.

## Contribuciones

Los errores y propuestas de mejora pueden registrarse en [Issues](https://github.com/CrissMzs/inventar-io/issues). Al reportar un problema, indicar el sistema operativo, la versión de la aplicación, los pasos para reproducirlo y el mensaje de error, si existe.

## Licencia

Consultar el archivo `LICENSE` del repositorio si se incorpora uno. Actualmente no se especifica una licencia de distribución.

## Referencias

- [Angular](https://angular.dev/)
- [Tauri v2](https://v2.tauri.app/)
- [Rust](https://www.rust-lang.org/)
- [Lucide](https://lucide.dev/)


---

## Manual de usuario

Esta sección describe el procedimiento de trabajo habitual dentro de Inventar-IO. Los módulos se encuentran en la barra lateral; no es necesario reiniciar la aplicación para consultar los cambios realizados en otros módulos.

### Primer inicio

1. Abrir Inventar-IO desde el menú de aplicaciones del sistema operativo.
2. Entrar en **Configuración > Categorías** y revisar las clasificaciones disponibles.
3. Entrar en **Ubicaciones** y registrar los almacenes o estantes que se utilizarán.
4. En **Usuarios y roles**, registrar los perfiles de las personas que operarán el inventario.
5. Seleccionar el usuario correspondiente desde la parte inferior de la barra lateral.
6. Abrir **Productos** y comenzar a registrar el catálogo.

Para explorar el sistema con información ficticia, entrar en **Configuración > Acerca de**, presionar **Cargar demo** y confirmar la operación. Los registros de prueba se incorporan al inventario existente y no se eliminan automáticamente. Utilizar esta opción únicamente en un entorno de pruebas.

### Administrar productos

#### Registrar un producto

1. Abrir **Productos** y presionar el botón para agregar un producto.
2. Introducir el nombre y un SKU que no esté asignado a otro registro.
3. Seleccionar una categoría y una ubicación del catálogo.
4. Introducir el precio unitario, las existencias iniciales y el stock mínimo.
5. Añadir una descripción si se requiere y comprobar que el producto esté activo.
6. Guardar el registro.

Ejemplo de captura:

| Campo | Valor de ejemplo |
| --- | --- |
| Nombre | Kingston Fury Beast DDR5 16 GB |
| SKU | RAM-KF-016 |
| Categoría | Memorias RAM |
| Precio | $950.00 MXN |
| Stock | 20 |
| Stock mínimo | 5 |
| Ubicación | Almacén principal |
| Estado | Activo |
| Descripción | Módulo DDR5 de 16 GB |

La categoría debe existir previamente en Configuración. El precio no puede ser negativo y las cantidades deben ser números enteros mayores o iguales a cero. El SKU identifica al producto y no debe repetirse.

#### Buscar y modificar registros

El buscador permite localizar productos por nombre, SKU o categoría. Los filtros de categoría y estado pueden combinarse con la búsqueda. Los botones de vista permiten alternar entre lista y cuadrícula.

Para editar un producto, localizarlo y utilizar el icono de lápiz. Modificar los campos necesarios y guardar. Para registrar operaciones de mercancía se recomienda utilizar Inventario, de modo que el tipo de movimiento quede identificado.

#### Eliminar o desactivar un producto

Utilizar el icono de papelera y confirmar la eliminación. En la vista de lista también es posible seleccionar varios registros para eliminarlos conjuntamente. Si el producto deja de comercializarse temporalmente, es preferible editarlo y desactivarlo en lugar de eliminarlo. Revisar siempre las existencias antes de borrar un registro.

### Control de existencias

El módulo **Inventario** muestra las cantidades disponibles y su valoración. Los filtros permiten consultar productos por categoría, ubicación y estado. La vista de gráficas muestra las unidades y el valor agrupados por categoría.

#### Registrar entradas, salidas y ajustes

1. Abrir **Inventario** y presionar **Ajustar inventario**.
2. Seleccionar un producto activo.
3. Elegir el tipo de ajuste.
4. Introducir la cantidad correspondiente.
5. Revisar el stock actual y el stock resultante que aparecen en el formulario.
6. Presionar **Guardar ajuste**.

| Operación | Cantidad introducida | Stock anterior | Stock resultante |
| --- | ---: | ---: | ---: |
| Entrada | 10 | 20 | 30 |
| Salida | 8 | 30 | 22 |
| Ajuste manual | 18 | 22 | 18 |

En una entrada o salida, la cantidad representa las unidades que se agregan o retiran. En un ajuste manual, representa la nueva existencia total, no la diferencia. El ajuste manual es útil cuando el conteo físico no coincide con el sistema.

No se permite una salida que produzca existencias negativas. Cada operación guardada genera un movimiento asociado al producto.

#### Interpretar las existencias

- **Disponible:** producto activo con existencias superiores al mínimo.
- **Stock bajo:** producto activo con existencias iguales o inferiores al mínimo.
- **Agotado:** producto sin unidades disponibles.
- **Inactivo:** producto desactivado; no está disponible para nuevos ajustes desde Inventario.

El valor de las existencias se calcula multiplicando el precio unitario registrado por el stock. Por ejemplo, 20 unidades de $950 representan $19,000 de inventario. Esta cifra no representa ganancias ni ingresos por ventas.

### Consultar movimientos

Abrir **Movimientos** para revisar el historial de entradas, salidas y ajustes. Cada registro permite identificar la operación, el producto, la fecha, la cantidad y el usuario asociado. Comparar el stock anterior y el resultante permite verificar el efecto de una operación.

Para investigar una diferencia de existencias, localizar el producto en el historial y revisar sus operaciones recientes. Si se detecta un error en el conteo, registrar un ajuste manual desde Inventario con la cantidad física correcta.

### Consultar el Dashboard

El Dashboard proporciona una vista general del inventario. Revisar los indicadores de productos y unidades, las alertas de stock bajo y los movimientos recientes al iniciar una jornada de trabajo. La distribución por categoría permite identificar cómo se compone el catálogo.

Cuando aparezca una alerta, localizar el producto en Inventario y comprobar su existencia antes de registrar una reposición. Una alerta no genera una compra ni modifica automáticamente el stock.

### Generar reportes

Abrir **Reportes** y seleccionar el informe que se desea consultar.

| Informe | Uso |
| --- | --- |
| Resumen del inventario | Consultar indicadores generales. |
| Movimientos | Revisar entradas, salidas y ajustes del periodo. |
| Valorización | Consultar el valor actual por producto y categoría. |
| Productos con bajo stock | Identificar productos activos que requieren revisión. |
| Productos más movidos | Identificar los productos con mayor actividad durante el periodo. |

Para analizar un intervalo, abrir el selector de fechas, elegir un periodo predefinido o introducir las fechas correspondientes y presionar **Aplicar periodo**. El periodo afecta los indicadores históricos; la valoración de existencias corresponde al inventario actual y no constituye una reconstrucción histórica.

Aplicar los filtros disponibles en cada informe. Para guardar los resultados, presionar **Generar reporte** o **Exportar**, según la vista, y elegir el destino del archivo CSV. En la tabla de valoración se pueden seleccionar productos específicos para exportarlos.

Los archivos CSV pueden abrirse con una hoja de cálculo. Una exportación de reporte no equivale a un respaldo completo de la aplicación.

### Administrar la configuración

#### Categorías y ubicaciones

Entrar en la pestaña correspondiente, utilizar el botón de nuevo registro, introducir el nombre y guardar. Las ubicaciones admiten información descriptiva y un estado activo. Para modificar un registro, utilizar el icono de edición.

Los cambios de nombre se reflejan en los productos asociados. No es posible eliminar categorías o ubicaciones que todavía estén asignadas a productos. Las ubicaciones inactivas dejan de ofrecerse para nuevos productos, aunque los registros existentes pueden conservarlas.

#### Usuarios y roles

En **Usuarios y roles**, crear un perfil indicando su nombre, rol y estado. Los roles disponibles son Administrador, Cajero y Almacén. Para cambiar de perfil, presionar el usuario de la barra lateral y seleccionar otro usuario activo.

El perfil seleccionado identifica las operaciones posteriores. Los roles no restringen el acceso a los módulos y no existe inicio de sesión con contraseña. No se puede eliminar ni desactivar el perfil que se está utilizando.

#### General y Acerca de

General contiene controles de ejemplo para preferencias y formatos de fecha y hora. En esta versión no aplican cambios efectivos. Acerca de muestra información de Inventar-IO, acceso a la documentación y la opción de cargar datos de demostración. La comprobación de actualizaciones permanece deshabilitada.

### Ejemplo de operación

El siguiente caso ilustra una jornada de trabajo con un producto registrado inicialmente con 20 unidades, precio de $950 y stock mínimo de 5.

1. Registrar una entrada de 10 unidades al recibir mercancía. El stock pasa a 30.
2. Registrar una salida de 8 unidades. El stock pasa a 22.
3. Realizar un conteo físico. Si se encuentran 18 unidades, registrar un ajuste manual a 18.
4. Consultar Movimientos para comprobar las tres operaciones.
5. Abrir Inventario y verificar que el valor del producto sea $17,100.
6. Generar el reporte de movimientos del periodo y guardar el CSV.

### Problemas frecuentes

| Problema | Qué revisar |
| --- | --- |
| No aparece una categoría | Comprobar que esté registrada en Configuración. |
| No aparece una ubicación | Comprobar que exista y esté activa. |
| No se puede guardar un producto | Revisar campos obligatorios, SKU duplicado, precio y cantidades. |
| No se puede registrar una salida | Comprobar que haya suficientes existencias y que el producto esté activo. |
| No aparecen movimientos en un reporte | Revisar el periodo y los filtros seleccionados. |
| No se puede eliminar una categoría o ubicación | Revisar si existen productos asociados. |
| Cargar demo está deshabilitado | Comprobar si los datos de demostración ya fueron cargados. |
| Las preferencias generales no se guardan | Son controles reservados para futuras versiones. |

Los datos se conservan en el almacenamiento local del entorno utilizado. Evitar borrar los datos de la aplicación y mantener respaldos antes de reinstalarla o modificar su almacenamiento. No se debe asumir que los registros de una ejecución de desarrollo estarán disponibles en una instalación de producción.
