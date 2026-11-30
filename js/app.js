/* =========================================================
   BESSCharger GmbH – Demo-Website
   1 Merker „JavaScript läuft“   2 Handy-Menü   3 Aktiver Menüpunkt
   4 Einblenden   5 Hilfen (Speicher-Regel, Warenkorb-Speicher)
   6 Meldungen   7 Warenkorb-Zähler   8 Produktseite und Shop-Kacheln
   9 Warenkorb-Seite   10 Anfrage (Kasse)   11 Kontaktformular
   Demo: keine Preise, keine Zahlung, es wird nichts gesendet. Keine Bibliotheken.
   ========================================================= */
"use strict";

/* 1. Merker: Die CSS blendet das Handy-Menü nur ein, wenn JavaScript läuft. */
document.documentElement.classList.add("js");

/* Basis-Pfad der Website (wichtig für Seiten im Unterordner produkte/) */
const BASIS = ((document.currentScript && document.currentScript.src) || "").replace(/js\/app\.js(\?.*)?$/, "");

/* 2. Handy-Menü ------------------------------------------- */
(function () {
  const knopf = document.querySelector(".nav-knopf");
  const nav = knopf && document.getElementById(knopf.getAttribute("aria-controls"));
  if (!knopf || !nav) return;

  function setzeMenue(offen) {
    nav.classList.toggle("offen", offen);
    knopf.setAttribute("aria-expanded", String(offen));
  }
  // Klick, Enter und Leertaste: ein <button> löst bei allen dreien „click“ aus
  knopf.addEventListener("click", () => setzeMenue(knopf.getAttribute("aria-expanded") !== "true"));
  // Esc schließt das Menü und setzt den Fokus zurück auf den Knopf
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && knopf.getAttribute("aria-expanded") === "true") {
      setzeMenue(false);
      knopf.focus();
    }
  });
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) setzeMenue(false); });
  // Beim Wechsel auf Tablet/Desktop zurücksetzen (Grenze wie in der CSS: 820px)
  window.matchMedia("(min-width: 821px)").addEventListener("change", (e) => { if (e.matches) setzeMenue(false); });
})();

/* 3. Aktiven Menüpunkt für Screenreader markieren (aria-current) */
(function () {
  const ohneIndex = (p) => p.replace(/\/index\.html$/, "/");
  const hier = ohneIndex(location.pathname);
  document.querySelectorAll(".hauptnav a, .korb-link").forEach((a) => {
    const ziel = new URL(a.getAttribute("href"), location.href);
    if (!ziel.hash && ohneIndex(ziel.pathname) === hier) a.setAttribute("aria-current", "page");
  });
})();

/* 4. Sanftes Einblenden beim Scrollen ----------------------- */
(function () {
  const elemente = document.querySelectorAll("[data-reveal]");
  if (!("IntersectionObserver" in window) || !elemente.length) return;
  const beobachter = new IntersectionObserver((eintraege) => {
    eintraege.forEach((eintrag) => {
      if (eintrag.isIntersecting) {
        eintrag.target.classList.add("sichtbar");
        beobachter.unobserve(eintrag.target);
      }
    });
  }, { rootMargin: "0px 0px -10% 0px", threshold: 0.1 });
  elemente.forEach((el) => { el.classList.add("reveal"); beobachter.observe(el); });
})();

/* Aufklapper öffnen, wenn ein Link direkt darauf zeigt (z. B. faq.html#angebot) */
function ankerOeffnen() {
  const ziel = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (ziel && ziel.tagName === "DETAILS") ziel.open = true;
}
ankerOeffnen();
window.addEventListener("hashchange", ankerOeffnen);

/* 5. Hilfen ------------------------------------------------ */
const MAX_MENGE = 10;                 // höchstens 10 Ladesäulen je Position
const SPEICHER = "bc-warenkorb";      // Name im sessionStorage
const ARTEN = ["einzel-speicher", "doppel-speicher", "einzel", "doppel"];

/* Speicher-Regel (Demo):
   Einzel-Säulen mit Speicher: je 2 Säulen ein 125-kWh-Kabinett, eine übrige Säule ein 60-kWh-Kabinett.
   Doppel-Säulen mit Speicher: je Säule ein 125-kWh-Kabinett. Ohne Speicher: 0 kWh. */
function kabinette(art, n) {
  if (art === "einzel-speicher") return { k125: Math.floor(n / 2), k60: n % 2 };
  if (art === "doppel-speicher") return { k125: n, k60: 0 };
  return { k125: 0, k60: 0 };
}
function speicherKwh(art, n) {
  const k = kabinette(art, n);
  return k.k125 * 125 + k.k60 * 60;
}
const ladepunkte = (art, n) => (art.startsWith("doppel") ? 2 * n : n);
function kabinettText(art, n) {
  const k = kabinette(art, n);
  const teile = [];
  if (k.k125) teile.push(`${k.k125} × 125 kWh`);
  if (k.k60) teile.push(`${k.k60} × 60 kWh`);
  return teile.join(" + ");
}
const saeulenWort = (n) => (n === 1 ? "Ladesäule" : "Ladesäulen");
const punkteText = (art, n) => { const z = ladepunkte(art, n); return `${z} ${z === 1 ? "Ladepunkt" : "Ladepunkte"}`; };

// Text sicher in HTML einsetzen (Inhalte aus dem Speicher nie ungeprüft einbauen)
const esc = (t) => String(t).replace(/[&<>"']/g, (z) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[z]));

// Im Speicher stehen nur Produktdaten, nie Namen, Adressen oder E-Mails.
function korbLesen() {
  try {
    const roh = JSON.parse(sessionStorage.getItem(SPEICHER) || "[]");
    return Array.isArray(roh) ? roh.filter(positionGueltig) : [];
  } catch (e) {
    return [];
  }
}
function positionGueltig(p) {
  return p && typeof p.id === "string" && typeof p.name === "string" && ARTEN.includes(p.art) &&
    Number.isInteger(p.menge) && p.menge >= 1 && p.menge <= MAX_MENGE;
}
function korbSpeichern(korb) {
  try { sessionStorage.setItem(SPEICHER, JSON.stringify(korb)); } catch (e) { /* Speicher gesperrt: Demo läuft ohne */ }
  zaehlerAktualisieren(korb);
}
function korbLeeren() {
  try { sessionStorage.removeItem(SPEICHER); } catch (e) { /* nichts zu tun */ }
  zaehlerAktualisieren([]);
}
const summe = (korb, f) => korb.reduce((s, p) => s + f(p), 0);
const anzahlSaeulen = (korb) => summe(korb, (p) => p.menge);

/* 6. Meldungen: sichtbar (Toast) und hörbar (#meldung, role="status") */
let toastZeit;
function ansage(text) {
  const live = document.getElementById("meldung");
  if (!live) return;
  live.textContent = "";
  setTimeout(() => { live.textContent = text; }, 60); // kurz leeren, damit gleiche Texte erneut vorgelesen werden
}
function toastZu() {
  const toast = document.getElementById("toast");
  if (toast) toast.hidden = true;
}
function toastStarten(ms) {
  clearTimeout(toastZeit);
  toastZeit = setTimeout(toastZu, ms);
}
function melde(text, link, optionen = {}) {
  if (!optionen.stumm) ansage(text);
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.querySelector(".toast-text").textContent = text;
  const a = toast.querySelector(".toast-link");
  a.hidden = !link;
  if (link) { a.textContent = link.text; a.href = link.href; }
  toast.hidden = false;
  toast.style.animation = "none"; void toast.offsetWidth; toast.style.animation = "";
  toastStarten(7000);
}
(function () {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.querySelector(".toast-zu").addEventListener("click", toastZu);
  // Solange Maus oder Fokus auf der Meldung sind, bleibt sie stehen
  toast.addEventListener("mouseenter", () => clearTimeout(toastZeit));
  toast.addEventListener("focusin", () => clearTimeout(toastZeit));
  toast.addEventListener("mouseleave", () => toastStarten(4000));
  toast.addEventListener("focusout", () => toastStarten(4000));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") toastZu(); });
})();

/* 7. Warenkorb-Zähler im Kopf (auf jeder Seite) */
function zaehlerAktualisieren(korb) {
  const anzahl = anzahlSaeulen(korb);
  document.querySelectorAll("[data-korb-zahl]").forEach((el) => { el.textContent = anzahl; });
}
zaehlerAktualisieren(korbLesen());

/* Hilfen für Formularfehler (Text am Feld + aria-invalid) */
function fehlerSetzen(el, text) {
  const ziel = document.getElementById(el.id + "-fehler");
  if (el.tagName === "FIELDSET") el.classList.add("ist-fehler"); else el.setAttribute("aria-invalid", "true");
  if (ziel) ziel.textContent = text;
}
function fehlerLoeschen(el) {
  const ziel = document.getElementById(el.id + "-fehler");
  el.classList.remove("ist-fehler");
  el.removeAttribute("aria-invalid");
  if (ziel) ziel.textContent = "";
}
function mengeBegrenzen(input) {
  let n = parseInt(input.value, 10);
  if (Number.isNaN(n) || n < 1) n = 1;
  if (n > MAX_MENGE) n = MAX_MENGE;
  input.value = n;
  return n;
}

/* Kleine Grafik: Säulen und Speicher-Kabinette (für Produktseite) */
function speicherGrafik(art, n) {
  const k = kabinette(art, n);
  const doppelt = art.startsWith("doppel");
  let x = 8, teile = "";
  for (let i = 0; i < n; i++) {
    teile += `<rect x="${x}" y="22" width="${doppelt ? 26 : 18}" height="62" rx="5" fill="#160C28"/>` +
             `<rect x="${x + 4}" y="30" width="${doppelt ? 18 : 10}" height="10" rx="2" fill="#B7FF4F"/>`;
    x += doppelt ? 32 : 24;
  }
  x += 10;
  for (let i = 0; i < k.k125; i++) { teile += `<rect x="${x}" y="40" width="46" height="44" rx="5" fill="#3A606E"/><text x="${x + 23}" y="66" text-anchor="middle" font-size="11" font-weight="700" fill="#FFFFFF">125</text>`; x += 52; }
  for (let i = 0; i < k.k60; i++) { teile += `<rect x="${x}" y="54" width="30" height="30" rx="5" fill="#607B7D"/><text x="${x + 15}" y="73" text-anchor="middle" font-size="10" font-weight="700" fill="#FFFFFF">60</text>`; x += 36; }
  const breite = Math.max(x + 4, 120);
  return `<svg viewBox="0 0 ${breite} 92" aria-hidden="true" focusable="false"><rect x="0" y="86" width="${breite}" height="4" rx="2" fill="#828E82"/>${teile}</svg>`;
}

/* 8. Produktseite und Shop-Kacheln: „In den Warenkorb“ ------ */
document.querySelectorAll("form.kauf").forEach((form) => {
  const d = form.dataset;
  const input = form.querySelector(".menge input");
  const mengeHinweis = form.querySelector("#menge-fehler");
  const anzeigeText = document.getElementById("speicher-text");
  const anzeigeGrafik = document.getElementById("speicher-grafik");

  function anzeigen() {
    if (!input || !anzeigeText) return;
    const n = parseInt(input.value, 10) || 1;
    const kwh = speicherKwh(d.art, n);
    anzeigeText.textContent = kwh
      ? `${n} ${saeulenWort(n)} · ${punkteText(d.art, n)} · Speicher ${kwh} kWh (${kabinettText(d.art, n)})`
      : `${n} ${saeulenWort(n)} · ${punkteText(d.art, n)} · ohne Speicher`;
    anzeigeGrafik.innerHTML = speicherGrafik(d.art, n);
  }

  if (input) {
    // Tippen über 10 wird sofort begrenzt und erklärt
    input.addEventListener("input", () => {
      if (parseInt(input.value, 10) > MAX_MENGE) {
        input.value = MAX_MENGE;
        mengeHinweis.textContent = `Höchstens ${MAX_MENGE} Ladesäulen je Anfrage.`;
      } else {
        mengeHinweis.textContent = "";
      }
      anzeigen();
    });
    input.addEventListener("blur", () => { mengeBegrenzen(input); anzeigen(); });
    form.querySelectorAll("[data-schritt]").forEach((b) => b.addEventListener("click", () => {
      const vorher = parseInt(input.value, 10) || 1;
      const neu = vorher + Number(b.dataset.schritt);
      input.value = Math.min(MAX_MENGE, Math.max(1, neu));
      mengeHinweis.textContent = neu > MAX_MENGE ? `Höchstens ${MAX_MENGE} Ladesäulen je Anfrage.` : "";
      anzeigen();
      ansage(anzeigeText ? anzeigeText.textContent : `Menge: ${input.value}`);
    }));
    anzeigen();
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const menge = input ? mengeBegrenzen(input) : 1;
    const korb = korbLesen();
    const vorhanden = korb.find((p) => p.id === d.id);
    let zusatz = "";
    if (vorhanden) {
      const neu = vorhanden.menge + menge;
      vorhanden.menge = Math.min(MAX_MENGE, neu);
      if (neu > MAX_MENGE) zusatz = ` Höchstens ${MAX_MENGE} je Produkt, jetzt ${vorhanden.menge}.`;
    } else {
      korb.push({ id: d.id, name: d.name, art: d.art, menge, bild: d.bild, url: d.url });
    }
    korbSpeichern(korb);
    melde(`${menge} × ${d.name} liegt jetzt im Warenkorb.${zusatz}`, { text: "Zum Warenkorb", href: BASIS + "warenkorb.html" });
  });
});

/* 9. Warenkorb-Seite ---------------------------------------- */
function uebersichtHtml(korb) {
  const kwh = summe(korb, (p) => speicherKwh(p.art, p.menge));
  return `<dl>
      <div><dt>Ladesäulen</dt><dd>${anzahlSaeulen(korb)}</dd></div>
      <div><dt>Ladepunkte</dt><dd>${summe(korb, (p) => ladepunkte(p.art, p.menge))}</dd></div>
      <div><dt>Batteriespeicher gesamt</dt><dd>${kwh ? kwh + " kWh" : "ohne"}</dd></div>
      <div class="gesamt"><dt>Preis</dt><dd>auf Anfrage</dd></div>
    </dl>`;
}

(function () {
  const ziel = document.getElementById("korb-app");
  if (!ziel) return;

  function zeichnen() {
    const korb = korbLesen();
    if (!korb.length) {
      ziel.innerHTML = `<div class="leer">
          <h2 id="korb-titel" tabindex="-1">Ihr Warenkorb ist leer.</h2>
          <p>Wählen Sie Ladesäulen aus unseren Produkten.</p>
          <a class="btn btn-dunkel" href="${BASIS}shop.html">Zu den Produkten</a>
        </div>`;
      return;
    }
    const zeilen = korb.map((p, i) => {
      const titel = esc(p.name);
      const kwh = speicherKwh(p.art, p.menge);
      return `<li class="korb-pos">
        <img src="${esc(BASIS + p.bild)}" alt="" width="96" height="96">
        <div>
          <h3><a href="${esc(BASIS + p.url)}">${titel}</a></h3>
          <p class="korb-meta">${punkteText(p.art, p.menge)} · ${kwh ? `Speicher ${kwh} kWh (${kabinettText(p.art, p.menge)})` : "ohne Speicher"}</p>
          <div class="korb-aktionen">
            <div class="menge" role="group" aria-label="Anzahl Ladesäulen für ${titel}">
              <button type="button" data-aktion="minus" data-index="${i}" aria-label="Eine weniger">−</button>
              <input type="number" inputmode="numeric" min="1" max="${MAX_MENGE}" value="${p.menge}" data-index="${i}" aria-label="Anzahl Ladesäulen">
              <button type="button" data-aktion="plus" data-index="${i}" aria-label="Eine mehr">+</button>
            </div>
            <button type="button" class="link-knopf" data-aktion="entfernen" data-index="${i}">Entfernen<span class="sr-only">: ${titel}</span></button>
          </div>
        </div>
        <p class="korb-pos-preis">auf Anfrage</p>
      </li>`;
    }).join("");

    ziel.innerHTML = `<div class="korb-layout">
        <section aria-labelledby="korb-titel">
          <h2 id="korb-titel" tabindex="-1" class="sr-only">Produkte im Warenkorb</h2>
          <ul class="korb-liste">${zeilen}</ul>
          <p style="margin-top:1.25rem"><a class="zurueck" href="${BASIS}shop.html"><span aria-hidden="true">←</span> Weitere Produkte</a></p>
        </section>
        <aside class="summen" aria-labelledby="summen-titel">
          <h2 id="summen-titel">Übersicht</h2>
          ${uebersichtHtml(korb)}
          <p class="klein-text">Unverbindlich: Sie erhalten ein individuelles Angebot. <a href="${BASIS}faq.html#angebot">Wie läuft das ab?</a></p>
          <a class="btn btn-dunkel" href="${BASIS}kasse.html">Weiter zur Anfrage</a>
        </aside>
      </div>`;
  }

  function aendern(index, neu, fokusAuf) {
    const korb = korbLesen();
    const p = korb[index];
    if (!p) return;
    const vorher = p.menge;
    p.menge = Math.min(MAX_MENGE, Math.max(1, neu));
    korbSpeichern(korb);
    zeichnen();
    const fokus = ziel.querySelector(`${fokusAuf}[data-index="${index}"]`);
    if (fokus) fokus.focus();
    const kwh = speicherKwh(p.art, p.menge);
    let text = `${p.name}: ${p.menge} ${saeulenWort(p.menge)}${kwh ? `, Speicher ${kwh} kWh` : ""}.`;
    if (neu > MAX_MENGE) text = `Höchstens ${MAX_MENGE}. ` + text;
    if (p.menge !== vorher || neu > MAX_MENGE) ansage(text);
  }

  ziel.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-aktion]");
    if (!b) return;
    const i = Number(b.dataset.index);
    const korb = korbLesen();
    if (!korb[i]) return;
    if (b.dataset.aktion === "plus") aendern(i, korb[i].menge + 1, '[data-aktion="plus"]');
    if (b.dataset.aktion === "minus") aendern(i, korb[i].menge - 1, '[data-aktion="minus"]');
    if (b.dataset.aktion === "entfernen") {
      const [weg] = korb.splice(i, 1);
      korbSpeichern(korb);
      zeichnen();
      document.getElementById("korb-titel").focus();
      melde(`${weg.name} wurde aus dem Warenkorb entfernt.`);
    }
  });
  ziel.addEventListener("change", (e) => {
    const input = e.target.closest("input[data-index]");
    if (input) aendern(Number(input.dataset.index), parseInt(input.value, 10) || 1, "input");
  });

  zeichnen();
})();

/* 10. Anfrage (Kasse) ---------------------------------------- */
(function () {
  const form = document.getElementById("kasse-form");
  if (!form) return;
  const app = document.getElementById("kasse-app");
  const korb = korbLesen();

  if (!korb.length) {
    app.innerHTML = `<div class="leer">
        <h2>Ihr Warenkorb ist leer.</h2>
        <p>Für eine Anfrage brauchen Sie mindestens ein Produkt.</p>
        <a class="btn btn-dunkel" href="${BASIS}shop.html">Zu den Produkten</a>
      </div>`;
    return;
  }

  const fehlerBox = document.getElementById("fehlerliste");
  const modellGruppe = document.getElementById("modell-gruppe");
  const wert = (name) => { const el = form.elements[name]; return el ? el.value : ""; };
  const modellNamen = { epc: "Kauf mit schlüsselfertigem Bau (EPC)", betreiber: "Betreibermodell mit Umsatzbeteiligung", offen: "Noch offen, bitte beraten" };

  // Übersicht direkt vor dem Button
  const posten = korb.map((p) => `<li>${p.menge} × ${esc(p.name)}</li>`).join("");
  document.getElementById("kasse-summe").innerHTML =
    `<h3 id="summe-titel">Ihre Anfrage</h3><ul class="liste-punkte">${posten}</ul>${uebersichtHtml(korb)}
     <p class="klein-text">Unverbindlich und kostenfrei. Preis, Lieferzeit und Bauzeit erhalten Sie mit dem Angebot.</p>`;

  // Prüfregeln: [Feld, Prüfung, Fehlertext]
  const regeln = [
    ["firma", (v) => v.trim() !== "", "Bitte geben Sie den Namen Ihres Unternehmens ein."],
    ["ansprechperson", (v) => v.trim() !== "", "Bitte geben Sie eine Ansprechperson an."],
    ["email", (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()), "Bitte geben Sie eine gültige E-Mail-Adresse ein, z. B. name@beispiel.de."],
    ["telefon", (v) => v.trim() === "" || /^[+0-9 ()/-]{6,20}$/.test(v.trim()), "Bitte nur Ziffern, Leerzeichen, + oder - verwenden."],
    ["plz", (v) => /^\d{5}$/.test(v.trim()), "Die Postleitzahl hat 5 Ziffern."],
    ["ort", (v) => v.trim() !== "", "Bitte geben Sie den Ort des Standorts ein."],
    ["branche", (v) => v !== "", "Bitte wählen Sie Ihre Branche."]
  ];

  function pruefen() {
    const fehler = [];
    regeln.forEach(([name, ok, text]) => {
      const el = document.getElementById(name);
      if (ok(el.value)) fehlerLoeschen(el); else { fehlerSetzen(el, text); fehler.push([el.id, text]); }
    });
    if (wert("modell")) fehlerLoeschen(modellGruppe);
    else { fehlerSetzen(modellGruppe, "Bitte wählen Sie ein Modell."); fehler.push(["modell-epc", "Bitte wählen Sie ein Modell."]); }
    const b2b = document.getElementById("unternehmen");
    if (b2b.checked) fehlerLoeschen(b2b);
    else { fehlerSetzen(b2b, "Bitte bestätigen Sie, dass Sie als Unternehmen anfragen."); fehler.push(["unternehmen", "Bitte bestätigen Sie, dass Sie als Unternehmen anfragen."]); }
    return fehler;
  }

  // Fehlerliste oben im Formular: zeigt nur, was noch fehlt
  function fehlerlisteZeigen(fehler) {
    fehlerBox.hidden = fehler.length === 0;
    fehlerBox.querySelector("ul").innerHTML = fehler.map(([id, t]) => `<li><a href="#${id}">${esc(t)}</a></li>`).join("");
    fehlerBox.querySelector("h2").textContent = fehler.length === 1 ? "Bitte prüfen Sie 1 Angabe" : `Bitte prüfen Sie ${fehler.length} Angaben`;
  }

  let schonGeprueft = false;
  const nachpruefen = () => { if (schonGeprueft) fehlerlisteZeigen(pruefen()); };
  form.addEventListener("input", nachpruefen);
  form.addEventListener("change", nachpruefen);

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    schonGeprueft = true;
    const fehler = pruefen();
    fehlerlisteZeigen(fehler);
    if (fehler.length) {
      fehlerBox.focus();
      melde(`Es fehlen noch ${fehler.length} Angaben. Die Liste steht oben im Formular.`, { text: "Hilfe", href: BASIS + "faq.html#angebot" }, { stumm: true });
      return;
    }

    /* ECHTBETRIEB (nicht Teil der Demo):
       Die Anfrage (Produkte, Mengen, Kontaktdaten) geht verschlüsselt an den Server und wird dort gespeichert.
       Preise und Angebote erstellt der Vertrieb; der Browser rechnet keine Preise. */
    const nummer = "DEMO-A-" + new Date().toISOString().slice(0, 10).replace(/-/g, "") + "-" + Math.floor(1000 + Math.random() * 9000);
    const modell = modellNamen[wert("modell")];

    // Formulardaten werden nicht gespeichert und nicht angezeigt (Datensparsamkeit).
    app.innerHTML = `<div class="bestaetigung">
        <h2 id="bestaetigung-titel" tabindex="-1">Vielen Dank! Ihre Demo-Anfrage ist eingegangen.</h2>
        <p><strong>Anfragenummer:</strong> ${nummer}</p>
        <ul class="liste-punkte">${posten}</ul>
        ${uebersichtHtml(korb)}
        <p><strong>Gewünschtes Modell:</strong> ${esc(modell)}</p>
        <p>Im Echtbetrieb meldet sich unser Vertrieb innerhalb von [ZEITRAUM] mit einem Angebot.</p>
        <p class="hinweis-box">Demo: Es wurde nichts gesendet und nichts gespeichert. Es entsteht kein Vertrag. Der Warenkorb ist geleert.</p>
        <p class="textlinks"><a href="${BASIS}index.html">Zur Startseite</a> <a href="${BASIS}leistungen.html">Unsere Leistungen</a></p>
      </div>`;
    korbLeeren();
    document.querySelectorAll(".fortschritt li").forEach((li, i) => {
      if (i < 2 && !li.classList.contains("erledigt")) {
        li.classList.add("erledigt");
        li.insertAdjacentHTML("beforeend", '<span class="sr-only"> (erledigt)</span>');
      }
      if (i === 2) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
    document.getElementById("bestaetigung-titel").focus();
    ansage("Demo-Anfrage abgeschlossen. Anfragenummer " + nummer + ".");
  });
})();

/* 11. Kontaktformular (Demo: es wird nichts gesendet) -------- */
(function () {
  const form = document.getElementById("kontakt-form");
  if (!form) return;
  const status = document.getElementById("kontakt-status");
  const regeln = [
    ["k-name", (v) => v.trim() !== "", "Bitte geben Sie Ihren Namen ein."],
    ["k-email", (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()), "Bitte geben Sie eine gültige E-Mail-Adresse ein, z. B. name@beispiel.de."],
    ["k-nachricht", (v) => v.trim().length >= 10, "Bitte schreiben Sie mindestens 10 Zeichen."]
  ];
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    let erstes = null;
    regeln.forEach(([id, ok, text]) => {
      const el = document.getElementById(id);
      if (ok(el.value)) fehlerLoeschen(el); else { fehlerSetzen(el, text); erstes = erstes || el; }
    });
    if (erstes) {
      erstes.focus();
      melde("Bitte prüfen Sie die markierten Felder.", null, { stumm: true });
      return;
    }
    form.reset();
    status.textContent = "Demo: Ihre Nachricht wurde nicht gesendet und nicht gespeichert.";
    melde("Demo: Nachricht nicht gesendet. Es wurden keine Daten gespeichert.", null, { stumm: true });
  });
})();
