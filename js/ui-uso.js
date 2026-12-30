/* Uso y fallas: solo para administradores */
(function () {
  'use strict';
  const { h, clear, icon, fmt, empty, btn, select, toast } = UI;
  const NOMBRE = { inicio: 'Buscar', biblioteca: 'Biblioteca', placa: 'Placa', diario: 'Proyectos', comparar: 'Comparar', conocidas: 'Placas conocidas', conocida: 'Una placa conocida', componentes: 'Componentes', componente: 'Un componente', comunidad: 'Comunidad', casos: 'Casos', caso: 'Un caso', crear: 'Crear ficha', editor: 'Editar ficha', masiva: 'Carga masiva', aportes: 'Aportes', ganancias: 'Ganancias', negocio: 'Negocio', taller: 'Mi taller', admin: 'Usuarios', moderacion: 'Moderación', comentarios: 'Comentarios', uso: 'Uso y fallas', calidad: 'Calidad', 404: 'Página no encontrada', otra: 'Otra', trafico: 'Tráfico' };
  UI.pantallaNombre = NOMBRE;
  const cuando = t => new Date(t).toLocaleString(Idioma.loc, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const tabla = (cab, filas) => h('div', { class: 'tablewrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, cab.map(x => h('th', null, x)))), h('tbody', null, filas.map(f => h('tr', null, f.map(x => h('td', null, x)))))));
  const pasos = l => tabla(['Paso', 'Personas', 'Del total'], l.map(([t, n]) => [t, fmt.num(n), l[0][1] ? Math.round(n / l[0][1] * 100) + ' %' : '–']));
  UI.views.uso = function (root) {
    root.className = 'page';
    if (UI.role !== 'admin') { root.append(empty('lock', 'Solo para administradores', 'Tu cuenta no tiene permiso para ver esta sección.', h('a', { class: 'btn btn-primary', href: '#/inicio' }, 'Volver al inicio'))); return { title: 'Uso y fallas', nav: 'taller' }; }
    const rango = select([['7', 'Últimos 7 días'], ['30', 'Últimos 30 días'], ['90', 'Últimos 90 días']], '30', { 'aria-label': 'Periodo', style: 'width:auto' }), out = h('div', { 'aria-live': 'polite' });
    const dichos = h('div', { 'aria-live': 'polite' }); root.append(UI.adminTabs('uso'), h('header', { class: 'page-head' }, h('div', null, h('h1', null, 'Uso y fallas'), h('p', { class: 'lead' }, 'Dónde avanza la gente, dónde se detiene y qué hay que corregir.')), rango), dichos, out);
    async function lee() {
      let d; try { d = await Api.get('/api/admin/opiniones'); } catch (e) { return; }
      clear(dichos).append(h('h2', { class: 'sec' }, 'Comentarios' + (d.total ? ' (' + fmt.num(d.total) + ')' : '')), d.abiertas.length ? h('ul', { class: 'dichos' }, d.abiertas.map(o => h('li', null, h('p', null, o.texto), h('small', null, [o.nombre || 'Sin cuenta', o.correo || o.contacto, o.pantalla ? NOMBRE[o.pantalla] || o.pantalla : '', o.equipo, cuando(o.created)].filter(Boolean).join(' · ')), btn('Atendido', { small: true, on: async () => { try { await Api.post('/api/admin/opiniones/' + o.id); lee(); } catch (e) { toast(e.message, 'bad'); } } })))) : h('p', { class: 'hint' }, 'Ninguno pendiente. La gente los manda desde ' + location.origin + '/#/comentarios'));
    }
    async function load() {
      let d; try { d = await Api.get('/api/admin/uso/' + rango.value); } catch (e) { clear(out).append(h('p', { class: 'note warn' }, icon('alert', 18), e.message)); return; }
      const b = d.buscar.con + d.buscar.conocida + d.buscar.sin, compra = d.tienda.some(x => x[1]);
      clear(out).append(
        h('p', null, h('b', null, fmt.num(d.activos.hoy)), d.activos.hoy === 1 ? ' persona hoy, ' : ' personas hoy, ', h('b', null, fmt.num(d.activos.semana)), ' en 7 días y ', h('b', null, fmt.num(d.activos.mes)), ' en 30 días.'),
        h('h2', { class: 'sec' }, 'Fallas por corregir'),
        d.fallas.length ? tabla(['Dónde', 'Qué pasó', 'Veces', 'Última', ''], d.fallas.map(f => [f.lado === 'servidor' ? 'Servidor' : NOMBRE[f.pantalla] || f.pantalla, f.texto, fmt.num(f.veces), cuando(f.ultima), btn('Resuelta', { small: true, on: async () => { try { await Api.post('/api/admin/fallas/' + f.id); toast('Si vuelve a pasar, aparecerá otra vez.'); load(); } catch (e) { toast(e.message, 'bad'); } } })])) : h('p', { class: 'hint' }, 'Ninguna registrada.'),
        h('h2', { class: 'sec' }, 'De entrar a volver'), pasos(d.comunidad),
        h('p', { class: 'hint' }, b ? fmt.num(d.buscar.sin) + ' de ' + fmt.num(b) + ' búsquedas de placas no encontraron nada; ' + fmt.num(d.buscar.conocida) + ' dieron con una placa conocida que todavía no tiene ficha.' : 'Todavía no hay búsquedas de placas.'),
        h('h2', { class: 'sec' }, 'De ver un kit a pagarlo'), compra ? pasos(d.tienda) : h('p', { class: 'hint' }, 'Sin tienda todavía. Cuando la conectes, aquí verás cuántas personas ven un kit, tocan «Comprar», llegan al pago y pagan.'),
        h('h2', { class: 'sec' }, 'Pantallas más usadas'), d.pantallas.length ? tabla(['Pantalla', 'Personas', 'Veces'], d.pantallas.map(p => [NOMBRE[p.ref] || p.ref, fmt.num(p.personas), fmt.num(p.veces)])) : h('p', { class: 'hint' }, 'Todavía no hay visitas.'),
        h('p', { class: 'hint' }, 'No cuenta a los administradores. Se borra a los ' + d.guarda + ' días y no guarda lo que la gente escribe, busca o mide.'));
    }
    rango.addEventListener('change', load); load(); lee(); return { title: 'Uso y fallas', nav: 'taller' };
  };
})();
