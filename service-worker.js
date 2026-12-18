// ===== Service worker du Calculateur Atlas Earth =====
// Rôle : rendre le site utilisable hors ligne, sans jamais l'empêcher de se mettre à jour.
//  - Stratégie « réseau d'abord » pour tout (HTML, JS, CSS…) : on va toujours chercher la version en ligne (sans passer par le cache HTTP de GitHub Pages),
//    et on ne sert la copie du cache que si le réseau est coupé ou ne répond pas à temps.
//  - Le nom du cache contient la version du site : à chaque nouvelle version, l'ancien cache est supprimé à l'activation.
//  - Hébergement dans un sous-dossier de github.io : tous les chemins sont relatifs, le périmètre (scope) est le dossier du site, et le service worker
//    n'intercepte rien en dehors (autres projets du même domaine, API de taux de change). Le cache d'un domaine est partagé entre tous ses projets :
//    on ne supprime donc QUE les caches qui commencent par PREFIXE.
// Ne change pas VERSION à la main : « node tools/version.js X.Y » met à jour ce fichier avec le reste du site (version et liste des fichiers).
const VERSION = "5.7";
const PREFIXE = "calculateur-atlas-earth-";
const CACHE = PREFIXE + VERSION;
const DELAI_RESEAU_MS = 6000;            // réseau trop lent : on sert la copie du cache (si on en a une)
const FICHIERS = [
// LISTE-DEBUT (générée par tools/version.js : ne pas modifier à la main)
  "./",
  "achat.html",
  "badges.html",
  "boost-video.html",
  "compte.html",
  "euros.html",
  "evolution.html",
  "faq.html",
  "index.html",
  "infos.html",
  "objectif.html",
  "revenus.html",
  "succes.html",
  "manifest.webmanifest",
  "css/style.css",
  "js/app.js",
  "js/bord.js",
  "js/calcul.js",
  "js/data.js",
  "js/faq.js",
  "js/langue.js",
  "js/partage.js",
  "js/succes.js",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/icon.svg",
// LISTE-FIN
];

const adresse = f => new URL(f, self.registration.scope).href;

self.addEventListener("install", e => {
  e.waitUntil(precharger().then(() => self.skipWaiting()));
});
async function precharger() {
  const cache = await caches.open(CACHE);
  await Promise.all(FICHIERS.map(async f => {
    try {
      const rep = await fetch(adresse(f), { cache: "reload" });     // « reload » : jamais la copie du cache HTTP
      if (rep.ok) await cache.put(adresse(f), rep);
    } catch (err) { /* un fichier manquant n'empêche pas l'installation */ }
  }));
}

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const noms = await caches.keys();
    await Promise.all(noms.filter(n => n.startsWith(PREFIXE) && n !== CACHE).map(n => caches.delete(n)));   // seulement les caches de CE site
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  if (!req.url.startsWith(self.registration.scope)) return;          // autre origine (API de taux) ou autre projet du même domaine : on ne touche à rien
  e.respondWith(reseauDAbord(e));
});

async function reseauDAbord(e) {
  const req = e.request, cache = await caches.open(CACHE);
  const copie = async () => {
    const c = await cache.match(req, { ignoreSearch: true });        // « ?v=… » ignoré : le cache est déjà propre à la version
    if (c) return c;
    if (req.mode === "navigate" && req.url.endsWith("/")) return cache.match(adresse("index.html"));
    return undefined;
  };
  const reseau = fetch(req, { cache: "no-cache" }).then(rep => {
    if (rep && rep.ok) cache.put(req, rep.clone()).catch(() => {});
    return rep;
  });
  e.waitUntil(reseau.then(() => {}, () => {}));                      // laisse finir la mise en cache même si on a répondu avant
  const enCache = await copie();
  if (!enCache) return reseau.catch(() => new Response("Hors ligne : cette page n’est pas encore en mémoire.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }));
  const delai = new Promise(res => setTimeout(() => res(enCache), DELAI_RESEAU_MS));
  return Promise.race([reseau, delai]).catch(() => enCache);
}
