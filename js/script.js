// ================================================================
//  SARC — script.js
//  Conectado a MySQL mediante la API PHP en /api/
// ================================================================

// ── URL base relativa de la API ──────────────────────────────
const API_URL = 'api';

// ── Estado en memoria ────────────────────────────────────────
let asesores       = [];
let clientes       = [];
let rutas          = [];
let satisfacciones = [];
let usuarios       = [];
let currentUser    = JSON.parse(sessionStorage.getItem('sarc_user')) || null;
let editingId      = null;
let editingType    = null;
let charts         = {};

// ================================================================
//  HTTP HELPER — wrapper único para todas las llamadas API
// ================================================================
async function http(method, endpoint, body = null) {
    const opts = {
        method,
        headers: { 'Content-Type': 'application/json' }
    };
    if (body !== null) opts.body = JSON.stringify(body);

    const res  = await fetch(`${API_URL}/${endpoint}`, opts);
    const data = await res.json().catch(() => ({ ok: false, error: 'Respuesta inválida del servidor' }));

    if (!data.ok) {
        showNotification('error', '❌ Error', data.error || 'Error desconocido');
        throw new Error(data.error || 'Error API');
    }
    return data;
}

const apiGet    = (ep)       => http('GET',    ep);
const apiPost   = (ep, body) => http('POST',   ep, body);
const apiPut    = (ep, body) => http('PUT',    ep, body);
const apiDelete = (ep)       => http('DELETE', ep);

// ================================================================
//  AUTENTICACIÓN
// ================================================================
async function checkAuth() {
    if (currentUser) {
        showMainApp();
        await initializeApp();
    } else {
        showLoginScreen();
    }
}

function showLoginScreen() {
    document.getElementById('loginScreen').style.display = 'flex';
    document.getElementById('mainApp').style.display    = 'none';
}

function showMainApp() {
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('mainApp').style.display    = 'block';
    document.getElementById('userName').textContent = currentUser.nombre;
    document.getElementById('userRole').textContent = currentUser.rol.toUpperCase();
    document.querySelectorAll('.admin-only').forEach(el => {
        el.style.display = currentUser.rol === 'admin' ? 'block' : 'none';
    });
}

function showLoginMsg(type, msg) {
    const eDiv = document.getElementById('loginError');
    const sDiv = document.getElementById('loginSuccess');
    document.getElementById('loginErrorText').textContent   = msg;
    document.getElementById('loginSuccessText').textContent = msg;
    if (type === 'error') {
        eDiv.style.display = 'flex'; sDiv.style.display = 'none';
        setTimeout(() => eDiv.style.display = 'none', 3500);
    } else {
        sDiv.style.display = 'flex'; eDiv.style.display = 'none';
    }
}

async function doLogin(username, password) {
    try {
        const res = await apiPost('auth', { username, password });
        currentUser = res.data;
        sessionStorage.setItem('sarc_user', JSON.stringify(currentUser));
        showLoginMsg('success', '✅ Inicio de sesión exitoso');
        setTimeout(async () => {
            showMainApp();
            await initializeApp();
        }, 900);
    } catch (e) {
        showLoginMsg('error', e.message || 'Usuario o contraseña incorrectos');
    }
}

function logout() {
    if (!confirm('¿Está seguro de cerrar sesión?')) return;
    currentUser = null;
    sessionStorage.removeItem('sarc_user');
    // limpiar gráficos
    Object.values(charts).forEach(c => { try { c.destroy(); } catch(_){} });
    charts = {};
    showLoginScreen();
}

// Login form submit
document.getElementById('loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value;
    doLogin(username, password);
    this.reset();
});

// ================================================================
//  MODALES
// ================================================================
function showRegisterModal() { document.getElementById('registerModal').classList.add('active'); }
function showResetModal()    { document.getElementById('resetModal').classList.add('active'); }
function closeModal(id)      { document.getElementById(id).classList.remove('active'); }

document.getElementById('resetForm').addEventListener('submit', function (e) {
    e.preventDefault();
    const ok = document.getElementById('resetSuccess');
    ok.style.display = 'flex';
    setTimeout(() => { ok.style.display = 'none'; closeModal('resetModal'); }, 2000);
});

// ================================================================
//  NOTIFICACIONES
// ================================================================
function showNotification(type, title, message) {
    const cont = document.getElementById('notificationContainer');
    const el   = document.createElement('div');
    el.className = `notification ${type}`;
    const ico = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
    el.innerHTML = `
        <div class="notification-icon">${ico[type] || '🔔'}</div>
        <div class="notification-content">
            <div class="notification-title">${title}</div>
            <div class="notification-message">${message}</div>
        </div>`;
    cont.appendChild(el);
    setTimeout(() => {
        el.style.animation = 'slideIn 0.3s ease-out reverse';
        setTimeout(() => el.remove(), 300);
    }, 3500);
}

// ================================================================
//  UTILIDADES
// ================================================================
function formatDate(dateStr) {
    if (!dateStr) return 'N/A';
    const d = new Date(dateStr.includes('T') ? dateStr : dateStr + 'T00:00:00');
    return d.toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' });
}

function getAsesorId(r)   { return r.asesor_id   ?? r.asesorId   ?? 0; }
function getClienteIds(r) { return r.clientes_ids ?? r.clientesIds ?? []; }

// ================================================================
//  NAVEGACIÓN POR TABS
// ================================================================
async function switchTab(tabName) {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    event.target.classList.add('active');
    document.getElementById(tabName).classList.add('active');

    if (tabName === 'dashboard')    { await refreshDashboard(); updateCharts(); }
    if (tabName === 'rutas')        { updateSelectAsesores(); updateSelectClientes(); renderRutas(); }
    if (tabName === 'asesores')     { renderAsesores(); }
    if (tabName === 'clientes')     { renderClientes(); }
    if (tabName === 'satisfaccion') { updateSelectSatisfaccion(); renderSatisfacciones(); updateSatisfaccionChart(); }
    if (tabName === 'reportes')     { renderReportes(); updateReportCharts(); }
    if (tabName === 'usuarios')     { await loadUsuarios(); }
}

// ================================================================
//  INICIALIZACIÓN — carga todos los datos desde MySQL
// ================================================================
async function initializeApp() {
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('routeFecha').value        = today;
    document.getElementById('satisfaccionFecha').value = today;

    try {
        // Carga paralela de las 4 entidades principales
        const [rA, rC, rR, rS] = await Promise.all([
            apiGet('asesores'),
            apiGet('clientes'),
            apiGet('rutas'),
            apiGet('satisfacciones'),
        ]);
        asesores       = rA.data;
        clientes       = rC.data;
        rutas          = rR.data;
        satisfacciones = rS.data;

        renderAsesores();
        renderClientes();
        renderRutas();
        renderSatisfacciones();
        updateSelectAsesores();
        updateSelectClientes();
        updateSelectSatisfaccion();
        await refreshDashboard();
        updateCharts();
        updateReportCharts();
        updateSatisfaccionChart();

        setTimeout(() => showNotification('success', '✅ Sistema listo', `Bienvenido, ${currentUser.nombre}`), 400);
    } catch (e) {
        showNotification('error', '❌ Error de conexión', 'No se pudo conectar a la base de datos. Verifica que el servidor PHP está activo y la DB configurada.');
    }
}

document.addEventListener('DOMContentLoaded', () => checkAuth());

// ================================================================
//  QR CODE
// ================================================================
function generateQRForRoute(routeId) {
    const ruta   = rutas.find(r => r.id === routeId);
    if (!ruta) return;
    const asesor = asesores.find(a => a.id === getAsesorId(ruta));
    const ids    = getClienteIds(ruta);
    const cv     = ids.map(id => clientes.find(c => c.id === id)).filter(Boolean);
    const qrData = JSON.stringify({
        id: routeId, tipo: 'ruta_comercial',
        asesor: asesor?.nombre || ruta.asesor_nombre || 'N/A',
        fecha: ruta.fecha, zona: ruta.zona,
        clientes: cv.map(c => c.nombre),
        timestamp: new Date().toISOString()
    });
    document.getElementById('qrContainer').style.display = 'block';
    document.getElementById('qrCode').innerHTML = '';
    new QRCode(document.getElementById('qrCode'), {
        text: qrData, width: 180, height: 180,
        correctLevel: QRCode.CorrectLevel.H
    });
    showNotification('success', '📱 QR Generado', 'Código listo para compartir');
}

// ================================================================
//  EXPORTACIÓN EXCEL
// ================================================================
function exportAsesoresToExcel() {
    if (!asesores.length) { showNotification('warning', 'Sin datos', 'No hay asesores para exportar'); return; }
    const data = asesores.map(a => ({
        'ID': a.id, 'Nombre': a.nombre, 'Email': a.email,
        'Teléfono': a.telefono, 'Tipo': a.tipo, 'Zona': a.zona, 'Estado': a.estado
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Asesores');
    XLSX.writeFile(wb, `Asesores_${new Date().toISOString().split('T')[0]}.xlsx`);
    showNotification('success', 'Exportado', `${asesores.length} asesores exportados`);
}

function exportClientesToExcel() {
    if (!clientes.length) { showNotification('warning', 'Sin datos', 'No hay clientes'); return; }
    const data = clientes.map(c => ({
        'ID': c.id, 'Nombre': c.nombre, 'NIT': c.nit, 'Tipo': c.tipo,
        'Contacto': c.contacto, 'Email': c.email, 'Teléfono': c.telefono,
        'Ciudad': c.ciudad, 'Zona': c.zona, 'Estado': c.estado
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Clientes');
    XLSX.writeFile(wb, `Clientes_${new Date().toISOString().split('T')[0]}.xlsx`);
    showNotification('success', 'Exportado', `${clientes.length} clientes exportados`);
}

function exportRutasToExcel() {
    if (!rutas.length) { showNotification('warning', 'Sin datos', 'No hay rutas'); return; }
    const data = rutas.map(r => {
        const ids = getClienteIds(r);
        const cv  = ids.map(id => clientes.find(c => c.id === id)).filter(Boolean);
        const km  = (parseInt(r.km_final||0) - parseInt(r.km_inicial||0)) || 0;
        return {
            'ID': r.id, 'Asesor': r.asesor_nombre || 'N/A',
            'Fecha': r.fecha, 'Zona': r.zona, 'Estado': r.estado,
            'Km Recorridos': km, 'Clientes': cv.map(c => c.nombre).join(', ')
        };
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Rutas');
    XLSX.writeFile(wb, `Rutas_${new Date().toISOString().split('T')[0]}.xlsx`);
    showNotification('success', 'Exportado', `${rutas.length} rutas exportadas`);
}

function exportReportesToExcel() {
    const data1 = asesores.map(a => {
        const ra  = rutas.filter(r => getAsesorId(r) === a.id);
        const rc  = ra.filter(r => r.estado === 'completada').length;
        const sa  = satisfacciones.filter(s => {
            const r = rutas.find(x => x.id === (s.ruta_id ?? s.rutaId));
            return r && getAsesorId(r) === a.id;
        });
        const prom = sa.length ? (sa.reduce((t, s) => t + parseInt(s.calificacion), 0) / sa.length).toFixed(1) : 'N/A';
        return {
            'Asesor': a.nombre, 'Tipo': a.tipo, 'Total Rutas': ra.length,
            'Completadas': rc, 'Pendientes': ra.length - rc,
            'Tasa Éxito': ra.length ? Math.round(rc / ra.length * 100) + '%' : '0%',
            'Prom. Satisfacción': prom
        };
    });
    const tot = clientes.length || 1;
    const tp  = {};
    clientes.forEach(c => { tp[c.tipo] = (tp[c.tipo] || 0) + 1; });
    const data2 = Object.entries(tp).map(([tipo, cnt]) => ({
        'Tipo': tipo.charAt(0).toUpperCase() + tipo.slice(1),
        'Cantidad': cnt, 'Porcentaje': Math.round(cnt / tot * 100) + '%'
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data1), 'Rendimiento Asesores');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data2), 'Clientes por Tipo');
    XLSX.writeFile(wb, `Reporte_${new Date().toISOString().split('T')[0]}.xlsx`);
    showNotification('success', 'Reporte exportado', '✅ Exportación completa');
}

// ================================================================
//  GRÁFICOS
// ================================================================
function updateCharts() {
    const estados = { planificada: 0, 'en-progreso': 0, completada: 0, cancelada: 0 };
    rutas.forEach(r => { if (estados[r.estado] !== undefined) estados[r.estado]++; });

    if (charts.rutasChart) charts.rutasChart.destroy();
    charts.rutasChart = new Chart(document.getElementById('rutasChart').getContext('2d'), {
        type: 'doughnut',
        data: {
            labels: ['Planificada', 'En Progreso', 'Completada', 'Cancelada'],
            datasets: [{ data: Object.values(estados), backgroundColor: ['#ffc107','#17a2b8','#28a745','#dc3545'], borderWidth: 2, borderColor: '#fff' }]
        },
        options: { responsive: true, plugins: { title: { display: true, text: 'Distribución de Rutas por Estado', font: { size: 16, weight: 'bold' } }, legend: { position: 'bottom' } } }
    });

    const top10 = asesores.map(a => ({
        nombre: a.nombre,
        rutas: rutas.filter(r => getAsesorId(r) === a.id).length
    })).sort((a, b) => b.rutas - a.rutas).slice(0, 10);

    if (charts.asesoresChart) charts.asesoresChart.destroy();
    charts.asesoresChart = new Chart(document.getElementById('asesoresChart').getContext('2d'), {
        type: 'bar',
        data: {
            labels: top10.map(a => a.nombre.length > 15 ? a.nombre.substring(0, 12) + '...' : a.nombre),
            datasets: [{ label: 'Rutas Asignadas', data: top10.map(a => a.rutas), backgroundColor: 'rgba(102,126,234,0.8)', borderColor: 'rgba(102,126,234,1)', borderWidth: 1 }]
        },
        options: { responsive: true, plugins: { title: { display: true, text: 'Top 10 Asesores por Rutas', font: { size: 16, weight: 'bold' } }, legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } } }
    });
}

function updateReportCharts() {
    const tp = {};
    clientes.forEach(c => { tp[c.tipo] = (tp[c.tipo] || 0) + 1; });

    if (charts.clientesTipoChart) charts.clientesTipoChart.destroy();
    charts.clientesTipoChart = new Chart(document.getElementById('clientesTipoChart').getContext('2d'), {
        type: 'pie',
        data: {
            labels: Object.keys(tp).map(t => t.charAt(0).toUpperCase() + t.slice(1)),
            datasets: [{ data: Object.values(tp), backgroundColor: ['#667eea','#764ba2','#f093fb','#4facfe','#43e97b'], borderWidth: 2, borderColor: '#fff' }]
        },
        options: { responsive: true, plugins: { title: { display: true, text: 'Distribución de Clientes por Tipo', font: { size: 16, weight: 'bold' } }, legend: { position: 'bottom' } } }
    });

    const rend = asesores.map(a => {
        const ra = rutas.filter(r => getAsesorId(r) === a.id);
        return { nombre: a.nombre, completadas: ra.filter(r => r.estado === 'completada').length, pendientes: ra.filter(r => r.estado !== 'completada' && r.estado !== 'cancelada').length };
    }).filter(a => a.completadas + a.pendientes > 0);

    if (charts.rendimientoChart) charts.rendimientoChart.destroy();
    charts.rendimientoChart = new Chart(document.getElementById('rendimientoChart').getContext('2d'), {
        type: 'bar',
        data: {
            labels: rend.map(a => a.nombre.length > 15 ? a.nombre.substring(0, 12) + '...' : a.nombre),
            datasets: [
                { label: 'Completadas', data: rend.map(a => a.completadas), backgroundColor: 'rgba(40,167,69,0.8)' },
                { label: 'Pendientes',  data: rend.map(a => a.pendientes),  backgroundColor: 'rgba(255,193,7,0.8)' }
            ]
        },
        options: { responsive: true, plugins: { title: { display: true, text: 'Rendimiento de Asesores', font: { size: 16, weight: 'bold' } }, legend: { position: 'bottom' } }, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { stepSize: 1 } } } }
    });
}

function updateSatisfaccionChart() {
    if (!satisfacciones.length) return;
    const calif = [0, 0, 0, 0, 0];
    satisfacciones.forEach(s => { const c = parseInt(s.calificacion); if (c >= 1 && c <= 5) calif[c - 1]++; });

    if (charts.satisfaccionChart) charts.satisfaccionChart.destroy();
    charts.satisfaccionChart = new Chart(document.getElementById('satisfaccionChart').getContext('2d'), {
        type: 'bar',
        data: {
            labels: ['1 ⭐', '2 ⭐⭐', '3 ⭐⭐⭐', '4 ⭐⭐⭐⭐', '5 ⭐⭐⭐⭐⭐'],
            datasets: [{ label: 'Cantidad de Encuestas', data: calif, backgroundColor: ['rgba(220,53,69,0.8)','rgba(255,193,7,0.8)','rgba(23,162,184,0.8)','rgba(40,167,69,0.8)','rgba(40,167,69,1)'] }]
        },
        options: { responsive: true, plugins: { title: { display: true, text: 'Distribución de Calificaciones', font: { size: 16, weight: 'bold' } }, legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } } }
    });
}

// ================================================================
//  CRUD USUARIOS
// ================================================================
async function loadUsuarios() {
    try {
        const res = await apiGet('usuarios');
        usuarios = res.data;
        renderUsuarios();
    } catch (e) {}
}

function renderUsuarios() {
    if (!currentUser || currentUser.rol !== 'admin') return;
    const el = document.getElementById('usuariosList');
    if (!usuarios.length) {
        el.innerHTML = '<div class="empty-state"><h3>📭 No hay usuarios</h3></div>'; return;
    }
    el.innerHTML = `
    <table>
      <thead><tr><th>Usuario</th><th>Nombre</th><th>Email</th><th>Rol</th><th>Estado</th><th>Acciones</th></tr></thead>
      <tbody>
        ${usuarios.map(u => `
          <tr>
            <td>${u.username}</td><td>${u.nombre}</td><td>${u.email}</td>
            <td><span class="badge badge-${u.rol==='admin'?'danger':u.rol==='supervisor'?'info':'primary'}">${u.rol}</span></td>
            <td><span class="badge badge-${u.estado==='activo'?'success':'danger'}">${u.estado}</span></td>
            <td>
              <button class="btn btn-small btn-${u.estado==='activo'?'warning':'success'}"
                onclick="toggleUsuario(${u.id},'${u.estado}')">
                ${u.estado==='activo'?'⏸️ Desactivar':'▶️ Activar'}
              </button>
              ${u.id !== currentUser.id
                ? `<button class="btn btn-small btn-danger" onclick="deleteUsuario(${u.id},'${u.nombre}')">🗑️</button>`
                : ''}
            </td>
          </tr>`).join('')}
      </tbody>
    </table>`;
}

document.getElementById('registerForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    const username  = document.getElementById('regUsername').value.trim();
    const nombre    = document.getElementById('regNombre').value.trim();
    const email     = document.getElementById('regEmail').value.trim();
    const password  = document.getElementById('regPassword').value;
    const confirmPw = document.getElementById('regConfirmPassword').value;
    const rol       = document.getElementById('regRole').value;

    if (password !== confirmPw) { showNotification('error', 'Error', 'Las contraseñas no coinciden'); return; }

    try {
        await apiPost('usuarios', { username, nombre, email, password, rol, estado: 'activo' });
        closeModal('registerModal');
        this.reset();
        await loadUsuarios();
        showNotification('success', '✅ Usuario creado', `${nombre} registrado correctamente`);
    } catch (e) {}
});

async function toggleUsuario(id, estadoActual) {
    const nuevo = estadoActual === 'activo' ? 'inactivo' : 'activo';
    try {
        await apiPut(`usuarios/${id}`, { estado: nuevo });
        await loadUsuarios();
        showNotification('info', 'Estado cambiado', `Usuario ahora está ${nuevo}`);
    } catch (e) {}
}

async function deleteUsuario(id, nombre) {
    if (id === currentUser.id) return;
    if (!confirm(`¿Eliminar usuario "${nombre}"?`)) return;
    try {
        await apiDelete(`usuarios/${id}`);
        await loadUsuarios();
        showNotification('info', 'Eliminado', `${nombre} fue eliminado`);
    } catch (e) {}
}

// ================================================================
//  CRUD ASESORES
// ================================================================
document.getElementById('asesorForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    const nombre   = document.getElementById('asesorNombre').value.trim();
    const email    = document.getElementById('asesorEmail').value.trim();
    const telefono = document.getElementById('asesorTelefono').value.trim();

    if (!nombre || nombre.length < 3) { showNotification('error', 'Validación', 'Nombre: mínimo 3 caracteres'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showNotification('error', 'Validación', 'Email inválido'); return; }

    const body = {
        nombre, email, telefono,
        tipo:   document.getElementById('asesorTipo').value,
        zona:   document.getElementById('asesorZona').value,
        estado: document.getElementById('asesorEstado').value
    };

    try {
        if (editingId && editingType === 'asesor') {
            await apiPut(`asesores/${editingId}`, body);
            showNotification('success', '✅ Actualizado', `${nombre} actualizado`);
            editingId = null; editingType = null;
        } else {
            await apiPost('asesores', body);
            showNotification('success', '✅ Registrado', `${nombre} agregado al sistema`);
        }
        this.reset();
        const res = await apiGet('asesores');
        asesores = res.data;
        renderAsesores();
        updateSelectAsesores();
        updateCharts();
    } catch (e) {}
});

function renderAsesores() {
    const term = (document.getElementById('searchAsesor')?.value || '').toLowerCase();
    const filtered = asesores.filter(a =>
        a.nombre.toLowerCase().includes(term) ||
        (a.email || '').toLowerCase().includes(term) ||
        (a.telefono || '').includes(term)
    );
    document.getElementById('asesoresList').innerHTML = filtered.length === 0
        ? '<div class="empty-state"><h3>📭 No hay asesores registrados</h3><p style="margin-top:10px;color:#999">Registra el primer asesor usando el formulario</p></div>'
        : filtered.map(a => `
            <div class="card">
              <div class="card-header">
                <div class="card-title">${a.nombre}</div>
                <div>
                  <span class="badge badge-${a.estado === 'activo' ? 'success' : 'danger'}">${a.estado}</span>
                  <span class="badge badge-info">${a.tipo}</span>
                </div>
              </div>
              <div class="card-info">
                <div class="info-item"><span class="info-label">Email</span><span class="info-value">${a.email}</span></div>
                <div class="info-item"><span class="info-label">Teléfono</span><span class="info-value">${a.telefono || 'N/A'}</span></div>
                <div class="info-item"><span class="info-label">Zona</span><span class="info-value">${a.zona || 'N/A'}</span></div>
              </div>
              <div class="card-actions">
                <button class="btn btn-small btn-primary" onclick="editAsesor(${a.id})">✏️ Editar</button>
                <button class="btn btn-small btn-danger"  onclick="deleteAsesor(${a.id},'${a.nombre.replace(/'/g,"\\'")}')">🗑️ Eliminar</button>
              </div>
            </div>`).join('');
}

function editAsesor(id) {
    const a = asesores.find(x => x.id === id); if (!a) return;
    document.getElementById('asesorNombre').value   = a.nombre;
    document.getElementById('asesorEmail').value    = a.email;
    document.getElementById('asesorTelefono').value = a.telefono || '';
    document.getElementById('asesorTipo').value     = a.tipo;
    document.getElementById('asesorZona').value     = a.zona || '';
    document.getElementById('asesorEstado').value   = a.estado;
    editingId = id; editingType = 'asesor';
    activateTab('asesores');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function deleteAsesor(id, nombre) {
    if (!confirm(`¿Eliminar al asesor "${nombre}"?`)) return;
    try {
        await apiDelete(`asesores/${id}`);
        const res = await apiGet('asesores'); asesores = res.data;
        renderAsesores(); updateSelectAsesores(); updateCharts();
        showNotification('info', '✅ Eliminado', `${nombre} eliminado`);
    } catch (e) {}
}

function updateSelectAsesores() {
    const activos = asesores.filter(a => a.estado === 'activo');
    const opts = activos.map(a => `<option value="${a.id}">${a.nombre} - ${a.tipo}</option>`).join('');
    document.getElementById('routeAsesor').innerHTML = '<option value="">Seleccione un asesor</option>' + opts;
    document.getElementById('filterRouteAsesor').innerHTML = '<option value="">Todos los asesores</option>' + opts;
    document.getElementById('satisfaccionRuta').innerHTML =
        '<option value="">Seleccione una ruta completada</option>' +
        rutas.filter(r => r.estado === 'completada').map(r => {
            const a = asesores.find(x => x.id === getAsesorId(r));
            return `<option value="${r.id}">Ruta #${r.id} — ${a?.nombre || r.asesor_nombre || 'N/A'} (${formatDate(r.fecha)})</option>`;
        }).join('');
}

document.getElementById('searchAsesor').addEventListener('input', renderAsesores);

// ================================================================
//  CRUD CLIENTES
// ================================================================
document.getElementById('clienteForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    const nombre = document.getElementById('clienteNombre').value.trim();
    const nit    = document.getElementById('clienteNIT').value.trim();

    if (!nombre || nombre.length < 3) { showNotification('error', 'Error', 'Nombre inválido (mínimo 3 caracteres)'); return; }
    if (!nit || nit.length < 5)       { showNotification('error', 'Error', 'NIT inválido (mínimo 5 caracteres)'); return; }

    const body = {
        nombre, nit,
        tipo:      document.getElementById('clienteTipo').value,
        contacto:  document.getElementById('clienteContacto').value,
        email:     document.getElementById('clienteEmail').value,
        telefono:  document.getElementById('clienteTelefono').value,
        direccion: document.getElementById('clienteDireccion').value,
        ciudad:    document.getElementById('clienteCiudad').value,
        zona:      document.getElementById('clienteZona').value,
        estado:    document.getElementById('clienteEstado').value,
        notas:     document.getElementById('clienteNotas').value || ''
    };

    try {
        if (editingId && editingType === 'cliente') {
            await apiPut(`clientes/${editingId}`, body);
            showNotification('success', '✅ Actualizado', `${nombre} actualizado`);
            editingId = null; editingType = null;
        } else {
            await apiPost('clientes', body);
            showNotification('success', '✅ Registrado', `${nombre} agregado`);
        }
        this.reset();
        const res = await apiGet('clientes'); clientes = res.data;
        renderClientes(); updateSelectClientes(); updateReportCharts();
    } catch (e) {}
});

function renderClientes() {
    const term   = (document.getElementById('searchCliente')?.value || '').toLowerCase();
    const tipo   = document.getElementById('filterClienteTipo')?.value   || '';
    const estado = document.getElementById('filterClienteEstado')?.value || '';
    const filtered = clientes.filter(c =>
        (c.nombre.toLowerCase().includes(term) || (c.contacto || '').toLowerCase().includes(term)) &&
        (tipo   === '' || c.tipo   === tipo) &&
        (estado === '' || c.estado === estado)
    );
    document.getElementById('clientesList').innerHTML = filtered.length === 0
        ? '<div class="empty-state"><h3>📭 No hay clientes registrados</h3><p style="margin-top:10px;color:#999">Registra el primer cliente usando el formulario</p></div>'
        : filtered.map(c => `
            <div class="card">
              <div class="card-header">
                <div class="card-title">${c.nombre}</div>
                <div>
                  <span class="badge badge-${c.estado === 'activo' ? 'success' : c.estado === 'prospecto' ? 'warning' : 'danger'}">${c.estado}</span>
                  <span class="badge badge-primary">${c.tipo}</span>
                </div>
              </div>
              <div class="card-info">
                <div class="info-item"><span class="info-label">NIT</span><span class="info-value">${c.nit || 'N/A'}</span></div>
                <div class="info-item"><span class="info-label">Contacto</span><span class="info-value">${c.contacto || 'N/A'}</span></div>
                <div class="info-item"><span class="info-label">Teléfono</span><span class="info-value">${c.telefono || 'N/A'}</span></div>
                <div class="info-item"><span class="info-label">Ciudad</span><span class="info-value">${c.ciudad || 'N/A'}</span></div>
                <div class="info-item"><span class="info-label">Zona</span><span class="info-value">${c.zona || 'N/A'}</span></div>
              </div>
              <div class="card-actions">
                <button class="btn btn-small btn-primary" onclick="editCliente(${c.id})">✏️ Editar</button>
                <button class="btn btn-small btn-danger"  onclick="deleteCliente(${c.id},'${c.nombre.replace(/'/g,"\\'")}')">🗑️ Eliminar</button>
              </div>
            </div>`).join('');
}

function editCliente(id) {
    const c = clientes.find(x => x.id === id); if (!c) return;
    document.getElementById('clienteNombre').value    = c.nombre;
    document.getElementById('clienteNIT').value       = c.nit || '';
    document.getElementById('clienteTipo').value      = c.tipo;
    document.getElementById('clienteContacto').value  = c.contacto || '';
    document.getElementById('clienteEmail').value     = c.email || '';
    document.getElementById('clienteTelefono').value  = c.telefono || '';
    document.getElementById('clienteDireccion').value = c.direccion || '';
    document.getElementById('clienteCiudad').value    = c.ciudad || '';
    document.getElementById('clienteZona').value      = c.zona || '';
    document.getElementById('clienteEstado').value    = c.estado;
    document.getElementById('clienteNotas').value     = c.notas || '';
    editingId = id; editingType = 'cliente';
    activateTab('clientes');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function deleteCliente(id, nombre) {
    if (!confirm(`¿Eliminar al cliente "${nombre}"?`)) return;
    try {
        await apiDelete(`clientes/${id}`);
        const res = await apiGet('clientes'); clientes = res.data;
        renderClientes(); updateSelectClientes(); updateReportCharts();
        showNotification('info', '✅ Eliminado', `${nombre} eliminado`);
    } catch (e) {}
}

function updateSelectClientes() {
    const opts = clientes.filter(c => c.estado === 'activo')
        .map(c => `<option value="${c.id}">${c.nombre} (${c.tipo})</option>`).join('');
    document.getElementById('routeClientes').innerHTML = opts;
    document.getElementById('satisfaccionCliente').innerHTML =
        '<option value="">Seleccione un cliente</option>' + opts;
}

document.getElementById('searchCliente').addEventListener('input', renderClientes);
document.getElementById('filterClienteTipo').addEventListener('change', renderClientes);
document.getElementById('filterClienteEstado').addEventListener('change', renderClientes);

// ================================================================
//  CRUD RUTAS
// ================================================================
document.getElementById('routeForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    const asesorId   = parseInt(document.getElementById('routeAsesor').value);
    const fecha      = document.getElementById('routeFecha').value;
    const horaInicio = document.getElementById('routeHoraInicio').value;
    const zona       = document.getElementById('routeZona').value.trim();

    if (!asesorId || !fecha || !horaInicio || !zona) {
        showNotification('error', 'Error', 'Complete todos los campos requeridos (*)'); return;
    }

    const selClientes = Array.from(document.getElementById('routeClientes').selectedOptions).map(o => parseInt(o.value));
    if (!selClientes.length) {
        showNotification('warning', '⚠️ Clientes requeridos', 'Seleccione al menos un cliente'); return;
    }

    const kmI = parseInt(document.getElementById('routeKmInicial').value) || 0;
    const kmF = parseInt(document.getElementById('routeKmFinal').value)   || 0;
    if (kmF && kmF < kmI) {
        showNotification('error', 'Error', 'Km final no puede ser menor que el inicial'); return;
    }

    const body = {
        asesor_id:     asesorId,
        fecha,
        hora_inicio:   horaInicio,
        hora_fin:      document.getElementById('routeHoraFin').value || '',
        zona,
        estado:        document.getElementById('routeEstado').value,
        vehiculo:      document.getElementById('routeVehiculo').value || '',
        km_inicial:    kmI,
        km_final:      kmF,
        clientes_ids:  selClientes,
        observaciones: document.getElementById('routeObservaciones').value || ''
    };

    try {
        if (editingId && editingType === 'ruta') {
            await apiPut(`rutas/${editingId}`, body);
            showNotification('success', '✅ Ruta actualizada', 'Cambios guardados correctamente');
            editingId = null; editingType = null;
            document.getElementById('qrContainer').style.display = 'none';
        } else {
            const res2 = await apiPost('rutas', body);
            showNotification('success', '✅ Ruta creada', `Ruta registrada para ${selClientes.length} cliente(s)`);
            document.getElementById('generateQrBtn').style.display = 'block';
            document.getElementById('generateQrBtn').onclick = () => generateQRForRoute(res2.id);
        }
        this.reset();
        document.getElementById('qrContainer').style.display = 'none';
        const res = await apiGet('rutas'); rutas = res.data;
        renderRutas();
        updateSelectAsesores();
        updateSelectSatisfaccion();
        await refreshDashboard();
        updateCharts();
    } catch (e) {}
});

function renderRutas() {
    const fAsesor = document.getElementById('filterRouteAsesor')?.value || '';
    const fEstado = document.getElementById('filterRouteEstado')?.value || '';
    const fFecha  = document.getElementById('filterRouteFecha')?.value  || '';
    const filtered = rutas.filter(r =>
        (fAsesor === '' || String(getAsesorId(r)) === fAsesor) &&
        (fEstado === '' || r.estado === fEstado) &&
        (fFecha  === '' || r.fecha  === fFecha)
    );
    document.getElementById('routesList').innerHTML = filtered.length === 0
        ? '<div class="empty-state"><h3>📭 No hay rutas registradas</h3><p style="margin-top:10px;color:#999">Crea la primera ruta usando el formulario</p></div>'
        : filtered.map(ruta => {
            const ids = getClienteIds(ruta);
            const cv  = ids.map(id => clientes.find(c => c.id === id)).filter(Boolean);
            const km  = Math.max(0, parseInt(ruta.km_final || 0) - parseInt(ruta.km_inicial || 0));
            const badgeColor = ruta.estado === 'completada' ? 'success' : ruta.estado === 'cancelada' ? 'danger' : 'warning';
            return `
            <div class="card">
              <div class="card-header">
                <div class="card-title"><strong>${ruta.asesor_nombre || 'Desconocido'}</strong></div>
                <span class="badge badge-${badgeColor}">${ruta.estado}</span>
              </div>
              <div class="card-info">
                <div class="info-item"><span class="info-label">Fecha</span><span class="info-value">${formatDate(ruta.fecha)}</span></div>
                <div class="info-item"><span class="info-label">Hora</span><span class="info-value">${ruta.hora_inicio || 'N/A'}${ruta.hora_fin ? ' → ' + ruta.hora_fin : ''}</span></div>
                <div class="info-item"><span class="info-label">Zona</span><span class="info-value">${ruta.zona}</span></div>
                <div class="info-item"><span class="info-label">Clientes</span><span class="info-value">${cv.length || ids.length}</span></div>
                ${ruta.vehiculo ? `<div class="info-item"><span class="info-label">Vehículo</span><span class="info-value">${ruta.vehiculo}</span></div>` : ''}
                ${km > 0 ? `<div class="info-item"><span class="info-label">Km recorridos</span><span class="info-value">${km} km</span></div>` : ''}
              </div>
              ${cv.length ? `<div style="margin-top:10px;font-size:13px;color:#666"><strong>Clientes:</strong> ${cv.map(c => c.nombre).join(', ')}</div>` : ''}
              <div class="card-actions">
                <button class="btn btn-small btn-primary" onclick="editRuta(${ruta.id})">✏️ Editar</button>
                ${ruta.estado !== 'completada' && ruta.estado !== 'cancelada'
                    ? `<button class="btn btn-small btn-success" onclick="completarRuta(${ruta.id})">✅ Completar</button>` : ''}
                <button class="btn btn-small btn-info"   onclick="generateQRForRoute(${ruta.id})">📱 QR</button>
                <button class="btn btn-small btn-danger" onclick="deleteRuta(${ruta.id})">🗑️ Eliminar</button>
              </div>
            </div>`;
        }).join('');
}

function editRuta(id) {
    const r = rutas.find(x => x.id === id); if (!r) return;
    document.getElementById('routeAsesor').value       = getAsesorId(r);
    document.getElementById('routeFecha').value        = r.fecha;
    document.getElementById('routeHoraInicio').value   = r.hora_inicio || '';
    document.getElementById('routeHoraFin').value      = r.hora_fin    || '';
    document.getElementById('routeZona').value         = r.zona;
    document.getElementById('routeEstado').value       = r.estado;
    document.getElementById('routeVehiculo').value     = r.vehiculo    || '';
    document.getElementById('routeKmInicial').value    = r.km_inicial  || '';
    document.getElementById('routeKmFinal').value      = r.km_final    || '';
    document.getElementById('routeObservaciones').value= r.observaciones || '';
    const ids = getClienteIds(r);
    Array.from(document.getElementById('routeClientes').options).forEach(o => {
        o.selected = ids.includes(parseInt(o.value));
    });
    editingId = id; editingType = 'ruta';
    document.getElementById('generateQrBtn').style.display = 'none';
    activateTab('rutas');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function completarRuta(id) {
    const r = rutas.find(x => x.id === id); if (!r) return;
    const horaFin = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    try {
        await apiPut(`rutas/${id}`, { estado: 'completada', hora_fin: r.hora_fin || horaFin });
        const res = await apiGet('rutas'); rutas = res.data;
        renderRutas(); updateSelectAsesores(); updateSelectSatisfaccion();
        await refreshDashboard(); updateCharts();
        showNotification('success', '✅ Completada', `Ruta #${id} marcada como completada`);
    } catch (e) {}
}

async function deleteRuta(id) {
    if (!confirm(`¿Eliminar la ruta #${id}?`)) return;
    try {
        await apiDelete(`rutas/${id}`);
        const res = await apiGet('rutas'); rutas = res.data;
        renderRutas(); updateSelectAsesores(); updateSelectSatisfaccion();
        await refreshDashboard(); updateCharts();
        showNotification('info', '✅ Eliminada', `Ruta #${id} eliminada`);
    } catch (e) {}
}

document.getElementById('filterRouteAsesor').addEventListener('change', renderRutas);
document.getElementById('filterRouteEstado').addEventListener('change', renderRutas);
document.getElementById('filterRouteFecha').addEventListener('change',  renderRutas);

// ================================================================
//  SATISFACCIONES
// ================================================================
function updateSelectSatisfaccion() {
    document.getElementById('satisfaccionRuta').innerHTML =
        '<option value="">Seleccione una ruta completada</option>' +
        rutas.filter(r => r.estado === 'completada').map(r => {
            const a = asesores.find(x => x.id === getAsesorId(r));
            return `<option value="${r.id}">Ruta #${r.id} — ${a?.nombre || r.asesor_nombre || 'N/A'} (${formatDate(r.fecha)})</option>`;
        }).join('');
    document.getElementById('satisfaccionCliente').innerHTML =
        '<option value="">Seleccione un cliente</option>' +
        clientes.map(c => `<option value="${c.id}">${c.nombre} (${c.tipo})</option>`).join('');
}

document.getElementById('satisfaccionForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    const rutaId      = parseInt(document.getElementById('satisfaccionRuta').value);
    const clienteId   = parseInt(document.getElementById('satisfaccionCliente').value);
    const calificacion= parseInt(document.getElementById('satisfaccionCalificacion').value);
    const fecha       = document.getElementById('satisfaccionFecha').value;
    const comentarios = document.getElementById('satisfaccionComentarios').value || '';

    if (!rutaId || !clienteId || !calificacion || !fecha) {
        showNotification('error', 'Error', 'Todos los campos marcados con * son obligatorios'); return;
    }

    try {
        await apiPost('satisfacciones', { ruta_id: rutaId, cliente_id: clienteId, calificacion, fecha, comentarios });
        const res = await apiGet('satisfacciones'); satisfacciones = res.data;
        this.reset();
        document.getElementById('satisfaccionFecha').value = new Date().toISOString().split('T')[0];
        renderSatisfacciones(); updateSatisfaccionChart();
        const prom = satisfacciones.length
            ? (satisfacciones.reduce((t, s) => t + parseInt(s.calificacion), 0) / satisfacciones.length).toFixed(1) : 0;
        showNotification('success', '✅ Encuesta registrada', `Calificación: ${calificacion}⭐ — Promedio actual: ${prom}⭐`);
    } catch (e) {}
});

function renderSatisfacciones() {
    const el = document.getElementById('satisfaccionList');
    if (!satisfacciones.length) {
        el.innerHTML = `<div class="empty-state">
            <h3>📭 No hay encuestas registradas</h3>
            <p style="margin-top:10px;color:#999">Registra la primera encuesta después de completar una ruta</p>
        </div>`;
        return;
    }
    const sorted = [...satisfacciones]
        .sort((a, b) => new Date(b.fecha_registro || b.fechaRegistro || 0) - new Date(a.fecha_registro || a.fechaRegistro || 0))
        .slice(0, 20);
    el.innerHTML = `
    <table>
      <thead><tr><th>Fecha</th><th>Cliente</th><th>Asesor</th><th>Calificación</th><th>Comentarios</th></tr></thead>
      <tbody>
        ${sorted.map(s => {
            const estrellas = '⭐'.repeat(parseInt(s.calificacion)) + '☆'.repeat(5 - parseInt(s.calificacion));
            const color = parseInt(s.calificacion) >= 4 ? '#28a745' : '#dc3545';
            return `<tr>
              <td>${formatDate(s.fecha)}</td>
              <td>${s.cliente_nombre || 'N/A'}</td>
              <td>${s.asesor_nombre  || 'N/A'}</td>
              <td><strong style="color:${color}">${estrellas}</strong></td>
              <td>${s.comentarios || 'Sin comentarios'}</td>
            </tr>`;
        }).join('')}
      </tbody>
    </table>`;
}

// ================================================================
//  DASHBOARD
// ================================================================
async function refreshDashboard() {
    try {
        const res   = await apiGet('dashboard');
        const stats = res.data;

        document.getElementById('statsGrid').innerHTML = `
            <div class="stat-card">
                <div class="stat-value">${stats.asesores_activos}/${stats.total_asesores}</div>
                <div class="stat-label">Asesores Activos</div>
            </div>
            <div class="stat-card">
                <div class="stat-value">${stats.clientes_activos}/${stats.total_clientes}</div>
                <div class="stat-label">Clientes Activos</div>
            </div>
            <div class="stat-card">
                <div class="stat-value">${stats.rutas_completadas}</div>
                <div class="stat-label">Rutas Completadas</div>
            </div>
            <div class="stat-card">
                <div class="stat-value">${stats.rutas_pendientes}</div>
                <div class="stat-label">Rutas Pendientes</div>
            </div>
            <div class="stat-card" style="background:linear-gradient(135deg,#ffc107 0%,#ff9800 100%)">
                <div class="stat-value">${stats.promedio_satisfaccion > 0 ? stats.promedio_satisfaccion + '⭐' : 'N/A'}</div>
                <div class="stat-label">Satisfacción Promedio</div>
            </div>`;

        const recientes = [...rutas].sort((a, b) => new Date(b.fecha_registro || b.fecha) - new Date(a.fecha_registro || a.fecha)).slice(0, 5);
        document.getElementById('recentActivity').innerHTML = recientes.length === 0
            ? '<div class="empty-state"><h3>📭 Sin actividad reciente</h3></div>'
            : recientes.map(r => {
                const ids = getClienteIds(r);
                return `<div class="card">
                    <div class="card-header">
                        <div class="card-title">${r.asesor_nombre || 'Desconocido'} — ${formatDate(r.fecha)}</div>
                        <span class="badge badge-${r.estado==='completada'?'success':r.estado==='cancelada'?'danger':'warning'}">${r.estado}</span>
                    </div>
                    <div class="card-info">
                        <div class="info-item"><span class="info-label">Zona</span><span class="info-value">${r.zona}</span></div>
                        <div class="info-item"><span class="info-label">Clientes</span><span class="info-value">${ids.length}</span></div>
                    </div>
                </div>`;
            }).join('');
    } catch (e) {}
}

// ================================================================
//  REPORTES
// ================================================================
function renderReportes() {
    const data = asesores.map(a => {
        const ra  = rutas.filter(r => getAsesorId(r) === a.id);
        const rc  = ra.filter(r => r.estado === 'completada').length;
        const sa  = satisfacciones.filter(s => {
            const r = rutas.find(x => x.id === (s.ruta_id ?? s.rutaId));
            return r && getAsesorId(r) === a.id;
        });
        const prom = sa.length ? (sa.reduce((t, s) => t + parseInt(s.calificacion), 0) / sa.length).toFixed(1) : 'N/A';
        return { asesor: a, total: ra.length, completadas: rc, pendientes: ra.length - rc, promedio: prom };
    }).filter(x => x.total > 0);

    document.getElementById('reporteAsesores').innerHTML = data.length === 0
        ? '<div class="empty-state"><h3>📭 No hay datos de rutas</h3></div>'
        : `<table>
            <thead><tr><th>Asesor</th><th>Tipo</th><th>Total</th><th>Completadas</th><th>Pendientes</th><th>Éxito</th><th>Satisfacción ⭐</th></tr></thead>
            <tbody>
              ${data.map(d => `
                <tr>
                  <td>${d.asesor.nombre}</td><td>${d.asesor.tipo}</td>
                  <td>${d.total}</td><td>${d.completadas}</td><td>${d.pendientes}</td>
                  <td>${d.total ? Math.round(d.completadas / d.total * 100) : 0}%</td>
                  <td>${d.promedio}</td>
                </tr>`).join('')}
            </tbody>
          </table>`;

    const tp  = {};
    const tot = clientes.length || 1;
    clientes.forEach(c => { tp[c.tipo] = (tp[c.tipo] || 0) + 1; });
    document.getElementById('reporteClientes').innerHTML = Object.keys(tp).length === 0
        ? '<div class="empty-state"><h3>📭 No hay clientes</h3></div>'
        : `<table>
            <thead><tr><th>Tipo</th><th>Cantidad</th><th>Porcentaje</th></tr></thead>
            <tbody>
              ${Object.entries(tp).map(([tipo, cnt]) =>
                `<tr><td>${tipo.charAt(0).toUpperCase() + tipo.slice(1)}</td><td>${cnt}</td><td>${Math.round(cnt / tot * 100)}%</td></tr>`
              ).join('')}
            </tbody>
          </table>`;
}

// ================================================================
//  HELPER — activa un tab programáticamente sin evento
// ================================================================
function activateTab(name) {
    document.querySelectorAll('.tab').forEach(t => {
        if (t.getAttribute('onclick') && t.getAttribute('onclick').includes(`'${name}'`)) t.classList.add('active');
        else t.classList.remove('active');
    });
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.getElementById(name).classList.add('active');
}
