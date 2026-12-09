import { FieldValue } from 'firebase-admin/firestore';

const isStamp = v => v === FieldValue.serverTimestamp() || (v && v.constructor && v.constructor.name === 'ServerTimestampTransform');
const clean = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, isStamp(v) ? Date.now() : v]));

export function createFakeDb() {
  const store = new Map();
  const snapOf = path => ({ id: path.split('/').pop(), exists: store.has(path), data: () => (store.has(path) ? { ...store.get(path) } : undefined), ref: docRef(path) });
  function docRef(path) {
    return {
      path, id: path.split('/').pop(),
      get: async () => snapOf(path),
      set: async (d, o) => apply('set', path, d, o),
      update: async d => apply('update', path, d),
      delete: async () => store.delete(path),
      collection: name => colRef(`${path}/${name}`)
    };
  }
  function apply(kind, path, data, opts) {
    const next = clean(data);
    if (kind === 'update') {
      if (!store.has(path)) throw new Error(`update of missing doc ${path}`);
      store.set(path, { ...store.get(path), ...next });
    } else if (opts && opts.merge) store.set(path, { ...(store.get(path) || {}), ...next });
    else store.set(path, next);
  }
  let seq = 0;
  function colRef(path, filters = []) {
    const run = () => [...store.keys()]
      .filter(k => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes('/'))
      .map(snapOf)
      .filter(s => filters.every(f => f(s)));
    const q = {
      doc: id => docRef(`${path}/${id || `auto${++seq}`}`),
      where: (field, op, value) => colRef(path, [...filters, s => {
        const v = field === '__name__' || (field && field.constructor && field.constructor.name === 'FieldPath') ? s.id : s.data()[field];
        return op === '==' ? v === value : op === '>=' ? v >= value : op === '<' ? v < value : op === '<=' ? v <= value : false;
      }]),
      orderBy: () => q, limit: () => q, offset: () => q,
      get: async () => { const docs = run(); return { docs, empty: !docs.length, size: docs.length, forEach: f => docs.forEach(f) }; }
    };
    return q;
  }
  return {
    store,
    doc: docRef,
    collection: p => colRef(p),
    getAll: async (...refs) => refs.map(r => snapOf(r.path)),
    async runTransaction(fn) {
      const writes = [];
      const tx = {
        get: async target => (target.path && !target.where ? snapOf(target.path) : target.get()),
        set: (ref, d, o) => writes.push(() => apply('set', ref.path, d, o)),
        update: (ref, d) => writes.push(() => apply('update', ref.path, d)),
        delete: ref => writes.push(() => store.delete(ref.path))
      };
      const out = await fn(tx);
      writes.forEach(w => w());
      return out;
    }
  };
}