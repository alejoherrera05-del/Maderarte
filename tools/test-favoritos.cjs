const test = require('node:test');
const assert = require('node:assert/strict');
const { createFavorites } = require('../assets/favoritos.js');

const key = 'maderarte_favs';
function storageWith(value = null) {
  const data = new Map([[key, value]]);
  return {
    getItem(name) { return data.get(name) ?? null; },
    setItem(name, entry) { data.set(name, String(entry)); }
  };
}

test('Los IDs numéricos y de texto identifican el mismo favorito al recargar', () => {
  const storage = storageWith('[11]');
  const favorites = createFavorites(storage);
  assert.equal(favorites.has('11'), true);
  assert.equal(favorites.toggle(22), true);
  assert.equal(favorites.has('22'), true);
  assert.equal(favorites.size, 2);
  assert.equal(favorites.persistent, true);
  assert.deepEqual(JSON.parse(storage.getItem(key)).sort(), ['11', '22']);

  const reloaded = createFavorites(storage);
  assert.equal(reloaded.has(22), true);
  assert.equal(reloaded.toggle('22'), false);
  assert.equal(reloaded.has(22), false);
  assert.equal(reloaded.size, 1);
  assert.deepEqual(JSON.parse(storage.getItem(key)), ['11']);
});

test('Los datos dañados o con formato incorrecto no impiden guardar', () => {
  for (const raw of ['[', 'null', '{"id":11}']) {
    const favorites = createFavorites(storageWith(raw));
    assert.equal(favorites.size, 0);
    assert.equal(favorites.toggle(11), true);
    assert.equal(favorites.has('11'), true);
  }
});

test('Con el almacenamiento bloqueado se puede guardar y quitar en memoria', () => {
  const blocked = () => { throw new Error('Acceso bloqueado'); };
  const favorites = createFavorites({ getItem: blocked, setItem: blocked });
  assert.equal(favorites.size, 0);
  assert.equal(favorites.toggle('11'), true);
  assert.equal(favorites.persistent, false);
  assert.equal(favorites.has(11), true);
  assert.equal(favorites.toggle(11), false);
  assert.equal(favorites.size, 0);
});

test('Si falla la escritura se conservan la selección previa y los cambios de la sesión', () => {
  const storage = storageWith('["11"]');
  storage.setItem = () => { throw new Error('Sin espacio'); };
  const favorites = createFavorites(storage);
  assert.equal(favorites.toggle(22), true);
  assert.equal(favorites.persistent, false);
  assert.equal(favorites.has(11), true);
  assert.equal(favorites.has(22), true);
  assert.equal(storage.getItem(key), '["11"]');
});
