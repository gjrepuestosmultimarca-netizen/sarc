<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>SARC - Diagnóstico de Conexión MySQL</title>
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family: 'Segoe UI', sans-serif; background: #f0f2f5; padding: 30px; }
  .container { max-width: 700px; margin: 0 auto; }
  h1 { color: #667eea; text-align:center; margin-bottom: 30px; font-size: 1.8em; }
  .card { background: white; border-radius: 12px; padding: 25px; margin-bottom: 20px;
          box-shadow: 0 4px 15px rgba(0,0,0,0.1); }
  .card h2 { font-size: 1.1em; margin-bottom: 15px; color: #333; border-bottom: 2px solid #667eea; padding-bottom: 8px; }
  .ok   { background:#d4edda; color:#155724; padding:12px 15px; border-radius:8px; margin:8px 0;
          border-left: 4px solid #28a745; }
  .err  { background:#f8d7da; color:#721c24; padding:12px 15px; border-radius:8px; margin:8px 0;
          border-left: 4px solid #dc3545; }
  .warn { background:#fff3cd; color:#856404; padding:12px 15px; border-radius:8px; margin:8px 0;
          border-left: 4px solid #ffc107; }
  .info { background:#d1ecf1; color:#0c5460; padding:12px 15px; border-radius:8px; margin:8px 0;
          border-left: 4px solid #17a2b8; }
  code { background:#eee; padding:2px 6px; border-radius:4px; font-family:monospace; font-size:0.95em; }
  .fix-box { background: #667eea; color:white; border-radius:10px; padding:20px; margin-top:15px; }
  .fix-box h3 { margin-bottom:10px; }
  .fix-box code { background:rgba(255,255,255,0.2); color:white; }
  pre { background:#1e1e1e; color:#d4d4d4; padding:15px; border-radius:8px; overflow-x:auto;
        font-size:0.9em; margin-top:10px; }
  .big-ok  { background: linear-gradient(135deg,#28a745,#20c997); color:white; text-align:center;
             padding:20px; border-radius:10px; font-size:1.2em; font-weight:bold; }
</style>
</head>
<body>
<div class="container">
  <h1>🔍 SARC — Diagnóstico MySQL</h1>

<?php
// ── Combinaciones a probar ────────────────────────────────────
$combos = [
    ['root', ''],
    ['root', 'root'],
    ['root', 'admin'],
    ['root', 'admin123'],
    ['root', '1234'],
    ['root', '123456'],
    ['root', 'password'],
    ['root', 'mysql'],
    ['root', 'toor'],
];
$DB_NAME = 'sarc_db';

// ── 1. Verificar extensión PDO MySQL ─────────────────────────
echo '<div class="card"><h2>1️⃣ Extensión PDO MySQL</h2>';
if (extension_loaded('pdo_mysql')) {
    echo '<div class="ok">✅ PDO MySQL está activado correctamente</div>';
} else {
    echo '<div class="err">❌ PDO MySQL NO está activado. En XAMPP: abre <code>php.ini</code> y descomenta <code>extension=pdo_mysql</code></div>';
}
echo '</div>';

// ── 2. Probar credenciales ────────────────────────────────────
echo '<div class="card"><h2>2️⃣ Probando credenciales MySQL</h2>';
$found_user = null; $found_pass = null; $conn_ok = false;

foreach ($combos as [$u, $p]) {
    $label = "usuario=<code>$u</code>  contraseña=<code>" . ($p==='' ? '(vacía)' : $p) . "</code>";
    try {
        $pdo = new PDO("mysql:host=localhost;charset=utf8mb4", $u, $p,
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 3]);
        echo "<div class='ok'>✅ CONECTADO con $label</div>";
        $found_user = $u; $found_pass = $p; $conn_ok = true;
        break;
    } catch (PDOException $e) {
        $short = strlen($e->getMessage()) > 80 ? substr($e->getMessage(),0,80).'...' : $e->getMessage();
        echo "<div class='err'>❌ Falló $label &nbsp;→ $short</div>";
    }
}
echo '</div>';

// ── 3. Verificar base de datos sarc_db ───────────────────────
$db_exists = false;
if ($conn_ok) {
    echo '<div class="card"><h2>3️⃣ Base de datos <code>sarc_db</code></h2>';
    try {
        $pdo2 = new PDO("mysql:host=localhost;dbname=$DB_NAME;charset=utf8mb4",
            $found_user, $found_pass, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        echo "<div class='ok'>✅ La base de datos <strong>sarc_db</strong> existe y es accesible</div>";
        $db_exists = true;

        // Verificar tablas
        $tablas = $pdo2->query("SHOW TABLES")->fetchAll(PDO::FETCH_COLUMN);
        $esperadas = ['usuarios','asesores','clientes','rutas','satisfacciones'];
        echo "<div class='info'>📋 Tablas encontradas: <strong>" . (count($tablas) ? implode(', ', $tablas) : 'ninguna') . "</strong></div>";
        foreach ($esperadas as $t) {
            if (in_array($t, $tablas)) {
                $cnt = $pdo2->query("SELECT COUNT(*) FROM $t")->fetchColumn();
                echo "<div class='ok'>✅ Tabla <code>$t</code> — $cnt registro(s)</div>";
            } else {
                echo "<div class='err'>❌ Tabla <code>$t</code> no existe — debes importar <code>sarc_database.sql</code></div>";
            }
        }
    } catch (PDOException $e) {
        echo "<div class='err'>❌ La base de datos <strong>sarc_db</strong> no existe.<br>
              Debes importarla: abre phpMyAdmin → pestaña <strong>Importar</strong> → selecciona <code>sarc_database.sql</code></div>";
    }
    echo '</div>';
}

// ── 4. Resultado y solución ───────────────────────────────────
echo '<div class="card"><h2>4️⃣ Solución para <code>api/index.php</code></h2>';
if ($conn_ok) {
    $pass_display = $found_pass === '' ? "''" : "'$found_pass'";
    echo "<div class='big-ok'>🎉 ¡Credenciales encontradas!<br>Usuario: <strong>$found_user</strong> | Contraseña: <strong>" . ($found_pass==='' ? '(vacía)' : $found_pass) . "</strong></div>";
    echo "<div class='fix-box'><h3>📋 Copia estas líneas en <code>sarc/api/index.php</code> (líneas 7-8):</h3><pre>";
    echo htmlspecialchars("define('DB_HOST', 'localhost');\ndefine('DB_NAME', 'sarc_db');\ndefine('DB_USER', '$found_user');\ndefine('DB_PASS', $pass_display);");
    echo "</pre></div>";

    if (!$db_exists) {
        echo "<div class='warn'>⚠️ <strong>Falta importar la base de datos.</strong><br>
              Pasos: <ol style='margin-left:20px;margin-top:8px'>
              <li>Abre <a href='http://localhost/phpmyadmin' target='_blank'>phpMyAdmin</a></li>
              <li>Clic en <strong>Nueva</strong> o en <strong>Importar</strong></li>
              <li>Selecciona el archivo <code>sarc_database.sql</code> de tu proyecto</li>
              <li>Clic en <strong>Continuar</strong></li>
              <li>Recarga el sistema SARC</li>
              </ol></div>";
    }
} else {
    echo "<div class='err'>❌ No se pudo conectar con ninguna combinación automática.<br><br>
          <strong>Solución manual:</strong><br>
          1. Abre <a href='http://localhost/phpmyadmin'>phpMyAdmin</a><br>
          2. Mira con qué usuario/contraseña entras<br>
          3. Usa esas credenciales en <code>api/index.php</code></div>";

    echo "<div class='warn'>⚠️ <strong>Si no recuerdas la contraseña de MySQL en XAMPP:</strong><br><br>
          <ol style='margin-left:20px'>
          <li>Abre XAMPP Control Panel</li>
          <li>Clic en <strong>Shell</strong> (botón derecho)</li>
          <li>Escribe: <code>mysql -u root</code></li>
          <li>Si entra, la contraseña está vacía → deja <code>DB_PASS</code> como <code>''</code></li>
          <li>Si no entra, escribe: <code>mysql -u root -p</code> e ingresa tu contraseña</li>
          </ol></div>";
}
echo '</div>';

// ── 5. Info del sistema ───────────────────────────────────────
echo '<div class="card"><h2>5️⃣ Información del sistema</h2>';
echo "<div class='info'>PHP versión: <strong>" . PHP_VERSION . "</strong></div>";
echo "<div class='info'>Servidor: <strong>" . ($_SERVER['SERVER_SOFTWARE'] ?? 'desconocido') . "</strong></div>";
echo "<div class='info'>Directorio: <strong>" . __DIR__ . "</strong></div>";

$exts = ['pdo','pdo_mysql','mysqli','json'];
foreach ($exts as $ext) {
    if (extension_loaded($ext))
        echo "<div class='ok'>✅ Extensión <code>$ext</code> activa</div>";
    else
        echo "<div class='err'>❌ Extensión <code>$ext</code> NO activa</div>";
}
echo '</div>';
?>

</div>
</body>
</html>
