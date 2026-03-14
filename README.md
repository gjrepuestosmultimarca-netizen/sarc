# 🗺️ SARC — Sistema Avanzado de Rutas Comerciales

![Version](https://img.shields.io/badge/versión-1.0.0-blue)
![PHP](https://img.shields.io/badge/PHP-7.4%2B-purple)
![MySQL](https://img.shields.io/badge/MySQL-5.7%2B-orange)
![Licencia](https://img.shields.io/badge/licencia-MIT-green)

Sistema web integral para la gestión de asesores comerciales, clientes, rutas de visita y medición de satisfacción del cliente.

---

## 📋 Características

- 🔐 **Autenticación** — Login con roles: `admin`, `supervisor`, `asesor`
- 🗺️ **Rutas** — Registro y seguimiento de rutas comerciales con km, vehículo y estado
- 👥 **Asesores** — CRUD de asesores por tipo y zona
- 🏢 **Clientes** — CRUD de clientes con NIT, tipo, ciudad y zona
- ⭐ **Satisfacción** — Encuestas de satisfacción (1–5 estrellas) por ruta y cliente
- 📊 **Dashboard** — KPIs, gráficas Chart.js y actividad reciente
- 📈 **Reportes** — Rendimiento por asesor y distribución por tipo de cliente
- 📥 **Exportar Excel** — Rutas, asesores, clientes y reportes exportables a `.xlsx`
- 📱 **Código QR** — Generación de QR por ruta
- 🔍 **Diagnóstico** — Página `diagnostico.php` para verificar la conexión MySQL

---

## 🛠️ Tecnologías

| Capa | Tecnología |
|------|-----------|
| Frontend | HTML5, CSS3, JavaScript (Vanilla) |
| Backend | PHP 7.4+ con PDO |
| Base de datos | MySQL 5.7+ |
| Gráficas | Chart.js 3.9 |
| Excel | SheetJS (xlsx) |
| QR | qrcodejs |
| Servidor local | XAMPP / Laragon / WAMP |

---

## 🚀 Instalación local (XAMPP)

### 1. Clonar el repositorio

```bash
git clone https://github.com/TU_USUARIO/sarc.git
```

### 2. Copiar a la carpeta del servidor

```bash
# Windows (XAMPP)
cp -r sarc/ C:/xampp/htdocs/sarc

# Linux / Mac
cp -r sarc/ /opt/lampp/htdocs/sarc
```

### 3. Importar la base de datos

1. Abre **phpMyAdmin** → `http://localhost/phpmyadmin`
2. Clic en **Nueva** base de datos (o selecciona una existente)
3. Ve a la pestaña **Importar**
4. Selecciona el archivo `sarc_database.sql`
5. Clic en **Continuar**

### 4. Configurar credenciales MySQL

Edita el archivo `api/index.php` (líneas 7–10):

```php
define('DB_HOST', 'localhost');
define('DB_NAME', 'sarc_db');
define('DB_USER', 'root');   // ← tu usuario MySQL
define('DB_PASS', '');        // ← tu contraseña MySQL
```

> 💡 ¿No sabes tus credenciales? Accede a `http://localhost/sarc/diagnostico.php` — detecta automáticamente las credenciales correctas.

### 5. Abrir el sistema

```
http://localhost/sarc/
```

---

## 👤 Usuarios de prueba

| Usuario | Contraseña | Rol |
|---------|-----------|-----|
| `admin` | `admin123` | Administrador |
| `supervisor` | `admin123` | Supervisor |
| `asesor1` | `admin123` | Asesor |

---

## 📁 Estructura del proyecto

```
sarc/
├── index.html            # Aplicación principal (SPA)
├── diagnostico.php       # Diagnóstico de conexión MySQL
├── sarc_database.sql     # Esquema y datos iniciales
├── package-lock.json
├── css/
│   └── styles.css        # Estilos globales
├── js/
│   └── script.js         # Lógica del frontend
└── api/
    ├── index.php          # API REST PHP (PDO + MySQL)
    └── .htaccess          # Reescritura de URLs para el router
```

---

## 🔌 API REST

Base URL: `http://localhost/sarc/api/`

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| `POST` | `/auth` | Login |
| `GET/POST/PUT/DELETE` | `/usuarios` | Gestión de usuarios |
| `GET/POST/PUT/DELETE` | `/asesores` | Gestión de asesores |
| `GET/POST/PUT/DELETE` | `/clientes` | Gestión de clientes |
| `GET/POST/PUT/DELETE` | `/rutas` | Gestión de rutas |
| `GET/POST` | `/satisfacciones` | Encuestas de satisfacción |
| `GET` | `/dashboard` | Estadísticas del dashboard |

---

## 📄 Licencia

Este proyecto está bajo la licencia [MIT](LICENSE).

---

> Desarrollado con ❤️ para equipos comerciales en Colombia 🇨🇴
