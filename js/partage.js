// ===== Mes stats : partage du bilan en image (étape 7, style « carte de jeu » ; style Noël automatique en mode Noël) =====
// Rien n'est envoyé : l'image est dessinée dans un canvas, puis téléchargée ou donnée au partage natif de l'appareil.
// Les lignes viennent de lignesBilan() (calcul.js) : par défaut, ni argent investi ou retiré, ni date.
const POLICE_BILAN = "system-ui, 'Segoe UI', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif";
function rectArrondi(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function formaterLigneBilan(l) {
  const argent = v => l.monnaie === "eur" ? eur(v) : usd(v);
  switch (l.cle) {
    case "parcelles": return [tr("Parcelles"), n1(l.valeur)];
    case "badges": return [tr("Bonus de badges") + " (" + n1(l.nb) + ")", "+" + Math.round(l.valeur * 100) + " %"];
    case "multiplicateur": return [tr("Multiplicateur"), "×" + fmt(l.valeur)];
    case "jour": return [tr("Par jour"), usd(l.valeur) + (l.eur !== null && l.eur !== undefined ? " · " + eur(l.eur) : "")];
    case "mois": return [tr("Par mois"), usd(l.valeur) + (l.eur !== null && l.eur !== undefined ? " · " + eur(l.eur) : "")];
    case "investi": return [tr("Investi"), argent(l.valeur)];
    case "retire": return [tr("Retiré"), argent(l.valeur)];
    default: return [tr("Date"), dateFr(l.valeur)];
  }
}
// Texte de l'équivalence rigolote
const texteBilanPizza = l => msgBoost("🍕 Une pizza ({0}) en ≈ {1}", l.monnaie === "eur" ? n1(l.prix) + " €" : "$" + n1(l.prix), duree(l.sec));
function aleatoireBilan(graine) { let s = graine; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function dessinerBilan(canvas, lignes, noel) {
  const W = 900, c = canvas.getContext("2d"), v = k => lignes.find(l => l.cle === k), P = POLICE_BILAN;
  const hero = v("jour") || v("mois"), puces = ["parcelles", "badges", "multiplicateur"].map(v).filter(Boolean);
  const rangees = lignes.filter(l => ["mois", "investi", "retire", "date"].includes(l.cle) && l !== hero), pizza = v("pizza");
  const hH = hero ? 250 : 0, hP = puces.length ? 260 : 0, hR = rangees.length ? 40 + rangees.length * 70 : 0, hZ = pizza ? 120 : 0;
  const haut = noel ? 260 : 150, hCarte = 40 + hH + hP + hR + hZ + 20, H = haut + hCarte + (noel ? 230 : 130);
  canvas.width = W; canvas.height = H;
  const txt = (t, x, y, col, s, al, wt) => { c.fillStyle = col; c.textAlign = al || "left"; c.font = (wt || 700) + " " + s + "px " + P; c.fillText(t, x, y); };
  const ajuste = (t, max, s, wt) => { do { c.font = (wt || 700) + " " + s + "px " + P; s -= 2; } while (c.measureText(t).width > max && s > 16); };
  const alea = aleatoireBilan(noel ? 3 : 7);
  c.textBaseline = "alphabetic";
  // --- fond et décor ---
  const fond = c.createLinearGradient(noel ? 0 : 0, 0, noel ? 0 : W, H);
  if (noel) { fond.addColorStop(0, "#0f2a4a"); fond.addColorStop(1, "#1e6b3a"); } else { fond.addColorStop(0, "#2f9e62"); fond.addColorStop(.6, "#1c8a8f"); fond.addColorStop(1, "#17607f"); }
  c.fillStyle = fond; c.fillRect(0, 0, W, H);
  if (noel) {
    for (let i = 0; i < 70; i++) { c.fillStyle = "rgba(255,255,255," + (.4 + alea() * .6) + ")"; c.beginPath(); c.arc(alea() * W, alea() * H, 1.5 + alea() * 4, 0, 7); c.fill(); }
    c.textAlign = "center"; c.font = "30px " + P;
    for (let i = 0; i < 12; i++) c.fillText("❄️", alea() * W, alea() * H);
    c.strokeStyle = "#333"; c.lineWidth = 4; c.beginPath(); c.moveTo(0, 40);
    for (let x = 0; x <= W; x += 10) c.lineTo(x, 40 + Math.sin(x / 70) * 18);
    c.stroke();
    ["#ff4d4d", "#ffd54a", "#4dd36b", "#4da6ff"].forEach((col, j) => { for (let x = 30 + j * 45; x < W; x += 180) { c.shadowColor = col; c.shadowBlur = 22; c.fillStyle = col; c.beginPath(); c.ellipse(x, 58 + Math.sin(x / 70) * 18, 11, 16, 0, 0, 7); c.fill(); c.shadowBlur = 0; } });
    txt("🎄 " + tr("Mon bilan de Noël") + " 🎅", W / 2, 170, "#fff", 56, "center");
    txt(tr("Ce que le Père Noël des loyers m’a apporté"), W / 2, 215, "#cfe0d0", 28, "center", 500);
  } else {
    for (let i = 0; i < 9; i++) { c.fillStyle = "rgba(255,255,255,.07)"; c.beginPath(); c.arc(alea() * W, alea() * H, 40 + alea() * 120, 0, 7); c.fill(); }
    c.globalAlpha = .55; c.textAlign = "center";
    for (let i = 0; i < 22; i++) { c.font = (26 + alea() * 26) + "px " + P; c.fillText(["🪙", "💵", "🌱"][i % 3], alea() * W, alea() * H); }
    c.globalAlpha = 1;
    rectArrondi(c, 200, 50, 500, 70, 35); c.fillStyle = "rgba(255,255,255,.2)"; c.fill();
    txt(tr("🌍 Calculateur Atlas Earth"), W / 2, 98, "#fff", 34, "center");
  }
  // --- grande carte ---
  rectArrondi(c, 60, haut, 780, hCarte, 50); c.fillStyle = "rgba(248,251,243,.97)"; c.fill();
  let y = haut + 40;
  if (hero) {
    const jour = hero.cle === "jour";
    txt(noel ? tr(jour ? "🎁 Chaque jour, je reçois" : "🎁 Chaque mois, je reçois") : tr("Je gagne"), W / 2, y + 50, noel ? "#c0392b" : "#5d6e64", 36, "center", 600);
    const gros = usd(hero.valeur);
    ajuste(gros, 700, 110); c.fillStyle = noel ? "#1e6b3a" : "#2f9e62"; c.textAlign = "center"; c.fillText(gros, W / 2, y + 160);
    txt(tr(jour ? "par jour" : "par mois") + (hero.eur !== null && hero.eur !== undefined ? "  ·  " + eur(hero.eur) : ""), W / 2, y + 215, noel ? "#6b5d52" : "#1c8a8f", 36, "center", 600);
    y += hH;
  }
  if (puces.length) {
    const info = { parcelles: ["🌍", n1, "Parcelles", "#d3e9d9", "#c0392b"], badges: ["🏅", x => "+" + Math.round(x * 100) + " %", "Badges", "#f3e8c2", "#1e6b3a"], multiplicateur: ["🚀", x => "×" + fmt(x), "Boost", "#d6e4f3", "#b8860b"] };
    const n = puces.length, w = Math.floor((710 - (n - 1) * 25) / n), x0 = 95;
    puces.forEach((l, i) => {
      const [em, f, nom, col, gcol] = info[l.cle], x = x0 + i * (w + 25), val = f(l.valeur), ty = y + 10;
      if (noel) {
        c.fillStyle = gcol; rectArrondi(c, x, ty + 30, w, 200, 18); c.fill();
        c.fillStyle = "#ffd54a"; c.fillRect(x + w / 2 - 15, ty + 30, 30, 200); c.fillRect(x, ty + 110, w, 30);
        c.strokeStyle = "#ffd54a"; c.lineWidth = 8; c.beginPath(); c.arc(x + w / 2, ty + 18, 22, 3.4, 6.1); c.stroke();
        rectArrondi(c, x + 12, ty + 150, w - 24, 70, 14); c.fillStyle = "rgba(255,255,255,.96)"; c.fill();
        txt(tr(nom) + " " + em, x + w / 2, ty + 175, "#555", 22, "center", 600); ajuste(val, w - 40, 36); c.fillStyle = gcol; c.textAlign = "center"; c.fillText(val, x + w / 2, ty + 210);
      } else {
        rectArrondi(c, x, ty, w, 230, 32); c.fillStyle = col; c.fill();
        txt(em, x + w / 2, ty + 85, "#000", 54, "center");
        ajuste(val, w - 30, 50); c.fillStyle = "#1f2d26"; c.textAlign = "center"; c.fillText(val, x + w / 2, ty + 155);
        txt(tr(nom), x + w / 2, ty + 205, "#5d6e64", 28, "center", 500);
      }
    });
    y += hP;
  }
  if (rangees.length) {
    rectArrondi(c, 95, y, 710, hR - 10, 32); c.fillStyle = noel ? "#f5e2dd" : "#deeee2"; c.fill();
    rangees.forEach((l, i) => {
      const [label, valeur] = formaterLigneBilan(l), ry = y + 62 + i * 70;
      txt(label, 130, ry, "#5d6e64", 30, "left", 500);
      ajuste(valeur, 440, 38); c.fillStyle = noel ? "#c0392b" : "#2f9e62"; c.textAlign = "right"; c.fillText(valeur, 770, ry);
    });
    y += hR;
  }
  if (pizza) {
    rectArrondi(c, 95, y + 10, 710, 90, 30); c.fillStyle = "#fff2c2"; c.fill();
    const t = texteBilanPizza(pizza);
    ajuste(t, 660, 34, 600); c.fillStyle = "#6b4a00"; c.textAlign = "center"; c.fillText(t, W / 2, y + 68);
  }
  if (noel) txt(tr("Joyeux Noël ! 🎄"), W / 2, haut + hCarte + 95, "#ffd54a", 54, "center");
  txt("⚠️ " + tr("Non officiel · non affilié à Atlas Reality"), W / 2, H - (noel ? 50 : 55), "#fff", 28, "center", 600);
}
function initPartage() {
  const carte = document.createElement("div");
  carte.className = "carte"; carte.id = "partage";
  const cases = [["badges", "Bonus de badges", true], ["multiplicateur", "Multiplicateur de boost", true], ["jour", "Revenu par jour", true], ["mois", "Revenu par mois", true],
    ["pizza", "Comparaison rigolote (une pizza)", true], ["investi", "Argent investi", false], ["retire", "Argent retiré", false], ["date", "Date du bilan", false]];
  carte.innerHTML = "<h2>" + tr("🖼️ Mon bilan en image") + "</h2>" +
    "<p><button type='button' id='partage-ouvrir' aria-expanded='false' aria-controls='partage-panneau'>" + tr("📤 Partager mon bilan") + "</button></p>" +
    "<div id='partage-panneau' hidden><p class='gris'>" + tr("Choisis ce qui apparaît sur l’image. Par défaut, ni l’argent investi ou retiré, ni la date n’y figurent.") + "</p>" +
    "<div class='cases'>" + cases.map(x => "<label><input type='checkbox' id='p-" + x[0] + "'" + (x[2] ? " checked" : "") + "> " + tr(x[1]) + "</label>").join("") + "</div>" +
    "<canvas id='partage-canvas' role='img' aria-label='" + tr("Aperçu de ton bilan") + "'></canvas>" +
    "<p><button type='button' id='partage-dl'>" + tr("⬇️ Télécharger l’image") + "</button> <button type='button' id='partage-share' hidden>" + tr("📲 Partager") + "</button></p></div>";
  $("#resume").insertAdjacentElement("afterend", carte);
  const canvas = $("#partage-canvas");
  const ouvert = () => !$("#partage-panneau").hidden;
  const dessiner = () => {
    const o = {};
    for (const x of cases) o[x[0]] = $("#p-" + x[0]).checked;
    dessinerBilan(canvas, lignesBilan(etat, o), !!etat.noel);       // style Noël automatique quand le mode Noël est activé
  };
  const blob = () => new Promise(r => canvas.toBlob(r, "image/png"));
  $("#partage-ouvrir").addEventListener("click", () => {
    const ouvrir = !ouvert();
    $("#partage-panneau").hidden = !ouvrir; $("#partage-ouvrir").setAttribute("aria-expanded", ouvrir ? "true" : "false");
    if (ouvrir) dessiner();
  });
  carte.addEventListener("change", e => { if (e.target.matches(".cases input")) dessiner(); });
  document.addEventListener("input", () => { if (ouvert()) dessiner(); });
  document.addEventListener("click", e => { if (ouvert() && e.target.closest("#btn-noel")) dessiner(); });   // après le gestionnaire du bouton Noël : etat.noel est à jour
  $("#partage-dl").addEventListener("click", async () => { const b = await blob(); if (b) { telecharger("bilan-atlas-earth.png", b); marquerDrapeau("bilan"); } });
  try {
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [new File([""], "a.png", { type: "image/png" })] })) {
      const bt = $("#partage-share");
      bt.hidden = false;
      bt.addEventListener("click", async () => {
        const b = await blob();
        if (!b) return;
        try { await navigator.share({ files: [new File([b], "bilan-atlas-earth.png", { type: "image/png" })], title: tr("Mon bilan Atlas Earth") }); marquerDrapeau("bilan"); } catch (e) {}   // annulation : rien à faire
      });
    }
  } catch (e) {}
}
