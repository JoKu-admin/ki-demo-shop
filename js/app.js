/* =========================================================
   BESSCharger GmbH – Demo-Website
   1 Merker „JavaScript läuft“   2 Handy-Menü   3 Aktiver Menüpunkt
   4 Einblenden   5 Hilfen (Speicher-Regel, Warenkorb-Speicher)
   6 Meldungen   7 Warenkorb-Zähler   7a Produktdaten aus der Datenbank
   8 Produktseite und Shop-Kacheln   9 Warenkorb-Seite   10 Anfrage (Kasse)
   11 Kontaktformular   12 Daten laden (Start)
   Demo: Übungspreise, keine Zahlung, es wird nichts gesendet.
   Einzige Bibliothek: supabase-js (lokale Datei js/vendor/), nur zum LESEN der
   Shop-Ansicht v_shop_produkte. Es wird nichts in die Datenbank geschrieben. */
/* Die Werte im HTML und die Preise unten in Abschnitt 5 sind nur der Rückfall,
   falls die Datenbank nicht eingerichtet ist.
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
/* Preise in Euro, NETTO (Demo-Preise, erfunden). Maßgeblich ist die Datenbank (Abschnitt 7a):
   Sie überschreibt diese Werte beim Laden der Seite. Die Werte hier sind nur der RÜCKFALL,
   solange die Datenbank nicht eingerichtet ist (Platzhalter in js/supabase-config.js).
   Preis = Säulenpreis (Einzel-Säule = 1 Ladepunkt, Doppel-Säule = 2 Ladepunkte) + Speicher-Kabinette
   nach der Speicher-Regel. Brutto und MwSt. werden berechnet, nie gespeichert. */
const PREISE = { einzel: 30000, doppel: 60000, k60: 30000, k125: 60000, mwst: 19 };
function preisNetto(art, n) {
  const k = kabinette(art, n);
  const saeule = art.startsWith("doppel") ? PREISE.doppel : PREISE.einzel;
  return n * saeule + k.k125 * PREISE.k125 + k.k60 * PREISE.k60;
}
// In Cent rechnen, damit keine Rundungsfehler entstehen; MwSt. auf die Summe gerundet (Antwort M)
const mwstBetrag = (netto) => Math.round(Math.round(netto * 100) * PREISE.mwst / 100) / 100;
const preisBrutto = (netto) => (Math.round(netto * 100) + Math.round(mwstBetrag(netto) * 100)) / 100;
const mwstText = () => `${PREISE.mwst.toLocaleString("de-DE")} %`;
const euro = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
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

/* 7a. Produktdaten aus der Datenbank (Supabase, nur lesen) ----------
   Zustand: "aus"    = Datenbank nicht eingerichtet (Platzhalter) -> Werte aus dem HTML, nichts gesperrt
            "laedt"  = Anfrage läuft -> Kaufen kurz gesperrt
            "ok"     = Daten da -> Anzeige aus der Datenbank, nicht gelieferte Produkte sind nicht verfügbar
            "fehler" = keine Antwort -> Hinweis, Kaufen und Anfrage gesperrt, HTML-Werte bleiben sichtbar */
const DB = { zustand: "aus", produkte: new Map() };
const DB_WARTEZEIT_MS = 8000;
// Die vier Produkte im Shop und ihre Art (wie data-art im HTML)
const SHOP_ARTEN = {
  "dc-ladesaeule-150-kw": "einzel",
  "dc-doppel-ladesaeule-150-kw": "doppel",
  "dc-ladesaeule-150-kw-speicher": "einzel-speicher",
  "dc-doppel-ladesaeule-150-kw-speicher": "doppel-speicher"
};
const KABINETT_SLUGS = { k60: "speicher-60-kwh", k125: "speicher-125-kwh" };
const DB_FEHLERTEXT = "Die aktuellen Preise konnten nicht geladen werden. Angezeigt werden die zuletzt bekannten Demo-Preise. Bis die Verbindung wieder steht, sind Warenkorb und Anfrage gesperrt.";

function dbEingerichtet() {
  const c = window.BC_SUPABASE;
  return Boolean(c && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.url) && /^sb_publishable_[A-Za-z0-9_-]+$/.test(c.publishableKey));
}
const brauchtDaten = () => Boolean(document.querySelector("[data-db-slug], form.kauf, #korb-app, #kasse-form"));

// Grund, warum Kaufen gerade nicht geht (leer = erlaubt)
function kaufSperre(slug) {
  if (DB.zustand === "laedt") return "Die aktuellen Preise werden geladen. Bitte einen Moment Geduld.";
  if (DB.zustand === "fehler") return "Die Preise konnten nicht geladen werden. Warenkorb und Anfrage sind gerade gesperrt.";
  if (DB.zustand === "ok" && slug && !DB.produkte.has(slug)) return "Dieses Produkt ist derzeit nicht verfügbar.";
  return "";
}
const korbSperre = (korb) => kaufSperre("") || (korb.find((p) => kaufSperre(p.id)) ? "Mindestens ein Produkt im Warenkorb ist derzeit nicht verfügbar. Bitte entfernen Sie es." : "");
const produktName = (p) => (DB.produkte.get(p.id) || p).name;

// Gesperrte Buttons bleiben per Tastatur erreichbar und erklären den Grund (aria-disabled statt disabled)
function knopfSperren(knopf, grund, beschreibungId) {
  if (!knopf) return;
  if (grund) {
    knopf.setAttribute("aria-disabled", "true");
    if (beschreibungId) knopf.setAttribute("aria-describedby", beschreibungId);
  } else {
    knopf.removeAttribute("aria-disabled");
    if (beschreibungId && knopf.getAttribute("aria-describedby") === beschreibungId) knopf.removeAttribute("aria-describedby");
  }
}

// Zahlen aus der Datenbank prüfen, bevor sie angezeigt werden
const zahlOk = (x) => typeof x === "number" && Number.isFinite(x) && x >= 0;

async function dbAbfragen() {
  const c = window.BC_SUPABASE;
  // Keine Anmeldung nötig: nichts wird im Browser gespeichert (kein Login, kein Token)
  const client = window.supabase.createClient(c.url, c.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  const abbruch = new AbortController();
  const uhr = setTimeout(() => abbruch.abort(), DB_WARTEZEIT_MS);
  try {
    const [shop, kab] = await Promise.all([
      client.from("v_shop_produkte")
        .select("slug,name,ladeleistung_kw,anzahl_ladepunkte,speicher_kwh,preis_netto,mwst_prozent")
        .abortSignal(abbruch.signal),
      // Preise der Speicher-Kabinette (für die Speicher-Regel bei mehreren Säulen)
      client.from("produkt").select("slug,produkt_preis(preis_netto)")
        .in("slug", Object.values(KABINETT_SLUGS)).abortSignal(abbruch.signal)
    ]);
    if (shop.error) throw shop.error;
    if (kab.error) throw kab.error;
    return { zeilen: shop.data || [], kabinette: kab.data || [] };
  } finally {
    clearTimeout(uhr);
  }
}

// Antwort übernehmen: nur gültige Zeilen der vier Shop-Produkte, Preise für die Speicher-Regel ableiten
function dbUebernehmen({ zeilen, kabinette: kab }) {
  const z = new Map();
  zeilen.forEach((r) => {
    if (r && SHOP_ARTEN[r.slug] && typeof r.name === "string" && zahlOk(r.preis_netto)) z.set(r.slug, r);
  });
  const mwst = zeilen.map((r) => r.mwst_prozent).find(zahlOk);
  if (mwst === undefined) throw new Error("Kein gültiger Steuersatz");

  const kabPreis = (slug) => {
    const r = kab.find((x) => x.slug === slug);
    const p = r && Array.isArray(r.produkt_preis) && r.produkt_preis[0];
    return p && zahlOk(p.preis_netto) ? p.preis_netto : null;
  };
  const k60 = kabPreis(KABINETT_SLUGS.k60), k125 = kabPreis(KABINETT_SLUGS.k125);
  const preis = (slug) => (z.get(slug) ? z.get(slug).preis_netto : null);
  // Säulenpreis: direkt, sonst aus der Kombination minus Kabinett (Stückliste: 1 Säule + 1 Kabinett)
  const einzel = preis("dc-ladesaeule-150-kw") ?? (preis("dc-ladesaeule-150-kw-speicher") !== null && k60 !== null ? preis("dc-ladesaeule-150-kw-speicher") - k60 : null);
  const doppel = preis("dc-doppel-ladesaeule-150-kw") ?? (preis("dc-doppel-ladesaeule-150-kw-speicher") !== null && k125 !== null ? preis("dc-doppel-ladesaeule-150-kw-speicher") - k125 : null);
  const bedarf = { einzel: [einzel], doppel: [doppel], "einzel-speicher": [einzel, k60], "doppel-speicher": [doppel, k125] };

  DB.produkte = new Map();
  z.forEach((r, slug) => {
    // Nur anbieten, wenn alle Preise für die Rechnung bekannt sind
    if (bedarf[SHOP_ARTEN[slug]].every((x) => x !== null && x >= 0)) DB.produkte.set(slug, r);
  });
  PREISE.mwst = mwst;
  if (einzel !== null) PREISE.einzel = einzel;
  if (doppel !== null) PREISE.doppel = doppel;
  if (k60 !== null) PREISE.k60 = k60;
  if (k125 !== null) PREISE.k125 = k125;
}

// Kurztext und Technik aus den Daten bilden
function ladeleistungText(r) {
  const lp = r.anzahl_ladepunkte, kw = r.ladeleistung_kw;
  return lp > 1 ? `${kw} kW je Ladepunkt (${lp} × ${kw} kW = ${lp * kw} kW gesamt)` : `${kw} kW je Ladepunkt`;
}
function speicherText(r) {
  const art = SHOP_ARTEN[r.slug];
  if (!r.speicher_kwh) return "ohne";
  return art === "einzel-speicher" ? `${r.speicher_kwh} kWh je Säule (2 Säulen teilen sich 125 kWh)` : `${r.speicher_kwh} kWh je Doppel-Ladesäule`;
}
function kurzText(r) {
  const lp = r.anzahl_ladepunkte, kw = r.ladeleistung_kw;
  const leistung = lp > 1 ? `${lp} × ${kw} kW (${lp * kw} kW)` : `${kw} kW`;
  const punkte = `${lp} ${lp === 1 ? "Ladepunkt" : "Ladepunkte"}`;
  return `${leistung} · ${punkte} · ${r.speicher_kwh ? r.speicher_kwh + " kWh Speicher" : "ohne Speicher"}`;
}

// Markierte Stellen (data-db-slug + data-db) mit den Daten füllen; ohne Daten bleibt der HTML-Wert
function produkteAnzeigen() {
  if (DB.zustand !== "ok") return;
  document.querySelectorAll("[data-db-slug]").forEach((box) => {
    const r = DB.produkte.get(box.dataset.dbSlug);
    if (!r) return;
    const felder = [box, ...box.querySelectorAll("[data-db]")].filter((el) => el.dataset.db);
    felder.forEach((el) => {
      const netto = r.preis_netto;
      const wert = {
        name: r.name,
        brutto: euro.format(preisBrutto(netto)),
        netto: euro.format(netto),
        kurz: kurzText(r),
        ladeleistung: ladeleistungText(r),
        ladepunkte: String(r.anzahl_ladepunkte),
        speicher: speicherText(r)
      }[el.dataset.db];
      if (wert !== undefined) el.textContent = wert;
    });
    box.querySelectorAll("form.kauf").forEach((f) => { f.dataset.name = r.name; });
  });
}

// Hinweis oben im Inhalt: sichtbar, mit Knopf „Erneut laden“; angesagt über #meldung
function statusZeigen() {
  const alt = document.getElementById("db-status-wrap");
  if (DB.zustand === "laedt") return;                 // während „Erneut laden“ bleibt der Hinweis stehen
  if (DB.zustand !== "fehler") { if (alt) alt.remove(); return; }
  if (alt) return;
  const main = document.getElementById("inhalt");
  if (!main) return;
  const wrap = document.createElement("div");
  wrap.className = "db-status-leiste";
  wrap.id = "db-status-wrap";
  wrap.innerHTML = `<div class="wrap"><div class="hinweis-box db-status" id="db-status">
      <p id="db-status-text">${esc(DB_FEHLERTEXT)}</p>
      <button type="button" class="btn btn-primaer" id="db-neu">Erneut laden</button>
    </div></div>`;
  main.prepend(wrap);
  wrap.querySelector("#db-neu").addEventListener("click", () => datenLaden(true));
}

function datenGeaendert() {
  produkteAnzeigen();
  statusZeigen();
  document.dispatchEvent(new CustomEvent("bc:daten"));
}

async function datenLaden(erneut) {
  if (!brauchtDaten() || !dbEingerichtet()) return;   // nicht eingerichtet: HTML-Werte, nichts gesperrt
  if (DB.zustand === "laedt") return;
  const fokusImHinweis = Boolean(erneut && document.activeElement && document.activeElement.id === "db-neu");
  const knopf = document.getElementById("db-neu");
  if (knopf) { knopf.setAttribute("aria-disabled", "true"); knopf.textContent = "Wird geladen …"; }
  DB.zustand = "laedt";
  datenGeaendert();
  try {
    if (!window.supabase || typeof window.supabase.createClient !== "function") throw new Error("supabase-js nicht geladen");
    dbUebernehmen(await dbAbfragen());
    DB.zustand = "ok";
  } catch (e) {
    DB.zustand = "fehler";
  }
  datenGeaendert();
  if (DB.zustand === "fehler") {
    const k = document.getElementById("db-neu");
    if (k) { k.removeAttribute("aria-disabled"); k.textContent = "Erneut laden"; if (fokusImHinweis) k.focus(); }
    ansage(DB_FEHLERTEXT);
  } else if (erneut) {
    const h1 = document.querySelector("h1");
    if (h1) { h1.setAttribute("tabindex", "-1"); h1.focus(); }
    melde("Die aktuellen Preise sind geladen. Warenkorb und Anfrage sind wieder möglich.");
  }
}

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
/* Mehr als MAX_MENGE: Hinweis „Preis auf Anfrage“ mit Verweis auf die Kontaktdaten (Antworten L und R8) */
const mengeHinweisText = () => `Mehr als ${MAX_MENGE} je Position: Preis auf Anfrage.`;
const mengeHinweisHtml = () => `${mengeHinweisText()} <a href="${BASIS}kontakt.html">Bitte nehmen Sie Kontakt auf</a> ([TELEFON], [E-MAIL]).`;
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
document.querySelectorAll("form.kauf").forEach((form, formNr) => {
  const d = form.dataset;
  const knopf = form.querySelector('button[type="submit"]');
  const nvId = `nicht-verfuegbar-${formNr}`;
  const input = form.querySelector(".menge input");

  // Sperre nach dem Stand der Datenbank (laden, Fehler, nicht verfügbar)
  function sperreAktualisieren() {
    const grund = kaufSperre(d.id);
    const nichtVerfuegbar = DB.zustand === "ok" && !DB.produkte.has(d.id);
    let hinweis = document.getElementById(nvId);
    if (nichtVerfuegbar && !hinweis) {
      hinweis = document.createElement("p");
      hinweis.className = "db-nicht-verfuegbar";
      hinweis.id = nvId;
      hinweis.textContent = "Derzeit nicht verfügbar.";
      form.after(hinweis);
    } else if (!nichtVerfuegbar && hinweis) {
      hinweis.remove();
    }
    knopfSperren(knopf, grund, nichtVerfuegbar ? nvId : (DB.zustand === "fehler" ? "db-status-text" : ""));
  }
  document.addEventListener("bc:daten", () => { sperreAktualisieren(); anzeigen(); });
  const mengeHinweis = form.querySelector("#menge-fehler");
  const anzeigeText = document.getElementById("speicher-text");
  const anzeigeGrafik = document.getElementById("speicher-grafik");
  const anzeigePreis = document.getElementById("preis-summe");

  function anzeigen() {
    if (!input || !anzeigeText) return;
    const n = parseInt(input.value, 10) || 1;
    const kwh = speicherKwh(d.art, n);
    anzeigeText.textContent = kwh
      ? `${n} ${saeulenWort(n)} · ${punkteText(d.art, n)} · Speicher ${kwh} kWh (${kabinettText(d.art, n)})`
      : `${n} ${saeulenWort(n)} · ${punkteText(d.art, n)} · ohne Speicher`;
    anzeigeGrafik.innerHTML = speicherGrafik(d.art, n);
    if (anzeigePreis) {
      const netto = preisNetto(d.art, n);
      anzeigePreis.textContent = `Gesamt: ${euro.format(preisBrutto(netto))} inkl. MwSt. (${euro.format(netto)} netto)`;
    }
  }

  if (input) {
    // Tippen über 10 wird sofort begrenzt und erklärt
    input.addEventListener("input", () => {
      if (parseInt(input.value, 10) > MAX_MENGE) {
        input.value = MAX_MENGE;
        mengeHinweis.innerHTML = mengeHinweisHtml();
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
      if (neu > MAX_MENGE) mengeHinweis.innerHTML = mengeHinweisHtml(); else mengeHinweis.textContent = "";
      anzeigen();
      ansage(anzeigeText ? anzeigeText.textContent + (anzeigePreis ? ". " + anzeigePreis.textContent : "") : `Menge: ${input.value}`);
    }));
    anzeigen();
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const grund = kaufSperre(d.id);
    if (grund) { melde(grund); return; }
    const menge = input ? mengeBegrenzen(input) : 1;
    const korb = korbLesen();
    const vorhanden = korb.find((p) => p.id === d.id);
    let zusatz = "";
    if (vorhanden) {
      const neu = vorhanden.menge + menge;
      vorhanden.menge = Math.min(MAX_MENGE, neu);
      if (neu > MAX_MENGE) zusatz = ` ${mengeHinweisText()} Es bleiben ${vorhanden.menge} im Warenkorb.`;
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
  const netto = summe(korb, (p) => preisNetto(p.art, p.menge));
  return `<dl>
      <div><dt>Ladesäulen</dt><dd>${anzahlSaeulen(korb)}</dd></div>
      <div><dt>Ladepunkte</dt><dd>${summe(korb, (p) => ladepunkte(p.art, p.menge))}</dd></div>
      <div><dt>Batteriespeicher gesamt</dt><dd>${kwh ? kwh + " kWh" : "ohne"}</dd></div>
      <div><dt>Summe netto</dt><dd>${euro.format(netto)}</dd></div>
      <div><dt>MwSt. ${mwstText()}</dt><dd>${euro.format(mwstBetrag(netto))}</dd></div>
      <div class="gesamt"><dt>Gesamt inkl. MwSt.</dt><dd>${euro.format(preisBrutto(netto))}</dd></div>
    </dl>
    <p class="klein-text">Nicht enthalten: Dienstleistungen (Installation Ladesäule und Speicher, Anmeldung beim Netzbetreiber, Sonstiges wie EZA-Regler und Kabel). Diese Kosten folgen mit dem Angebot. Demo-Preise.</p>`;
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
      const titel = esc(produktName(p));
      const kwh = speicherKwh(p.art, p.menge);
      const nichtVerfuegbar = DB.zustand === "ok" && !DB.produkte.has(p.id);
      return `<li class="korb-pos">
        <img src="${esc(BASIS + p.bild)}" alt="" width="96" height="96">
        <div>
          <h3><a href="${esc(BASIS + p.url)}">${titel}</a></h3>
          <p class="korb-meta">${punkteText(p.art, p.menge)} · ${kwh ? `Speicher ${kwh} kWh (${kabinettText(p.art, p.menge)})` : "ohne Speicher"}</p>
          ${nichtVerfuegbar ? '<p class="db-nicht-verfuegbar">Derzeit nicht verfügbar. Bitte entfernen Sie diese Position.</p>' : ""}
          <div class="korb-aktionen">
            <div class="menge" role="group" aria-label="Anzahl Ladesäulen für ${titel}">
              <button type="button" data-aktion="minus" data-index="${i}" aria-label="Eine weniger">−</button>
              <input type="number" inputmode="numeric" min="1" max="${MAX_MENGE}" value="${p.menge}" data-index="${i}" aria-label="Anzahl Ladesäulen">
              <button type="button" data-aktion="plus" data-index="${i}" aria-label="Eine mehr">+</button>
            </div>
            <button type="button" class="link-knopf" data-aktion="entfernen" data-index="${i}">Entfernen<span class="sr-only">: ${titel}</span></button>
          </div>
        </div>
        <p class="korb-pos-preis">${euro.format(preisBrutto(preisNetto(p.art, p.menge)))}<br><span class="mwst">inkl. MwSt.</span></p>
      </li>`;
    }).join("");

    // Gesperrt: Button statt Link, mit Begründung (bleibt per Tastatur erreichbar)
    const sperre = korbSperre(korb);
    const weiter = sperre
      ? `<p class="klein-text db-nicht-verfuegbar" id="korb-sperre">${esc(sperre)}</p>
         <button type="button" class="btn btn-dunkel" id="korb-weiter" aria-disabled="true" aria-describedby="korb-sperre">Weiter zur Anfrage</button>`
      : `<a class="btn btn-dunkel" href="${BASIS}kasse.html">Weiter zur Anfrage</a>`;

    ziel.innerHTML = `<div class="korb-layout">
        <section aria-labelledby="korb-titel">
          <h2 id="korb-titel" tabindex="-1" class="sr-only">Produkte im Warenkorb</h2>
          <ul class="korb-liste">${zeilen}</ul>
          <p class="mt-125"><a class="zurueck" href="${BASIS}shop.html"><span aria-hidden="true">←</span> Weitere Produkte</a></p>
        </section>
        <aside class="summen" aria-labelledby="summen-titel">
          <h2 id="summen-titel">Übersicht</h2>
          ${uebersichtHtml(korb)}
          <p class="klein-text">Unverbindlich: Sie erhalten ein individuelles Angebot. <a href="${BASIS}faq.html#angebot">Wie läuft das ab?</a></p>
          ${weiter}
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
    if (neu > MAX_MENGE) {
      melde(`${mengeHinweisText()} ${text}`, { text: "Kontakt aufnehmen", href: BASIS + "kontakt.html" });
    } else if (p.menge !== vorher) {
      ansage(text);
    }
  }

  ziel.addEventListener("click", (e) => {
    if (e.target.closest("#korb-weiter")) { melde(korbSperre(korbLesen()) || DB_FEHLERTEXT); return; }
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

  // Neu zeichnen, wenn Daten aus der Datenbank kommen; der Fokus bleibt an gleicher Stelle, wenn möglich
  document.addEventListener("bc:daten", () => {
    const a = document.activeElement;
    const merk = a && ziel.contains(a) ? (a.id ? `#${a.id}` : (a.dataset.index !== undefined ? `${a.tagName.toLowerCase()}[data-index="${a.dataset.index}"]${a.dataset.aktion ? `[data-aktion="${a.dataset.aktion}"]` : ""}` : "")) : "";
    zeichnen();
    const neu = merk && ziel.querySelector(merk);
    if (neu) neu.focus();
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

  // Übersicht direkt vor dem Button (neu gezeichnet, sobald die Preise aus der Datenbank da sind)
  const postenHtml = () => korb.map((p) => `<li>${p.menge} × ${esc(produktName(p))}</li>`).join("");
  const absenden = form.querySelector('button[type="submit"]');
  function summeZeichnen() {
    const sperre = korbSperre(korb);
    document.getElementById("kasse-summe").innerHTML =
      `<h3 id="summe-titel">Ihre Anfrage</h3><ul class="liste-punkte">${postenHtml()}</ul>${uebersichtHtml(korb)}
       <p class="klein-text">Unverbindlich und kostenfrei. Lieferzeit und Bauzeit erhalten Sie mit dem Angebot.</p>
       ${sperre ? `<p class="klein-text db-nicht-verfuegbar" id="kasse-sperre">${esc(sperre)}</p>` : ""}`;
    knopfSperren(absenden, sperre, "kasse-sperre");
  }
  summeZeichnen();
  document.addEventListener("bc:daten", summeZeichnen);

  // Prüfregeln: [Feld, Prüfung, Fehlertext]
  const regeln = [
    ["firma", (v) => v.trim() !== "", "Bitte geben Sie den Namen Ihres Unternehmens ein."],
    ["ansprechperson", (v) => v.trim() !== "", "Bitte geben Sie eine Ansprechperson an."],
    ["email", (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()), "Bitte geben Sie eine gültige E-Mail-Adresse ein, z. B. name@beispiel.de."],
    ["telefon", (v) => v.trim() === "" || /^[+0-9 ()/-]{6,20}$/.test(v.trim()), "Bitte nur Ziffern, Leerzeichen, + oder - verwenden."],
    ["rech-strasse", (v) => v.trim() !== "", "Bitte geben Sie Straße und Hausnummer der Rechnungsadresse ein."],
    ["rech-plz", (v) => /^\d{5}$/.test(v.trim()), "Die Postleitzahl der Rechnungsadresse hat 5 Ziffern."],
    ["rech-ort", (v) => v.trim() !== "", "Bitte geben Sie den Ort der Rechnungsadresse ein."],
    ["strasse", (v) => v.trim() !== "", "Bitte geben Sie Straße und Hausnummer des Standorts ein."],
    ["plz", (v) => /^\d{5}$/.test(v.trim()), "Die Postleitzahl hat 5 Ziffern."],
    ["ort", (v) => v.trim() !== "", "Bitte geben Sie den Ort des Standorts ein."],
    ["branche", (v) => v !== "", "Bitte wählen Sie Ihre Branche."],
    ["malo", (v) => v.trim() === "" || /^\d{11,12}$/.test(v.replace(/\s/g, "")), "Die MaLo-ID hat 11 oder 12 Ziffern. Lassen Sie das Feld leer, wenn Sie sie nicht kennen."],
    ["melo", (v) => v.trim() === "" || /^DE[0-9A-Z]{31}$/.test(v.replace(/\s/g, "").toUpperCase()), "Die MeLo-ID hat 33 Zeichen und beginnt mit DE. Lassen Sie das Feld leer, wenn Sie sie nicht kennen."]
  ];
  // Lieferadresse (freiwillig): entweder alle drei Felder ausfüllen oder alle leer lassen
  const lieferFelder = [["liefer-strasse", "Straße und Hausnummer"], ["liefer-plz", "Postleitzahl"], ["liefer-ort", "Ort"]];
  function lieferFehler() {
    const werte = lieferFelder.map(([id]) => document.getElementById(id).value.trim());
    const gefuellt = werte.filter((v) => v !== "").length;
    const fehler = [];
    if (gefuellt === 0) return fehler;
    lieferFelder.forEach(([id, name], i) => {
      if (werte[i] === "") fehler.push([id, `Lieferadresse: Bitte ${name} ergänzen oder die Lieferadresse ganz leer lassen.`]);
      else if (id === "liefer-plz" && !/^\d{5}$/.test(werte[i])) fehler.push([id, "Die Postleitzahl der Lieferadresse hat 5 Ziffern."]);
    });
    return fehler;
  }

  function pruefen() {
    const fehler = [];
    regeln.forEach(([name, ok, text]) => {
      const el = document.getElementById(name);
      if (ok(el.value)) fehlerLoeschen(el); else { fehlerSetzen(el, text); fehler.push([el.id, text]); }
    });
    lieferFelder.forEach(([id]) => fehlerLoeschen(document.getElementById(id)));
    lieferFehler().forEach(([id, text]) => { fehlerSetzen(document.getElementById(id), text); fehler.push([id, text]); });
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
    // Ohne aktuelle Preise aus der Datenbank keine Anfrage (Eingaben bleiben erhalten)
    const sperre = korbSperre(korb);
    if (sperre) { melde(sperre); return; }

    /* ECHTBETRIEB (nicht Teil der Demo):
       Die Anfrage (Produkte, Mengen, Kontaktdaten) geht verschlüsselt an den Server und wird dort gespeichert.
       Im Echtbetrieb rechnet der Server die Preise und erstellt das Angebot als PDF; der Browser zeigt sie nur an. */
    const nummer = "DEMO-A-" + new Date().toISOString().slice(0, 10).replace(/-/g, "") + "-" + Math.floor(1000 + Math.random() * 9000);
    const modell = modellNamen[wert("modell")];

    // Formulardaten werden nicht gespeichert und nicht angezeigt (Datensparsamkeit).
    app.innerHTML = `<div class="bestaetigung">
        <h2 id="bestaetigung-titel" tabindex="-1">Vielen Dank! Ihre Demo-Anfrage ist eingegangen.</h2>
        <p><strong>Anfragenummer:</strong> ${nummer}</p>
        <ul class="liste-punkte">${postenHtml()}</ul>
        ${uebersichtHtml(korb)}
        <p><strong>Gewünschtes Modell:</strong> ${esc(modell)}</p>
        <p>Im Echtbetrieb meldet sich unser Vertrieb innerhalb von [ZEITRAUM] mit einem Angebot.</p>
        <p class="hinweis-box">Demo: Es wurde nichts gesendet und nichts gespeichert. Es entsteht kein Vertrag. Der Warenkorb ist geleert.</p>
        <p class="textlinks"><a href="${BASIS}index.html">Zur Startseite</a> <a href="${BASIS}loesungen.html">Unsere Leistungen</a></p>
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

/* 12. Daten laden (am Ende, damit alle Abschnitte oben auf „bc:daten“ hören) */
datenLaden(false);
