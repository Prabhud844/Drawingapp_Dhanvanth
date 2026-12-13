/* Crash-resistant local storage for DoodleCoach.
 * IndexedDB stores compressed photo Blobs. localStorage mirrors only tiny settings/progress.
 * Writes are guarded by photo-count + byte caps; quota errors evict oldest art and retry once.
 * If IndexedDB is unavailable the app remains usable in a small, clearly-labelled memory mode.
 */
var Store = (function () {
  var DB_NAME = "doodlecoach", DB_VER = 2, SCHEMA = 2;
  var MAX_PHOTOS = 120, MAX_ART_BYTES = 20 * 1024 * 1024;
  var MAX_MEMORY_PHOTOS = 8, MIN_FREE = 12 * 1024 * 1024;
  var db = null, mode = "init", mem = { kv: {}, art: {} }, lsOk = false;
  var persisted = null;

  try { localStorage.setItem("dc_t", "1"); localStorage.removeItem("dc_t"); lsOk = true; } catch (e) { lsOk = false; }

  function open(cb) {
    var done = false;
    function finish(m) {
      if (done) return false;
      done = true; mode = m; cb(null, m); return true;
    }
    var timer = setTimeout(function () { finish("memory"); }, 5000);
    try {
      if (!window.indexedDB) { clearTimeout(timer); finish("memory"); return; }
      var req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = function () {
        var d = req.result;
        if (!d.objectStoreNames.contains("kv")) d.createObjectStore("kv");
        var art;
        if (!d.objectStoreNames.contains("art")) art = d.createObjectStore("art", { keyPath: "id" });
        else art = req.transaction.objectStore("art");
        if (!art.indexNames.contains("ts")) art.createIndex("ts", "ts");
      };
      req.onsuccess = function () {
        clearTimeout(timer);
        if (done) { try { req.result.close(); } catch (e) { } return; }
        db = req.result;
        db.onversionchange = function () { try { db.close(); } catch (e) { } db = null; mode = "memory"; };
        mode = "idb"; // set before migrate so migration reads/writes IndexedDB, not fallback storage
        try {
          if (navigator.storage && navigator.storage.persist) {
            navigator.storage.persist().then(function (v) { persisted = !!v; }, function () { persisted = false; });
          }
        } catch (e) { persisted = false; }
        migrate(function () { finish("idb"); });
      };
      req.onerror = function () { clearTimeout(timer); finish("memory"); };
      req.onblocked = function () { clearTimeout(timer); finish("memory"); };
    } catch (e) { clearTimeout(timer); finish("memory"); }
  }

  function migrate(cb) {
    get("schema", function (e, v) {
      v = Number(v || 0);
      // Schema 2 adds byte-aware pruning. Existing records remain readable; bytes are derived if absent.
      if (v < SCHEMA) put("schema", SCHEMA, function () { cb(); });
      else cb();
    });
  }

  function tx(store, rw, fn, cb) {
    cb = cb || function () { };
    if (mode !== "idb" || !db) return cb(new Error("no-db"));
    var finished = false;
    function done(e, value) { if (finished) return; finished = true; cb(e || null, value); }
    try {
      var t = db.transaction(store, rw ? "readwrite" : "readonly"), result;
      t.oncomplete = function () { done(null, result); };
      t.onerror = function () { done(t.error || new Error("transaction")); };
      t.onabort = function () { done(t.error || new Error("aborted")); };
      fn(t.objectStore(store), function (r) { result = r; });
    } catch (e) { done(e); }
  }

  function get(key, cb) {
    cb = cb || function () { };
    if (mode !== "idb") return cb(null, mem.kv[key] === undefined ? lsGet(key) : mem.kv[key]);
    tx("kv", false, function (s, set) {
      var r = s.get(key); r.onsuccess = function () { set(r.result); };
    }, function (e, v) { if (e || v === undefined) v = lsGet(key); cb(null, v); });
  }

  function put(key, val, cb) {
    cb = cb || function () { };
    mem.kv[key] = val;
    if (key === "progress" || key === "settings") lsSet(key, val);
    if (mode !== "idb") return cb(null);
    tx("kv", true, function (s) { s.put(val, key); }, function (e) { cb(e || null); });
  }

  function lsGet(key) {
    if (!lsOk) return undefined;
    try { var v = localStorage.getItem("dc_" + key); return v ? JSON.parse(v) : undefined; } catch (e) { return undefined; }
  }
  function lsSet(key, val) { if (!lsOk) return; try { localStorage.setItem("dc_" + key, JSON.stringify(val)); } catch (e) { } }

  function freeSpace(cb) {
    var device = -1, origin = -1, pending = 0, called = false;
    function finish() {
      if (called || pending) return;
      called = true;
      var known = [device, origin].filter(function (x) { return x >= 0; });
      cb(known.length ? Math.min.apply(Math, known) : -1);
    }
    try { if (window.DC && DC.freeBytes) device = Number(DC.freeBytes()); } catch (e) { }
    if (!(device >= 0)) device = -1;
    try {
      if (navigator.storage && navigator.storage.estimate) {
        var estimate = navigator.storage.estimate();
        if (estimate && typeof estimate.then === "function") {
          pending++;
          estimate.then(function (est) {
            if (est && est.quota > 0) origin = Math.max(0, est.quota - (est.usage || 0));
          }, function () { }).then(function () { pending--; finish(); });
        }
      }
    } catch (e) { }
    finish();
  }

  function recBytes(r) {
    if (r && r.bytes > 0) return r.bytes;
    if (r && r.blob && r.blob.size) return r.blob.size;
    if (r && r.data) return Math.floor(r.data.length * 0.75);
    return 0;
  }
  function values(o) { return Object.keys(o).map(function (k) { return o[k]; }); }
  function byTsDesc(a, b) { return (b.ts || 0) - (a.ts || 0); }

  function allArt(cb) {
    cb = cb || function () { };
    if (mode !== "idb") return cb(null, values(mem.art).sort(byTsDesc));
    tx("art", false, function (s, set) {
      var r = s.getAll(); r.onsuccess = function () { set(r.result || []); };
    }, function (e, v) { cb(e, (v || []).sort(byTsDesc)); });
  }

  function delArt(id, cb) {
    cb = cb || function () { };
    delete mem.art[id];
    if (mode !== "idb") return cb(null);
    tx("art", true, function (s) { s.delete(id); }, function (e) { cb(e || null); });
  }

  /* Newest-first list: retain newest records while enforcing both limits. */
  function enforceCap(cb) {
    allArt(function (e, list) {
      if (e) return cb && cb(e);
      var total = 0, keep = 0, remove = [];
      list.forEach(function (r) {
        var b = recBytes(r);
        if (keep < MAX_PHOTOS && total + b <= MAX_ART_BYTES) { total += b; keep++; }
        else remove.push(r.id);
      });
      if (mode === "memory" && keep > MAX_MEMORY_PHOTOS) remove = remove.concat(list.slice(MAX_MEMORY_PHOTOS).map(function (r) { return r.id; }));
      if (!remove.length) return cb && cb(null);
      var i = 0;
      (function next() {
        if (i >= remove.length) return cb && cb(null);
        delArt(remove[i++], function () { next(); });
      })();
    });
  }

  function pruneOldest(maxDelete, cb) {
    allArt(function (e, list) {
      if (e || !list.length) return cb(e || new Error("full"));
      var ids = list.slice(-Math.max(1, maxDelete)).map(function (r) { return r.id; }), i = 0;
      (function next() {
        if (i >= ids.length) return cb(null);
        delArt(ids[i++], function (err) { if (err) return cb(err); next(); });
      })();
    });
  }

  function isQuotaError(e) {
    var n = e && (e.name || e.message) || "";
    return /quota|storage|disk.?full|exceed/i.test(String(n));
  }
  function isCloneError(e) { return !!(e && /DataCloneError|could not be cloned/i.test(String(e.name || e.message || e))); }

  function addArt(rec, cb) {
    cb = cb || function () { };
    if (!rec || !rec.id) return cb(new Error("invalid"));
    rec.bytes = recBytes(rec);
    if (mode !== "idb") {
      mem.art[rec.id] = rec;
      return enforceCap(function () { cb(null, "memory"); });
    }
    function write(record, retry) {
      tx("art", true, function (s) { s.put(record); }, function (e) {
        if (!e) return enforceCap(function (capErr) { cb(capErr || null, "idb"); });
        if (isQuotaError(e) && retry > 0) {
          return pruneOldest(10, function (pruneErr) {
            if (pruneErr) return cb(e);
            write(record, retry - 1);
          });
        }
        if (isCloneError(e) && record.blob && !record.data) {
          return blobToDataURL(record.blob, function (err, url) {
            if (err) return cb(e);
            var copy = {}; Object.keys(record).forEach(function (k) { copy[k] = record[k]; });
            delete copy.blob; copy.data = url; copy.bytes = Math.floor(url.length * 0.75);
            write(copy, retry);
          });
        }
        cb(e);
      });
    }
    freeSpace(function (free) {
      if (free >= 0 && free < MIN_FREE) return cb(new Error("full"));
      write(rec, 1);
    });
  }

  function artUrl(rec) {
    try { if (rec.blob) return URL.createObjectURL(rec.blob); } catch (e) { }
    return rec.data || "";
  }

  function clearAll(cb) {
    cb = cb || function () { };
    mem = { kv: {}, art: {} };
    if (lsOk) {
      try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf("dc_") === 0) localStorage.removeItem(k); }); } catch (e) { }
    }
    if (mode !== "idb") return cb(null);
    tx("kv", true, function (s) { s.clear(); }, function (e) {
      if (e) return cb(e);
      tx("art", true, function (s) { s.clear(); }, function (e2) { cb(e2 || null); });
    });
  }

  function stats(cb) {
    allArt(function (e, list) {
      list = list || [];
      var bytes = 0; list.forEach(function (r) { bytes += recBytes(r); });
      freeSpace(function (free) {
        cb({ mode: mode, photos: list.length, bytes: bytes, free: free, cap: MAX_PHOTOS, maxBytes: MAX_ART_BYTES, persisted: persisted, localStorage: lsOk });
      });
    });
  }

  function blobToDataURL(blob, cb) {
    try {
      var fr = new FileReader();
      fr.onload = function () { cb(null, fr.result); };
      fr.onerror = function () { cb(fr.error || new Error("read")); };
      fr.readAsDataURL(blob);
    } catch (e) { cb(e); }
  }
  function dataURLToBlob(url) {
    var parts = String(url).split(",");
    if (parts.length < 2) throw new Error("invalid data URL");
    var mime = (parts[0].match(/:(.*?);/) || [])[1] || "image/jpeg";
    var bin = atob(parts[1]), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  function compressImage(file, maxEdge, quality, cb) {
    var url;
    try { url = URL.createObjectURL(file); } catch (e) { return cb(e); }
    var img = new Image(), finished = false;
    function fail(e) {
      if (finished) return; finished = true;
      try { URL.revokeObjectURL(url); } catch (x) { }
      cb(e || new Error("decode"));
    }
    img.onload = function () {
      if (finished) return;
      try {
        var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        if (!w || !h) return fail(new Error("empty image"));
        var k = Math.min(1, maxEdge / Math.max(w, h));
        var c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        var g = c.getContext("2d");
        if (!g) return fail(new Error("canvas unavailable"));
        g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        try { URL.revokeObjectURL(url); } catch (e) { }
        var done = function (blob) {
          if (finished) return; finished = true;
          cb(blob ? null : new Error("encode"), blob ? { blob: blob, canvas: c, w: c.width, h: c.height } : null);
        };
        if (c.toBlob) c.toBlob(done, "image/jpeg", quality);
        else done(dataURLToBlob(c.toDataURL("image/jpeg", quality)));
      } catch (e) { fail(e); }
    };
    img.onerror = function () { fail(new Error("decode")); };
    img.src = url;
  }

  return {
    open: open, get: get, put: put, addArt: addArt, allArt: allArt, delArt: delArt, artUrl: artUrl,
    clearAll: clearAll, stats: stats, compressImage: compressImage, blobToDataURL: blobToDataURL,
    dataURLToBlob: dataURLToBlob, mode: function () { return mode; },
    limits: function () { return { photos: MAX_PHOTOS, bytes: MAX_ART_BYTES, memoryPhotos: MAX_MEMORY_PHOTOS }; }
  };
})();
