// Change le numéro de version partout d'un coup : VERSION dans js/data.js et les ?v= des .css/.js dans les pages HTML.
// Usage : node tools/version.js 5.3.0
const fs = require("fs"), path = require("path");
const racine = path.join(__dirname, "..");
const v = process.argv[2];
if (!v || !/^\d+(\.\d+){1,2}$/.test(v)) {
  console.error("Usage : node tools/version.js 5.3.0");
  process.exit(1);
}

// 1) VERSION dans js/data.js
const fData = path.join(racine, "js", "data.js");
let data = fs.readFileSync(fData, "utf8");
if (!/const VERSION = "[^"]*";/.test(data)) { console.error("VERSION introuvable dans js/data.js"); process.exit(1); }
data = data.replace(/const VERSION = "[^"]*";/, () => 'const VERSION = "' + v + '";');
fs.writeFileSync(fData, data);

// 2) ?v= sur les liens css/ et js/ de chaque page HTML (ajouté s'il manque, remplacé sinon)
let total = 0;
for (const nom of fs.readdirSync(racine).filter(n => n.endsWith(".html"))) {
  const f = path.join(racine, nom);
  const html = fs.readFileSync(f, "utf8");
  const neuf = html.replace(/((?:href|src)="(?:css|js)\/[\w.-]+\.(?:css|js))(?:\?v=[^"]*)?"/g, (m, base) => { total++; return base + "?v=" + v + '"'; });
  if (neuf !== html) fs.writeFileSync(f, neuf);
}
console.log("Version " + v + " : data.js mis à jour, " + total + " lien(s) css/js dans les pages HTML.");
