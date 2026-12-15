const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { setImmediate: procesar } = require('node:timers/promises');

const codigo = fs.readFileSync(path.join(__dirname, '../assets/recorrido.js'), 'utf8');
const cliente = codigo.slice(codigo.indexOf('function connectReviews('), codigo.indexOf('function reviewCard('));
const url = 'https://script.google.com/macros/s/prueba_1-web/exec';
const intervalo = 15 * 60 * 1000;
const opinion = n => ({author: 'Cliente ' + n, text: 'Texto ' + n, rating: n % 2 ? 4 : 5});

// Solo se ejecuta la conexión real. El reloj, el documento y la red son locales a la prueba.
function simular(t, reviewsUrl, ...respuestas) {
  t.mock.timers.enable({apis: ['Date', 'setTimeout']});
  const seccion = {dataset: {reviewsUrl}};
  const consultas = [], vistas = [];
  const documento = {hidden: false, addEventListener(evento, fn) { this[evento] = fn; }};
  let observador;
  const conectar = vm.runInNewContext(cliente + '\nconnectReviews', {
    document: documento, Date, setTimeout, clearTimeout, AbortController,
    IntersectionObserver: class {
      constructor(fn, opciones) { this.fn = fn; this.opciones = opciones; }
      observe(elemento) { assert.equal(elemento, seccion); observador = this; }
    },
    async fetch(destino, opciones) {
      consultas.push({destino, opciones});
      const respuesta = respuestas.shift();
      if (respuesta instanceof Error) throw respuesta;
      return {ok: !!respuesta, json: async () => respuesta};
    }
  });
  conectar(seccion, items => vistas.push(Array.from(items)));
  return {
    consultas, vistas, observador, documento,
    async cerca(valor) { observador.fn([{isIntersecting: valor}]); await procesar(); },
    async avanzar(ms) { t.mock.timers.tick(ms); await procesar(); }
  };
}

test('Sin URL válida se conserva el contenido editorial y no se programa ninguna consulta', t => {
  for (const destino of [undefined, '', 'http://script.google.com/macros/s/x/exec', url + '?x=1', 'https://ejemplo.invalid/exec']) {
    const s = simular(t, destino);
    assert.equal(s.observador, undefined);
    assert.equal(s.documento.visibilitychange, undefined);
    assert.deepEqual(s.vistas, []);
    assert.deepEqual(s.consultas, []);
    t.mock.timers.reset();
  }
});

test('Consulta al acercarse, sin credenciales, referente ni caché, y conserva las primeras 12 opiniones válidas en orden', async t => {
  const validas = Array.from({length: 14}, (_, i) => opinion(14 - i));
  const invalidas = [null, {rating: 5}, ...[{rating: 3}, {rating: 6}, {rating: '5'}, {author: ' '},
    {author: 1}, {text: '\n'}, {text: {}}].map(cambio => ({...opinion(0), ...cambio}))];
  const s = simular(t, url, {reviews: [validas[0], ...invalidas, ...validas.slice(1)]});
  assert.equal(s.observador.opciones.rootMargin, '850px 0px');
  await s.cerca(false);
  assert.equal(s.consultas.length, 0);
  await s.cerca(true);
  assert.equal(s.consultas.length, 1);
  const {destino, opciones} = s.consultas[0];
  assert.equal(destino, url);
  assert.equal(opciones.credentials, 'omit');
  assert.equal(opciones.referrerPolicy, 'no-referrer');
  assert.equal(opciones.cache, 'no-store');
  assert.deepEqual(s.vistas, [[], validas.slice(0, 12)]);
});

test('Actualiza a los 15 minutos, retira los datos ante un error y reintenta al minuto', async t => {
  const s = simular(t, url, {reviews: [opinion(1)]}, {reviews: [opinion(2)]},
    new Error('Sin conexión'), {reviews: [opinion(3)]}, {reviews: 'inválido'});
  await s.cerca(true);
  await s.avanzar(intervalo - 1);
  assert.equal(s.consultas.length, 1);
  await s.avanzar(1);
  assert.deepEqual(s.vistas.at(-1), [opinion(2)]);
  await s.avanzar(intervalo);
  assert.deepEqual(s.vistas.at(-1), []);
  await s.avanzar(60000);
  assert.deepEqual(s.vistas.at(-1), [opinion(3)]);
  await s.avanzar(intervalo);
  assert.deepEqual(s.vistas.at(-1), []);
});

test('Pausa las consultas fuera de pantalla o con la pestaña oculta y evita repintar datos idénticos', async t => {
  const s = simular(t, url, {reviews: [opinion(1)]}, {reviews: [opinion(1)]});
  await s.cerca(true);
  await s.cerca(false);
  await s.avanzar(intervalo);
  assert.equal(s.consultas.length, 1);
  s.documento.hidden = true;
  await s.cerca(true);
  assert.equal(s.consultas.length, 1);
  s.documento.hidden = false;
  await s.documento.visibilitychange();
  assert.equal(s.consultas.length, 2);
  assert.deepEqual(s.vistas, [[], [opinion(1)]]);
});
