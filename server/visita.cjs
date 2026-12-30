/* Quien entra sin cuenta: ve lo público y no escribe nada. La persona «visita» no existe en la base ni coincide con ningún taller. */
const VISITA = Object.freeze({ id: '~visita', org: '~visita', name: '', email: '', role: 'visita', org_role: '', org_name: '', credits: 0, temporary: 0, visita: true });
/* Lista cerrada: lo que no está aquí pide cuenta */
const ID = '[\\w-]{1,40}', PUEDE = ['state', 'components', 'components/\\d{1,9}', 'catalogo', 'catalogo/[a-z0-9-]{1,64}', 'valores', 'parts', 'parts/' + ID, 'encapsulados', 'piezas/busca', 'foro', 'aportes', 'aportes/' + ID, 'temas/' + ID, 'boards/' + ID + '/(file|comments|autores|parts|datos|averias|saber)', 'docs/' + ID + '(/mini)?', 'planos/' + ID + '/file', 'comments/' + ID + '/foto', 'correcciones/ficha/' + ID, 'correcciones/catalogo/[a-z0-9-]{1,64}'].map(p => new RegExp('^/api/' + p + '$'));
const puede = (m, p) => m === 'GET' && PUEDE.some(re => re.test(p)), KINDS = ['lectura', 'componente', 'version', 'foto'];
/* Segunda barrera: aunque el estado general cambie, de aquí solo sale lo que cualquiera puede ver */
function estado(s) {
  const ids = new Set(), boards = s.boards.filter(b => b.public && !b.confidential && !b.mine && !b.unit).map(b => { const x = Object.assign({}, b); delete x.evidence; ids.add(b.id); return x; });
  return { gratis: s.gratis, visita: true, me: null, team: [], boards, cases: s.cases.filter(c => c.status === 'publicado' && ids.has(c.boardId)), contribs: s.contribs.filter(c => ids.has(c.boardId) && KINDS.includes(c.kind) && !['privado', 'devuelto'].includes(c.status)).map(c => { const p = Object.assign({}, c.payload); delete p.evidence; return Object.assign({}, c, { payload: p, note: '', reviewNote: '' }); }), reports: [], requests: s.requests, feedback: [], sales: [], balance: { ready: 0, held: 0, refunded: 0 }, unlocked: [], units: [], carpetas: [], hilosNuevos: 0, correcciones: 0 };
}
module.exports = { VISITA, puede, estado };
