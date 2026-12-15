// El catálogo y la ficha comparten los mismos identificadores.
(function(root){
  const key = "maderarte_favs";
  function createFavorites(storage){
    const ids = new Set();
    let persistent = false;
    try {
      if(storage === undefined) storage = root.localStorage;
      const raw = storage.getItem(key);
      persistent = true;
      const saved = JSON.parse(raw || "[]");
      if(Array.isArray(saved)){
        for(const id of saved){
          if((typeof id === "string" || typeof id === "number") && String(id).trim()) ids.add(String(id));
        }
      }
    } catch {
      // Un registro dañado no debe impedir la carga del catálogo.
    }
    return {
      get size(){ return ids.size; },
      get persistent(){ return persistent; },
      has(id){ return ids.has(String(id)); },
      toggle(id){
        id = String(id);
        if(ids.has(id)) ids.delete(id);
        else ids.add(id);
        try {
          storage.setItem(key, JSON.stringify([...ids]));
          persistent = true;
        } catch {
          // Con el almacenamiento bloqueado, la selección vive en esta página.
          persistent = false;
        }
        return ids.has(id);
      }
    };
  }
  if(typeof module === "object" && module.exports) module.exports = {createFavorites};
  else root.MaderarteFavorites = {createFavorites};
})(globalThis);
