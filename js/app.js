/* =========================================================
   BESSCharger GmbH – Demo-Website
   1 Merker „JavaScript läuft“   2 Handy-Menü   3 Aktiver Menüpunkt
   4 Einblenden   5 Hilfen (Speicher-Regel, Warenkorb-Speicher)
   6 Meldungen   7 Warenkorb-Zähler   7a Produktdaten aus der Datenbank
   8 Produktseite und Shop-Kacheln   9 Warenkorb-Seite   10 Anfrage (Kasse)
   11 Kontaktformular   12 Daten laden (Start)
   Demo: Übungspreise, keine Zahlung, es wird nichts gesendet.
   13 Kundenkonto (Registrieren, Anmelden, Passwort, Mein Konto, Verwaltung, Statistik-Dashboard)
   14 Statistik mit Einwilligung (Banner, Messung ohne Personendaten, Version 11)
   Einzige Bibliothek: supabase-js (lokale Datei js/vendor/): liest die Shop-Ansicht v_shop_produkte
   und übernimmt das Kundenkonto (Supabase Auth). Schreiben nur in Mein Konto: Telefon und Adressen. */
/* Die Werte im HTML und die Preise unten in Abschnitt 5 sind nur der Rückfall,
   falls die Datenbank nicht eingerichtet ist.
   ========================================================= */
"use strict";

/* 1. Merker: Die CSS blendet das Handy-Menü nur ein, wenn JavaScript läuft. */
document.documentElement.classList.add("js");

/* Basis-Pfad der Website (wichtig für Seiten im Unterordner produkte/) */
const BASIS = ((document.currentScript && document.currentScript.src) || "").replace(/js\/app\.js(\?.*)?$/, "");
/* Adresse beim Aufruf merken, bevor Supabase einen Link aus einer E-Mail (?code=…) verarbeitet und entfernt */
const START_PARAMETER = new URLSearchParams(location.search + "&" + location.hash.slice(1));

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

/* Ein gemeinsamer Zugang zu Supabase je Seite (Preise lesen und Kundenkonto).
   Die Anmeldung (Token) liegt im localStorage unter „bc-anmeldung“, damit man beim Seitenwechsel
   angemeldet bleibt. Technisch notwendig (§ 25 Abs. 2 Nr. 2 TDDDG). Ohne Anmeldung wird dort nichts
   gespeichert. Namen, Adressen oder E-Mails legt die Website selbst nie im Browser ab. */
const ANMELDE_SCHLUESSEL = "bc-anmeldung";
const lokalerSpeicher = {
  getItem: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
  setItem: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* Speicher gesperrt: Anmeldung gilt nur auf dieser Seite */ } },
  removeItem: (k) => { try { localStorage.removeItem(k); } catch (e) { /* nichts zu tun */ } }
};
let sbClient = null;
function sb() {
  if (!sbClient) {
    const c = window.BC_SUPABASE;
    sbClient = window.supabase.createClient(c.url, c.publishableKey, {
      auth: {
        storage: lokalerSpeicher, storageKey: ANMELDE_SCHLUESSEL,
        persistSession: true, autoRefreshToken: true,
        detectSessionInUrl: true, flowType: "pkce"   // Links aus E-Mails: nur im selben Browser gültig (sicherer)
      }
    });
  }
  return sbClient;
}

// Ergebnis der Anmeldeprüfung in anmeldungStarten(): Session oder null. Die Kasse wartet darauf,
// statt selbst noch einmal zu fragen (sonst konnte sie "nicht angemeldet" melden, obwohl der Kopf
// "Mein Konto" zeigte, z. B. während eine abgelaufene Anmeldung erneuert wurde).
let anmeldungGeprueftSetzen;
const anmeldungGeprueft = new Promise((r) => { anmeldungGeprueftSetzen = r; });

/* Preise sind öffentlich: eigener Zugang OHNE Anmeldung (Rolle anon). So funktioniert der Shop auch,
   wenn eine gespeicherte Anmeldung abgelaufen oder ungültig ist. Speichert nichts im Browser. */
let sbPreisClient = null;
function sbPreise() {
  if (!sbPreisClient) {
    const c = window.BC_SUPABASE;
    sbPreisClient = window.supabase.createClient(c.url, c.publishableKey, {
      auth: { storageKey: "bc-preise-ohne-anmeldung", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
  }
  return sbPreisClient;
}

async function dbAbfragen() {
  const client = sbPreise();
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
    // Technische Angaben für die Fehlersuche (Konsole, F12); enthalten keine Personendaten
    console.warn("Preise nicht geladen:", e && (e.code || e.name), e && e.message, e && e.hint ? e.hint : "");
    messen("exception", { art: "db_nicht_erreichbar" });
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
        statPreisAufAnfrage(d.id);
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
      if (neu > MAX_MENGE) { mengeHinweis.innerHTML = mengeHinweisHtml(); statPreisAufAnfrage(d.id); } else mengeHinweis.textContent = "";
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
    let zusatz = "", hinzu = menge;
    if (vorhanden) {
      const neu = vorhanden.menge + menge;
      hinzu = Math.min(MAX_MENGE, neu) - vorhanden.menge;
      vorhanden.menge = Math.min(MAX_MENGE, neu);
      if (neu > MAX_MENGE) { zusatz = ` ${mengeHinweisText()} Es bleiben ${vorhanden.menge} im Warenkorb.`; statPreisAufAnfrage(d.id); }
    } else {
      korb.push({ id: d.id, name: d.name, art: d.art, menge, bild: d.bild, url: d.url });
    }
    korbSpeichern(korb);
    if (hinzu > 0) messen("add_to_cart", { produkt: d.id, menge: hinzu, wert_netto: preisNetto(d.art, hinzu) });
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
         <button type="button" class="btn btn-demo" id="korb-weiter" aria-disabled="true" aria-describedby="korb-sperre">Demo-Anfrage</button>`
      : `<a class="btn btn-demo" href="${BASIS}kasse.html">Demo-Anfrage</a>`;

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
    const diff = p.menge - vorher;
    if (diff > 0) messen("add_to_cart", { produkt: p.id, menge: diff, wert_netto: preisNetto(p.art, diff) });
    if (diff < 0) messen("remove_from_cart", { produkt: p.id, menge: -diff, wert_netto: preisNetto(p.art, -diff) });
    if (neu > MAX_MENGE) statPreisAufAnfrage(p.id);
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
      messen("remove_from_cart", { produkt: weg.id, menge: weg.menge, wert_netto: preisNetto(weg.art, weg.menge) });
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

  // Prüfregeln: [Feld, Prüfung, Fehlertext]. Jeder Text nennt zuerst Abschnitt und Feld,
  // damit doppelte Felder (Straße, PLZ, Ort bei Rechnungsadresse und Standort) eindeutig sind.
  const RECH = "Rechnungsadresse", STO = "Standort der Ladeinfrastruktur";
  const regeln = [
    ["firma", (v) => v.trim() !== "", "Ihr Unternehmen – Unternehmen: Bitte geben Sie den Namen Ihres Unternehmens ein."],
    ["branche", (v) => v !== "", "Ihr Unternehmen – Branche: Bitte wählen Sie eine Branche (oder „Sonstiges“)."],
    ["vorname", (v) => v.trim() !== "" && v.trim().length <= 70, "Ihr Unternehmen – Vorname: Bitte geben Sie den Vornamen ein (höchstens 70 Zeichen)."],
    ["nachname", (v) => v.trim() !== "" && v.trim().length <= 70, "Ihr Unternehmen – Nachname: Bitte geben Sie den Nachnamen ein (höchstens 70 Zeichen)."],
    ["email", (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()), "Ihr Unternehmen – E-Mail-Adresse: Bitte geben Sie eine gültige Adresse ein, z. B. name@beispiel.de."],
    ["telefon", (v) => v.trim() === "" || /^[+0-9 ()/-]{6,20}$/.test(v.trim()), "Ihr Unternehmen – Telefon: Bitte nur Ziffern, Leerzeichen, +, /, ( ) oder - verwenden (6 bis 20 Zeichen)."],
    ["rech-strasse", (v) => v.trim() !== "", `${RECH} – Straße und Hausnummer: Bitte ausfüllen.`],
    ["rech-plz", (v) => /^\d{5}$/.test(v.trim()), `${RECH} – Postleitzahl: Bitte genau 5 Ziffern eingeben, z. B. 97070.`],
    ["rech-ort", (v) => v.trim() !== "", `${RECH} – Ort: Bitte ausfüllen.`],
    ["strasse", (v) => v.trim() !== "", `${STO} – Straße und Hausnummer: Bitte ausfüllen.`],
    ["plz", (v) => /^\d{5}$/.test(v.trim()), `${STO} – Postleitzahl: Bitte genau 5 Ziffern eingeben, z. B. 97070.`],
    ["ort", (v) => v.trim() !== "", `${STO} – Ort: Bitte ausfüllen.`],
    ["parkplaetze", (v) => v.trim() === "" || /^\d{1,5}$/.test(v.trim()), `${STO} – Anzahl Parkplätze: Bitte eine ganze Zahl ab 0 eingeben oder das Feld leer lassen.`],
    ["malo", (v) => v.trim() === "" || /^\d{11,12}$/.test(v.replace(/\s/g, "")), "Netzanschluss – MaLo-ID: Sie hat 11 oder 12 Ziffern. Lassen Sie das Feld leer, wenn Sie sie nicht kennen."],
    ["melo", (v) => v.trim() === "" || /^DE[0-9A-Z]{31}$/.test(v.replace(/\s/g, "").toUpperCase()), "Netzanschluss – MeLo-ID: Sie hat 33 Zeichen und beginnt mit DE. Lassen Sie das Feld leer, wenn Sie sie nicht kennen."]
  ];

  // Checkbox „Der Standort ist die Rechnungsadresse“: übernimmt die Werte und hält sie gleich,
  // solange der Haken gesetzt ist (Standortfelder dann schreibgeschützt)
  const gleich = document.getElementById("gleich-rechnung");
  const paare = [["rech-strasse", "strasse"], ["rech-plz", "plz"], ["rech-ort", "ort"]];
  function standortAbgleichen() {
    paare.forEach(([von, nach]) => {
      const ziel = document.getElementById(nach);
      if (gleich.checked) { ziel.value = document.getElementById(von).value; ziel.readOnly = true; }
      else ziel.readOnly = false;
    });
  }
  if (gleich) {
    gleich.addEventListener("change", () => {
      standortAbgleichen();
      ansage(gleich.checked ? "Straße, Postleitzahl und Ort des Standorts wurden aus der Rechnungsadresse übernommen." : "Sie können den Standort jetzt selbst eintragen.");
      form.dispatchEvent(new Event("input"));
    });
    paare.forEach(([von]) => document.getElementById(von).addEventListener("input", () => { if (gleich.checked) standortAbgleichen(); }));
  }

  function pruefen() {
    const fehler = [];
    regeln.forEach(([name, ok, text]) => {
      const el = document.getElementById(name);
      if (ok(el.value)) fehlerLoeschen(el); else { fehlerSetzen(el, text); fehler.push([el.id, text]); }
    });
    const modellText = "Gewünschtes Modell: Bitte wählen Sie ein Modell.";
    if (wert("modell")) fehlerLoeschen(modellGruppe);
    else { fehlerSetzen(modellGruppe, modellText); fehler.push(["modell-epc", modellText]); }
    const b2b = document.getElementById("unternehmen");
    const b2bText = "Prüfen und absenden: Bitte bestätigen Sie, dass Sie für ein Unternehmen anfragen.";
    if (b2b.checked) fehlerLoeschen(b2b);
    else { fehlerSetzen(b2b, b2bText); privatHinweis(document.getElementById("unternehmen-fehler")); fehler.push(["unternehmen", b2bText, true]); }
    return fehler;
  }

  // Zusatz für Privatpersonen: Link zum Kontaktformular (als Element erzeugt, nicht als HTML-Text)
  function privatHinweis(ziel) {
    if (!ziel) return;
    const satz = document.createElement("span");
    satz.className = "privat-hinweis";
    satz.append(" Sie sind eine Privatperson? Dann nutzen Sie bitte unser ");
    const a = document.createElement("a");
    a.href = BASIS + "kontakt.html";
    a.textContent = "Kontaktformular";
    satz.append(a, ".");
    ziel.append(satz);
  }

  // Fehlerliste oben im Formular: zeigt nur, was noch fehlt
  function fehlerlisteZeigen(fehler) {
    fehlerBox.hidden = fehler.length === 0;
    const ul = fehlerBox.querySelector("ul");
    ul.innerHTML = fehler.map(([id, t]) => `<li><a href="#${id}">${esc(t)}</a></li>`).join("");
    fehler.forEach(([, , privat], i) => { if (privat) privatHinweis(ul.children[i]); });
    fehlerBox.querySelector("h2").textContent = fehler.length === 1 ? "Bitte prüfen Sie 1 Angabe" : `Bitte prüfen Sie ${fehler.length} Angaben`;
  }

  let schonGeprueft = false;
  const nachpruefen = () => { if (schonGeprueft) fehlerlisteZeigen(pruefen()); };
  form.addEventListener("input", nachpruefen);
  form.addEventListener("change", nachpruefen);

  // Angemeldet? Dann wird die Anfrage im Kundenkonto gespeichert (R29); sonst nur PDF.
  // Angemeldet: kein Hinweis (Wunsch 04.12.2026). Nicht angemeldet: Hinweis mit Link zur Anmeldung.
  // Während der Prüfung steht nichts da, damit kein falscher Text aufblitzt.
  const kontoHinweis = document.createElement("p");
  kontoHinweis.className = "hinweis-box mt-15";
  kontoHinweis.id = "kasse-konto";
  kontoHinweis.hidden = true;
  kontoHinweis.innerHTML = "Sie sind nicht angemeldet: Die Anfrage wird nicht gespeichert, Sie erhalten sie als PDF. Mit Kundenkonto sehen Sie Ihre Anfragen später in Mein Konto: <a href=\"" + BASIS + "anmelden.html\">Anmelden</a>.";
  fehlerBox.insertAdjacentElement("beforebegin", kontoHinweis);
  anmeldungGeprueft.then((s) => {
    kontoHinweis.hidden = Boolean(s);
    if (!s) return;
    // leere Felder aus dem Konto vorbelegen (nur im Formular, nichts wird im Browser gespeichert)
    const meta = s.user.user_metadata || {};
    const txt = (x) => (typeof x === "string" ? x.trim().slice(0, 70) : "");
    if (txt(meta.vorname) && !wert("vorname")) form.elements.vorname.value = txt(meta.vorname);
    if (txt(meta.nachname) && !wert("nachname")) form.elements.nachname.value = txt(meta.nachname);
    if (s.user.email && !wert("email")) form.elements.email.value = s.user.email;
  });
  document.addEventListener("bc:abgemeldet", () => { kontoHinweis.hidden = false; });

  // Eingaben für Speichern und PDF (nur im Arbeitsspeicher, nie im Browser-Speicher)
  function anfrageDaten() {
    const w = (n) => wert(n).trim();
    return {
      firma: w("firma"), branche: w("branche"), anrede: w("anrede"), vorname: w("vorname"), nachname: w("nachname"),
      email: w("email"), telefon: w("telefon"),
      rechnung: { strasse: w("rech-strasse"), plz: w("rech-plz"), ort: w("rech-ort") },
      standort: { strasse: w("strasse"), plz: w("plz"), ort: w("ort") },
      parkplaetze: w("parkplaetze"), malo: w("malo").replace(/\s/g, ""), melo: w("melo").replace(/\s/g, "").toUpperCase(),
      modellCode: wert("modell"), modell: modellNamen[wert("modell")] || "", nachricht: w("nachricht"),
      positionen: korb.map((p) => ({ slug: p.id, name: produktName(p), art: p.art, menge: p.menge }))
    };
  }
  const fuerDatenbank = (d) => ({
    firma: d.firma, branche: d.branche, anrede: d.anrede, vorname: d.vorname, nachname: d.nachname, email: d.email, telefon: d.telefon,
    rech_strasse: d.rechnung.strasse, rech_plz: d.rechnung.plz, rech_ort: d.rechnung.ort,
    strasse: d.standort.strasse, plz: d.standort.plz, ort: d.standort.ort,
    parkplaetze: d.parkplaetze, malo: d.malo, melo: d.melo, modell: d.modellCode, nachricht: d.nachricht,
    positionen: d.positionen.map((p) => ({ slug: p.slug, menge: p.menge }))
  });

  let sendet = false;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (sendet) return;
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
       Die Anfrage geht verschlüsselt an den Server und wird dort gespeichert, auch für Gäste.
       Der Server rechnet die Preise, erstellt das Angebot als PDF und versendet es per E-Mail.
       In der Demo: angemeldete Kunden speichern über anfrage_speichern() (R29), es wird keine E-Mail versendet. */
    const daten = anfrageDaten();
    const knopfText = absenden.textContent;
    sendet = true;
    absenden.setAttribute("aria-disabled", "true");
    absenden.textContent = "Wird gesendet …";
    ansage("Ihre Anfrage wird gesendet …");
    let nummer = null, speicherFehler = null;
    try {
      const sitzung = await aktuelleSitzung();
      if (sitzung) {
        const r = await mitFrist(sb().rpc("anfrage_speichern", { p_anfrage: fuerDatenbank(daten) }));
        if (r.error) throw abfrageFehler(r);
        nummer = r.data && r.data.bestellnummer;
        if (!nummer) throw { code: "42501", message: "Die Anfrage wurde nicht gespeichert." };
      }
    } catch (f) {
      speicherFehler = f;
    }
    sendet = false;
    if (speicherFehler) {
      absenden.removeAttribute("aria-disabled");
      absenden.textContent = knopfText;
      const text = "Die Anfrage konnte nicht gespeichert werden: " + adminFehlerText(speicherFehler);
      fehlerBox.hidden = false;
      fehlerBox.querySelector("h2").textContent = "Das hat nicht geklappt";
      fehlerBox.querySelector("ul").innerHTML = `<li>${esc(text)}</li>`;
      fehlerBox.focus();
      melde(text);
      return;
    }
    const gespeichert = Boolean(nummer);
    messen("purchase", { wert_netto: korbNetto(korb), positionen: korb.length });   // nie die Anfragenummer
    if (!nummer) nummer = "DEMO-A-" + new Date().toISOString().slice(0, 10).replace(/-/g, "") + "-" + Math.floor(1000 + Math.random() * 9000);
    Object.assign(daten, { nummer, datum: new Date(), gespeichert });

    app.innerHTML = `<div class="bestaetigung">
        <h2 id="bestaetigung-titel" tabindex="-1">Vielen Dank! Ihre Demo-Anfrage ist eingegangen.</h2>
        <p><strong>Anfragenummer:</strong> ${esc(nummer)}</p>
        <ul class="liste-punkte">${postenHtml()}</ul>
        ${uebersichtHtml(korb)}
        <p><strong>Gewünschtes Modell:</strong> ${esc(daten.modell)}</p>
        <p>Im Echtbetrieb klären wir zuerst die Details mit Ihnen. Danach erhalten Sie das Angebot innerhalb von 14 Tagen.</p>
        <p class="demo-hinweis">${gespeichert
          ? "Demo: Die Anfrage ist in Ihrem Kundenkonto gespeichert. Es wurde keine E-Mail versendet, es entsteht kein Vertrag. Der Warenkorb ist geleert."
          : "Demo: Ohne Anmeldung wurde nichts gespeichert und nichts gesendet. Es entsteht kein Vertrag. Der Warenkorb ist geleert."}</p>
        <div class="knopfreihe mt-1">
          <button class="btn btn-dunkel" type="button" id="anfrage-pdf">Anfrage als PDF herunterladen</button>
          ${gespeichert ? `<a class="btn btn-hell-rand" href="${BASIS}konto.html">Zu Mein Konto</a>` : ""}
        </div>
        <p class="textlinks"><a href="${BASIS}index.html">Zur Startseite</a> <a href="${BASIS}loesungen.html">Unsere Leistungen</a></p>
      </div>`;
    document.getElementById("anfrage-pdf").addEventListener("click", () => anfragePdfLaden(daten));
    korbLeeren();
    document.querySelectorAll(".fortschritt li").forEach((li, i) => {
      if (i < 2 && !li.classList.contains("erledigt")) {
        li.classList.add("erledigt");
        li.insertAdjacentHTML("beforeend", '<span class="sr-only"> (erledigt)</span>');
      }
      if (i === 2) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
    document.getElementById("bestaetigung-titel").focus();
    ansage(`Demo-Anfrage abgeschlossen. Anfragenummer ${nummer}. ${gespeichert ? "Gespeichert in Ihrem Kundenkonto." : "Nicht gespeichert."} Die PDF können Sie jetzt herunterladen.`);
  });
})();

/* 10a. Anmeldung prüfen und PDF der Anfrage (R30) --------------
   Die PDF entsteht im Browser (eigene kleine Funktion, keine Bibliothek, kein Server).
   Sie ist NICHT das Angebots-PDF des Echtbetriebs. Nichts wird gespeichert. */
async function aktuelleSitzung() {
  if (!dbEingerichtet() || !window.supabase) return null;
  try {
    const r = await mitFrist(sb().auth.getSession());
    return (r && r.data && r.data.session) || null;
  } catch (e) {
    return null;
  }
}

// Text in die PDF-Zeichentabelle (WinAnsi) übersetzen; Klammern und Backslash maskieren
const PDF_SONDERZEICHEN = { "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "–": 0x96, "—": 0x97 };
function pdfText(s) {
  let aus = "";
  for (const z of String(s)) {
    const c = z.codePointAt(0);
    const b = PDF_SONDERZEICHEN[z] !== undefined ? PDF_SONDERZEICHEN[z] : (c < 256 ? c : 63);   // 63 = „?“
    aus += (b === 0x28 || b === 0x29 || b === 0x5c ? "\\" : "") + String.fromCharCode(b);
  }
  return aus;
}
// Zeilen umbrechen (Helvetica: mittlere Zeichenbreite etwa 0,53 × Schriftgröße, eher großzügig gerechnet)
function pdfUmbrechen(text, groesse, breite) {
  const max = Math.max(10, Math.floor(breite / (groesse * 0.53)));
  const zeilen = [];
  String(text).split("\n").forEach((absatz) => {
    let zeile = "";
    absatz.split(/\s+/).forEach((wort) => {
      while (wort.length > max) { if (zeile) { zeilen.push(zeile); zeile = ""; } zeilen.push(wort.slice(0, max)); wort = wort.slice(max); }
      if ((zeile + " " + wort).trim().length > max) { zeilen.push(zeile); zeile = wort; } else zeile = (zeile + " " + wort).trim();
    });
    zeilen.push(zeile);
  });
  return zeilen;
}
// Bausteine: { t: Text, g: Größe, fett, farbe: [r,g,b], vor: Abstand davor }
function pdfErzeugen(bausteine, fusszeile) {
  const B = 595, H = 842, RAND = 56, BREITE = B - 2 * RAND;
  const seiten = [];
  let inhalt = "", y = H - RAND;
  const neueSeite = () => { if (inhalt) seiten.push(inhalt); inhalt = ""; y = H - RAND; };
  bausteine.forEach((b) => {
    const g = b.g || 10, lh = g * 1.35;
    if (b.linie) {
      y -= (b.vor || 4);
      inhalt += `0.82 0.28 0.06 RG 1 w ${RAND} ${y.toFixed(1)} m ${B - RAND} ${y.toFixed(1)} l S\n`;
      y -= 8;
      return;
    }
    y -= (b.vor || 0);
    const farbe = b.farbe || [0.086, 0.047, 0.157];
    pdfUmbrechen(b.t, g, BREITE - (b.einzug || 0)).forEach((z) => {
      if (y - lh < RAND + 20) neueSeite();
      y -= lh;
      inhalt += `BT /${b.fett ? "F2" : "F1"} ${g} Tf ${farbe.map((x) => x.toFixed(3)).join(" ")} rg ${RAND + (b.einzug || 0)} ${y.toFixed(1)} Td (${pdfText(z)}) Tj ET\n`;
    });
  });
  neueSeite();
  // Fußzeile mit Seitenzahl
  const n = seiten.length;
  const fertig = seiten.map((s, i) => s + `BT /F1 8 Tf 0.3 0.3 0.3 rg ${RAND} 30 Td (${pdfText(`${fusszeile} · Seite ${i + 1} von ${n}`)}) Tj ET\n`);
  // PDF-Objekte: 1 Katalog, 2 Seitenliste, 3/4 Schriften, danach je Seite Inhalt und Seite
  const objekte = [];
  objekte[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objekte[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objekte[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  const kinder = [];
  fertig.forEach((s, i) => {
    const inhaltNr = 5 + i * 2, seiteNr = 6 + i * 2;
    // Der letzte Zeilenumbruch gehört zu "endstream", nicht zur Länge
    objekte[inhaltNr] = `<< /Length ${s.length - 1} >>\nstream\n${s}endstream`;
    objekte[seiteNr] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${B} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${inhaltNr} 0 R >>`;
    kinder.push(`${seiteNr} 0 R`);
  });
  objekte[2] = `<< /Type /Pages /Kids [${kinder.join(" ")}] /Count ${n} >>`;
  let pdf = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const versatz = [];
  for (let i = 1; i < objekte.length; i++) {
    versatz[i] = pdf.length;
    pdf += `${i} 0 obj\n${objekte[i]}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${objekte.length}\n0000000000 65535 f \n` + versatz.slice(1).map((v) => String(v).padStart(10, "0") + " 00000 n \n").join("");
  pdf += `trailer\n<< /Size ${objekte.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xff;   // jedes Zeichen ist genau ein Byte
  return new Blob([bytes], { type: "application/pdf" });
}

const ANREDE_TEXT = { frau: "Frau", herr: "Herr", divers: "" };
// Inhalt der PDF zur Anfrage (Angaben wie eingegeben, Preise = aktuelle Demo-Preise)
function anfragePdfBausteine(d) {
  const ORANGE = [0.82, 0.28, 0.06];
  const datum = (d.datum instanceof Date ? d.datum : new Date(d.datum)).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  const zeile = (beschriftung, wert) => ({ t: `${beschriftung}: ${wert || "keine Angabe"}`, einzug: 0 });
  const titel = (t) => ({ t, g: 12, fett: true, vor: 10 });
  const pos = d.positionen || [];
  const netto = pos.reduce((s, p) => s + preisNetto(p.art, p.menge), 0);
  const b = [
    { t: "BESSCharger GmbH", g: 11, fett: true },
    { t: "Demo-Anfrage", g: 20, fett: true, vor: 4 },
    { t: "DEMO: keine echte Bestellung. Unverbindliche Anfrage, es entsteht kein Vertrag. Demo-Entwurf, rechtlich prüfen lassen.", g: 9, fett: true, farbe: ORANGE, vor: 4 },
    { linie: true, vor: 6 },
    zeile("Anfragenummer", d.nummer),
    zeile("Datum", datum),
    zeile("Gespeichert", d.gespeichert ? "ja, im Kundenkonto (Mein Konto)" : "nein (ohne Anmeldung, nur diese PDF)"),
    titel("Unternehmen"),
    zeile("Unternehmen", d.firma),
    zeile("Branche", d.branche),
    titel("Ansprechperson"),
    zeile("Anrede", ANREDE_TEXT[d.anrede] || ""),
    zeile("Vorname", d.vorname),
    zeile("Nachname", d.nachname),
    zeile("E-Mail", d.email),
    zeile("Telefon", d.telefon),
    titel("Rechnungsadresse"),
    { t: `${d.rechnung.strasse}, ${d.rechnung.plz} ${d.rechnung.ort}` },
    titel("Standort der Ladeinfrastruktur"),
    { t: `${d.standort.strasse}, ${d.standort.plz} ${d.standort.ort}` },
    zeile("Anzahl Parkplätze", d.parkplaetze),
    zeile("MaLo-ID", d.malo),
    zeile("MeLo-ID", d.melo),
    titel("Gewünschtes Modell"),
    { t: d.modell || "keine Angabe" }
  ];
  if (d.nachricht) b.push(titel("Nachricht"), { t: d.nachricht });
  b.push(titel("Produkte (Demo-Preise netto)"));
  pos.forEach((p) => {
    const kwh = speicherKwh(p.art, p.menge);
    b.push({ t: `${p.menge} × ${p.name}: ${euro.format(preisNetto(p.art, p.menge))} netto` },
           { t: `${punkteText(p.art, p.menge)}${kwh ? ` · Speicher ${kwh} kWh (${kabinettText(p.art, p.menge)})` : " · ohne Speicher"}`, g: 9, einzug: 14 });
  });
  b.push(
    { t: `Ladesäulen: ${pos.reduce((s, p) => s + p.menge, 0)} · Ladepunkte: ${pos.reduce((s, p) => s + ladepunkte(p.art, p.menge), 0)} · Speicher gesamt: ${pos.reduce((s, p) => s + speicherKwh(p.art, p.menge), 0)} kWh`, vor: 6 },
    { t: `Summe netto: ${euro.format(netto)}`, fett: true, vor: 4 },
    { t: `MwSt. ${mwstText()}: ${euro.format(mwstBetrag(netto))}` },
    { t: `Gesamt inkl. MwSt.: ${euro.format(preisBrutto(netto))}`, fett: true },
    { t: `Demo-Preise, Stand ${new Date().toLocaleDateString("de-DE")}. Nicht enthalten: Dienstleistungen (Installation, Netzanmeldung, Sonstiges); sie folgen mit dem Angebot.`, g: 9, vor: 4 },
    titel("Wie geht es weiter?"),
    { t: "Im Echtbetrieb klären wir zuerst die Details mit Ihnen (z. B. Standort und Netzanschluss). Danach senden wir Ihnen das Angebot innerhalb von 14 Tagen zu. In dieser Demo wird nichts versendet." }
  );
  return b;
}
function anfragePdfLaden(daten) {
  try {
    const blob = pdfErzeugen(anfragePdfBausteine(daten), "BESSCharger GmbH (Demo), [ADRESSE], Würzburg, [TELEFON], [E-MAIL]");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Demo-Anfrage-${String(daten.nummer).replace(/[^A-Za-z0-9-]/g, "")}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    melde("Die PDF wird heruntergeladen.");
    messen("file_download", { art: "anfrage_pdf" });
  } catch (e) {
    melde("Die PDF konnte nicht erstellt werden. Bitte versuchen Sie es erneut.");
  }
}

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
    messen("generate_lead", { methode: "kontakt" });   // nur das Ereignis, nie die Eingaben
    status.textContent = "Demo: Ihre Nachricht wurde nicht gesendet und nicht gespeichert.";
    melde("Demo: Nachricht nicht gesendet. Es wurden keine Daten gespeichert.", null, { stumm: true });
  });
})();

/* 13. Kundenkonto (Supabase Auth) ---------------------------
   Registrieren (Vorname, Nachname, E-Mail, Passwort), Anmelden, Passwort vergessen und neu, Mein Konto.
   Die Zeile in „konto“ (Rolle BESTELLER) legt die Datenbank bei der Registrierung selbst an (Trigger).
   Vor- und Nachname gehen als Registrierungsangaben (user_metadata) mit und bleiben in Supabase Auth.
   Fehler: am Feld und in der Liste oben (sichtbar), Fokus auf die Liste (wird vorgelesen) und Toast.
   Meldungen verraten nie, ob eine E-Mail-Adresse registriert ist. */
const KONTO_SEITEN = ["anmelden.html", "registrieren.html", "passwort-vergessen.html", "passwort-neu.html"];
const SEITE = location.pathname.split("/").pop() || "index.html";
const PASSWORT_MIN = 8;
const PASSWORT_MAX = 72;                         // Grenze von Supabase Auth
const AUTH_FRIST_MS = 15000;
const EMAIL_MUSTER = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TELEFON_MUSTER = /^[0-9 +()/-]{6,20}$/;    // wie die Prüfung in der Datenbank
const PLZ_MUSTER = /^\d{5}$/;
const feldWert = (id) => { const el = document.getElementById(id); return el ? el.value : ""; };

// Kopf: „Anmelden“ oder „Mein Konto“ (Wort erst ab 1241 px sichtbar, sonst nur für Screenreader)
function kontoKopf(angemeldet) {
  document.querySelectorAll("[data-konto-link]").forEach((a) => {
    a.href = BASIS + (angemeldet ? "konto.html" : "anmelden.html");
    const text = a.querySelector("[data-konto-text]");
    if (text) text.textContent = angemeldet ? "Mein Konto" : "Anmelden";
    a.title = angemeldet ? "Mein Konto" : "Anmelden";   // Tooltip; das Wort selbst ist nur für Screenreader da
    const aktiv = angemeldet ? SEITE === "konto.html" : KONTO_SEITEN.includes(SEITE);
    if (aktiv) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
}

// Höchstens AUTH_FRIST_MS warten, dann gilt die Verbindung als gestört
function mitFrist(versprechen) {
  let uhr;
  const frist = new Promise((_, nein) => {
    uhr = setTimeout(() => nein(Object.assign(new Error("Zeitüberschreitung"), { code: "frist" })), AUTH_FRIST_MS);
  });
  return Promise.race([versprechen, frist]).finally(() => clearTimeout(uhr));
}
// Fehler einer Datenbank-Abfrage mit HTTP-Status (Status 0 = keine Verbindung)
const abfrageFehler = (antwort) => Object.assign({}, antwort.error, { status: antwort.status });

// Fehler von Supabase in verständliches Deutsch übersetzen
function kontoFehlerText(f) {
  const code = (f && f.code) || "";
  const texte = {
    invalid_credentials: "E-Mail-Adresse oder Passwort stimmen nicht. Bitte prüfen Sie Ihre Eingabe.",
    email_not_confirmed: "Ihre E-Mail-Adresse ist noch nicht bestätigt. Bitte öffnen Sie den Link in unserer E-Mail.",
    weak_password: `Das Passwort ist zu schwach. Bitte nehmen Sie mindestens ${PASSWORT_MIN} Zeichen, am besten mit Zahlen und Sonderzeichen.`,
    same_password: "Das neue Passwort muss sich vom bisherigen unterscheiden.",
    over_request_rate_limit: "Zu viele Versuche. Bitte warten Sie eine Minute und versuchen Sie es dann erneut.",
    over_email_send_rate_limit: "Gerade wurden zu viele E-Mails verschickt. Bitte versuchen Sie es später erneut.",
    email_address_invalid: "Diese E-Mail-Adresse wird nicht angenommen. Bitte prüfen Sie die Schreibweise.",
    signup_disabled: "Die Registrierung ist derzeit abgeschaltet.",
    user_banned: "Dieses Kundenkonto ist gesperrt. Bitte wenden Sie sich an uns.",
    otp_expired: "Der Link ist abgelaufen oder wurde schon benutzt. Bitte fordern Sie einen neuen an.",
    access_denied: "Der Link ist abgelaufen oder ungültig. Bitte fordern Sie einen neuen an.",
    session_not_found: "Ihre Anmeldung ist abgelaufen. Bitte melden Sie sich erneut an.",
    refresh_token_not_found: "Ihre Anmeldung ist abgelaufen. Bitte melden Sie sich erneut an.",
    reauthentication_needed: "Aus Sicherheitsgründen melden Sie sich bitte erneut an und ändern das Passwort dann.",
    "23514": "Eine Angabe hat nicht das erwartete Format. Bitte prüfen Sie Ihre Eingaben.",
    "22001": "Eine Angabe ist zu lang. Bitte kürzen Sie sie.",
    "42501": "Dafür fehlt die Berechtigung. Bitte melden Sie sich erneut an."
  };
  if (texte[code]) return texte[code];
  if (f && f.status === 429) return texte.over_request_rate_limit;
  if (code === "frist" || (f && (f.name === "AuthRetryableFetchError" || f.status === 0 || f instanceof TypeError))) {
    return "Keine Verbindung zum Server. Bitte prüfen Sie Ihre Internetverbindung und versuchen Sie es erneut.";
  }
  return "Das hat leider nicht geklappt. Bitte versuchen Sie es später erneut.";
}

// Fehlerliste oben: Einträge mit Feld (Link dorthin) oder ohne (Fehler vom Server)
function kontoFehlerliste(eintraege, titel, fokus = true, box = document.getElementById("fehlerliste")) {
  if (!box) return;
  box.hidden = eintraege.length === 0;
  box.querySelector("h2").textContent = titel || (eintraege.length === 1 ? "Bitte prüfen Sie 1 Angabe" : `Bitte prüfen Sie ${eintraege.length} Angaben`);
  box.querySelector("ul").innerHTML = eintraege.map(([id, t]) => (id ? `<li><a href="#${id}">${esc(t)}</a></li>` : `<li>${esc(t)}</li>`)).join("");
  if (eintraege.length && fokus) box.focus();
}
// Regeln: [Feld-ID, Prüfung(Wert), Fehlertext]
function felderPruefen(regeln) {
  const fehler = [];
  regeln.forEach(([id, ok, text]) => {
    const el = document.getElementById(id);
    if (ok(el.value)) fehlerLoeschen(el); else { fehlerSetzen(el, text); fehler.push([id, text]); }
  });
  return fehler;
}

// Gemeinsamer Ablauf: prüfen, Button während der Anfrage sperren, Fehler anzeigen
function kontoFormular(form, regeln, aktion, box = document.getElementById("fehlerliste"), fehlerText = kontoFehlerText) {
  if (!form) return;
  const knopf = form.querySelector('button[type="submit"]');
  const knopfText = knopf.textContent;
  let geprueft = false, laeuft = false;
  form.addEventListener("input", () => { if (geprueft) kontoFehlerliste(felderPruefen(regeln), null, false, box); });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (laeuft) return;
    geprueft = true;
    const fehler = felderPruefen(regeln);
    kontoFehlerliste(fehler, null, true, box);
    if (fehler.length) {
      melde(fehler.length === 1 ? "Bitte prüfen Sie 1 Angabe. Die Liste steht oben im Formular." : `Bitte prüfen Sie ${fehler.length} Angaben. Die Liste steht oben im Formular.`, null, { stumm: true });
      return;
    }
    laeuft = true;
    knopf.setAttribute("aria-disabled", "true");
    knopf.textContent = "Bitte warten …";
    ansage("Bitte warten …");
    try {
      await aktion();
    } catch (f) {
      const text = (f && f.teil ? f.teil + " " : "") + fehlerText(f);
      kontoFehlerliste([[null, text]], "Das hat nicht geklappt", true, box);
      melde(text);   // ersetzt die Ansage „Bitte warten …“
    } finally {
      laeuft = false;
      knopf.removeAttribute("aria-disabled");
      knopf.textContent = knopfText;
    }
  });
}

// „Passwort anzeigen“ (hilft beim Eintippen, WCAG 3.3.8)
document.querySelectorAll("[data-passwort-zeigen]").forEach((cb) => {
  const feld = document.getElementById(cb.dataset.passwortZeigen);
  if (feld) cb.addEventListener("change", () => { feld.type = cb.checked ? "text" : "password"; });
});

// Ergebnis anzeigen (ersetzt das Formular); mit Fokus nach einer Aktion, ohne Fokus beim Laden der Seite
function kontoErgebnis(ziel, titel, text, linksHtml, fokus = true) {
  ziel.innerHTML = `<div class="bestaetigung">
      <h2 id="ergebnis-titel" tabindex="-1">${esc(titel)}</h2>
      <p>${esc(text)}</p>
      ${linksHtml || ""}
    </div>`;
  if (fokus) document.getElementById("ergebnis-titel").focus();
  ansage(`${titel} ${text}`);
}
const knopfLink = (datei, text, art = "btn-dunkel") => `<a class="btn ${art}" href="${BASIS}${datei}">${esc(text)}</a>`;

function kontoNichtEingerichtet() {
  const ziel = document.getElementById("konto-bereich") || document.getElementById("konto-app") || document.getElementById("admin-app");
  if (ziel) ziel.innerHTML = '<p class="hinweis-box">In dieser Demo ist das Kundenkonto gerade nicht verfügbar (keine Verbindung zur Datenbank eingerichtet).</p>';
}
function bereitsAngemeldet() {
  const box = document.getElementById("fehlerliste");
  if (box) box.insertAdjacentHTML("beforebegin", `<p class="hinweis-box mt-15">Sie sind bereits angemeldet. <a href="${BASIS}konto.html">Zu Mein Konto</a></p>`);
}

/* Seite „Anmelden“ */
function seiteAnmelden({ session }) {
  if (session) bereitsAngemeldet();
  kontoFormular(document.getElementById("anmelden-form"), [
    ["a-email", (v) => EMAIL_MUSTER.test(v.trim()), "Bitte geben Sie Ihre E-Mail-Adresse ein, z. B. name@beispiel.de."],
    ["a-passwort", (v) => v !== "", "Bitte geben Sie Ihr Passwort ein."]
  ], async () => {
    const { error } = await mitFrist(sb().auth.signInWithPassword({ email: feldWert("a-email").trim(), password: feldWert("a-passwort") }));
    if (error) throw error;
    messen("login");
    statSenden(true);
    location.href = BASIS + "konto.html";
  });
}

/* Seite „Registrieren“: Namen gehen als Registrierungsangaben mit, das Konto legt die Datenbank an */
function seiteRegistrieren({ session }) {
  if (session) bereitsAngemeldet();
  const bereich = document.getElementById("konto-bereich");
  kontoFormular(document.getElementById("registrieren-form"), [
    ["r-vorname", (v) => v.trim() !== "" && v.trim().length <= 70, "Bitte geben Sie Ihren Vornamen ein (höchstens 70 Zeichen)."],
    ["r-nachname", (v) => v.trim() !== "" && v.trim().length <= 70, "Bitte geben Sie Ihren Nachnamen ein (höchstens 70 Zeichen)."],
    ["r-email", (v) => EMAIL_MUSTER.test(v.trim()), "Bitte geben Sie eine gültige E-Mail-Adresse ein, z. B. name@beispiel.de."],
    ["r-passwort", (v) => v.length >= PASSWORT_MIN && v.length <= PASSWORT_MAX, `Das Passwort braucht mindestens ${PASSWORT_MIN} und höchstens ${PASSWORT_MAX} Zeichen.`]
  ], async () => {
    const { data, error } = await mitFrist(sb().auth.signUp({
      email: feldWert("r-email").trim(),
      password: feldWert("r-passwort"),
      options: {
        data: { vorname: feldWert("r-vorname").trim(), nachname: feldWert("r-nachname").trim() },
        emailRedirectTo: BASIS + "konto.html"
      }
    }));
    if (error) throw error;
    messen("sign_up");
    if (data && data.session) { statSenden(true); location.href = BASIS + "konto.html"; return; }   // Bestätigung in Supabase abgeschaltet
    kontoErgebnis(bereich, "Fast geschafft: Bitte bestätigen Sie Ihre E-Mail-Adresse.",
      "Wir haben Ihnen eine E-Mail mit einem Link geschickt, falls diese Adresse noch nicht registriert ist. Öffnen Sie den Link bitte im selben Browser, er ist nur kurze Zeit gültig. Keine E-Mail erhalten? Bitte sehen Sie auch im Spam-Ordner nach.",
      `<p class="textlinks">${knopfLink("anmelden.html", "Zur Anmeldung")}</p>`);
  });
}

/* Seite „Passwort vergessen“: Antwort immer gleich, egal ob die Adresse registriert ist */
function seiteVergessen() {
  const bereich = document.getElementById("konto-bereich");
  kontoFormular(document.getElementById("vergessen-form"), [
    ["v-email", (v) => EMAIL_MUSTER.test(v.trim()), "Bitte geben Sie eine gültige E-Mail-Adresse ein, z. B. name@beispiel.de."]
  ], async () => {
    const { error } = await mitFrist(sb().auth.resetPasswordForEmail(feldWert("v-email").trim(), { redirectTo: BASIS + "passwort-neu.html" }));
    if (error) throw error;
    kontoErgebnis(bereich, "Bitte sehen Sie in Ihr Postfach.",
      "Falls zu dieser Adresse ein Kundenkonto besteht, haben wir Ihnen einen Link geschickt. Öffnen Sie ihn bitte im selben Browser, er ist nur kurze Zeit gültig.",
      `<p class="textlinks">${knopfLink("anmelden.html", "Zur Anmeldung")}</p>`);
  });
}

/* Seite „Neues Passwort“: nur über den Link aus der E-Mail (danach ist man angemeldet) */
function seitePasswortNeu({ session, linkFehler, kamMitCode }) {
  const bereich = document.getElementById("konto-bereich");
  if (!session || !kamMitCode) {
    const text = linkFehler ? kontoFehlerText({ code: linkFehler })
      : kamMitCode ? "Der Link konnte nicht verwendet werden. Bitte öffnen Sie ihn im selben Browser, in dem Sie ihn angefordert haben, oder fordern Sie einen neuen an."
      : "Ein neues Passwort legen Sie über den Link aus unserer E-Mail fest. Bitte fordern Sie zuerst einen Link an.";
    kontoErgebnis(bereich, "Kein gültiger Link", text, `<p class="textlinks">${knopfLink("passwort-vergessen.html", "Link anfordern")}</p>`, false);
    return;
  }
  kontoFormular(document.getElementById("passwort-neu-form"), [
    ["n-passwort", (v) => v.length >= PASSWORT_MIN && v.length <= PASSWORT_MAX, `Das Passwort braucht mindestens ${PASSWORT_MIN} und höchstens ${PASSWORT_MAX} Zeichen.`]
  ], async () => {
    const { error } = await mitFrist(sb().auth.updateUser({ password: feldWert("n-passwort") }));
    if (error) throw error;
    kontoErgebnis(bereich, "Ihr Passwort ist geändert.", "Sie sind jetzt angemeldet.",
      `<p class="textlinks">${knopfLink("konto.html", "Zu Mein Konto")}</p>`);
  });
}

/* Seite „Mein Konto“: Name und E-Mail; Telefon und Adressen ändern, sobald Ansprechperson und Unternehmen da sind */
async function kontoDatenLaden(kontoId) {
  const k = await mitFrist(sb().from("konto").select("ansprechperson_id,rolle(code)").eq("konto_id", kontoId).maybeSingle());
  if (k.error) throw abfrageFehler(k);
  if (!k.data) return { konto: false, person: null, admin: false };
  const admin = Boolean(k.data.rolle && k.data.rolle.code === "ADMIN");
  if (!k.data.ansprechperson_id) return { konto: true, person: null, admin };
  const a = await mitFrist(sb().from("ansprechperson")
    .select("ansprechperson_id,telefon,kunde(kunde_id,firmenname,branche(bezeichnung),rechnung_strasse_hausnr,rechnung_plz,rechnung_ort,sitz_strasse_hausnr,sitz_plz,sitz_ort)")
    .eq("ansprechperson_id", k.data.ansprechperson_id).maybeSingle());
  if (a.error) throw abfrageFehler(a);
  return { konto: true, person: a.data && a.data.kunde ? a.data : null, admin };
}

/* Bestellungen der eigenen Firma (Zugriffsregel F4) mit Status, Technik und freigegebenem Angebot */
async function bestellungenLaden() {
  const b = await mitFrist(sb().from("bestellung")
    .select("bestellung_id,bestellnummer,erstellt_am,nachricht,standort(strasse_hausnr,plz,ort,anzahl_parkplaetze,malo_id,melo_id),modell(code,bezeichnung),ansprechperson(anrede,vorname,nachname,email,telefon),bestellposition(menge,produkt(slug,name)),angebot(angebot_id,angebotsnummer,version,gueltig_bis,freigegeben_am)")
    .order("erstellt_am", { ascending: false }));
  if (b.error) throw abfrageFehler(b);
  const zeilen = b.data || [];
  if (!zeilen.length) return [];
  const ids = zeilen.map((z) => z.bestellung_id);
  const angebotIds = zeilen.flatMap((z) => (z.angebot || []).map((x) => x.angebot_id));
  const leer = Promise.resolve({ data: [], error: null });
  const [st, te, su] = await Promise.all([
    mitFrist(sb().from("v_bestellung_status").select("bestellung_id,status,status_seit").in("bestellung_id", ids)),
    mitFrist(sb().from("v_bestellung_technik").select("bestellung_id,ladepunkte,gesamtleistung_kw,speicher_kwh").in("bestellung_id", ids)),
    angebotIds.length ? mitFrist(sb().from("v_angebot_summen").select("angebot_id,summe_brutto,positionen_ohne_betrag").in("angebot_id", angebotIds)) : leer
  ]);
  [st, te, su].forEach((r) => { if (r.error) throw abfrageFehler(r); });
  const status = new Map((st.data || []).map((r) => [r.bestellung_id, r]));
  const technik = new Map((te.data || []).map((r) => [r.bestellung_id, r]));
  const summen = new Map();
  (su.data || []).forEach((r) => {   // je Steuersatz eine Zeile: zusammenzählen
    const s = summen.get(r.angebot_id) || { brutto: 0, offen: 0 };
    s.brutto += Number(r.summe_brutto) || 0;
    s.offen += Number(r.positionen_ohne_betrag) || 0;
    summen.set(r.angebot_id, s);
  });
  return zeilen.map((z) => {
    const angebote = (z.angebot || []).slice().sort((x, y) => y.version - x.version);
    const angebot = angebote[0] || null;
    return { ...z, status: status.get(z.bestellung_id), technik: technik.get(z.bestellung_id),
             angebot, summe: angebot ? summen.get(angebot.angebot_id) : null };
  });
}

const datumText = (d) => (d ? new Date(d).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");

function bestellungenHtml(liste, fehler) {
  const kopf = '<h2 class="mt-2" id="bestellungen-titel">Ihre Bestellungen</h2>';
  if (fehler) return `<section aria-labelledby="bestellungen-titel">${kopf}<p class="hinweis-box mt-1">Ihre Bestellungen konnten nicht geladen werden. ${esc(kontoFehlerText(fehler))}</p></section>`;
  if (!liste.length) {
    return `<section aria-labelledby="bestellungen-titel">${kopf}
        <p class="mt-1">Noch keine Bestellungen. Ihre Anfragen erscheinen hier mit Status und Angebot.</p>
        <p class="klein-text">Gespeichert werden Anfragen, die Sie angemeldet absenden.</p>
        <p class="textlinks mt-1"><a href="${BASIS}shop.html">Zu den Produkten</a></p>
      </section>`;
  }
  const karten = liste.map((z, nr) => {
    const st = z.status;
    const sto = z.standort;
    const te = z.technik;
    const ap = z.ansprechperson;
    const netz = sto && (sto.malo_id || sto.melo_id) ? [sto.malo_id && `MaLo ${sto.malo_id}`, sto.melo_id && `MeLo ${sto.melo_id}`].filter(Boolean).join(" · ") : "keine Angabe";
    const produkte = (z.bestellposition || []).map((p) => `<li>${esc(p.menge)} × ${esc(p.produkt ? p.produkt.name : "Produkt")}</li>`).join("");
    const technik = te ? `${esc(te.ladepunkte)} Ladepunkte · ${esc(te.gesamtleistung_kw)} kW · ${te.speicher_kwh ? esc(te.speicher_kwh) + " kWh Speicher" : "ohne Speicher"}` : "";
    let angebot = "In Vorbereitung. Sie erhalten es per E-Mail.";
    if (z.angebot) {
      const s = z.summe;
      angebot = `${esc(z.angebot.angebotsnummer)} (Version ${esc(z.angebot.version)}), gültig bis ${esc(datumText(z.angebot.gueltig_bis))}`
        + (s ? `<br>Summe ${esc(euro.format(s.brutto))} inkl. MwSt.${s.offen ? " ohne Dienstleistungen (Beträge folgen)" : ""}` : "");
    }
    return `<article class="bestell-karte" aria-labelledby="best-${esc(z.bestellung_id)}">
        <h3 id="best-${esc(z.bestellung_id)}">Bestellung ${esc(z.bestellnummer)}</h3>
        <dl>
          <div><dt>Status</dt><dd>${st ? `${esc(st.status)} (seit ${esc(datumText(st.status_seit))})` : "noch ohne Status"}</dd></div>
          <div><dt>Datum</dt><dd>${esc(datumText(z.erstellt_am))}</dd></div>
          ${ap ? `<div><dt>Ansprechperson</dt><dd>${esc([ANREDE_TEXT[ap.anrede] || "", ap.vorname, ap.nachname].join(" ").trim())}<br>${esc(ap.email)}${ap.telefon ? `<br>${esc(ap.telefon)}` : ""}</dd></div>` : ""}
          <div><dt>Standort</dt><dd>${sto ? esc(`${sto.strasse_hausnr}, ${sto.plz} ${sto.ort}`) : ""}${sto && sto.anzahl_parkplaetze != null ? `<br><span class="klein-text">${esc(sto.anzahl_parkplaetze)} Parkplätze</span>` : ""}</dd></div>
          <div><dt>Netzanschluss</dt><dd>${esc(netz)}</dd></div>
          <div><dt>Modell</dt><dd>${esc(z.modell ? z.modell.bezeichnung : "")}</dd></div>
          <div><dt>Produkte</dt><dd><ul class="liste-punkte">${produkte}</ul>${technik ? `<span class="klein-text">${technik}</span>` : ""}</dd></div>
          ${z.nachricht ? `<div><dt>Nachricht</dt><dd>${esc(z.nachricht)}</dd></div>` : ""}
          <div><dt>Angebot</dt><dd>${angebot}</dd></div>
        </dl>
        <p class="mt-1"><button class="btn btn-hell-rand" type="button" data-pdf="${nr}">Anfrage ${esc(z.bestellnummer)} als PDF</button></p>
      </article>`;
  }).join("");
  return `<section aria-labelledby="bestellungen-titel">${kopf}<p class="klein-text">Alle Bestellungen Ihres Unternehmens, die neueste zuerst.</p>${karten}</section>`;
}

function feldHtml(id, label, typ, auto, wert, frei, hilfe) {
  const besch = `${id}-fehler${hilfe ? ` ${id}-hilfe` : ""}`;
  return `<div class="feld">
      <label for="${id}">${esc(label)}${frei ? ' <span class="pflicht">(freiwillig)</span>' : ""}</label>
      <input id="${id}" name="${id}" type="${typ}" autocomplete="${auto}" value="${esc(wert || "")}"${typ === "text" && id.endsWith("plz") ? ' inputmode="numeric" maxlength="5"' : ""} aria-describedby="${besch}">
      ${hilfe ? `<p class="feld-hilfe" id="${id}-hilfe">${esc(hilfe)}</p>` : ""}<p class="feld-fehler" id="${id}-fehler"></p>
    </div>`;
}

/* Mein Konto: Zugang löschen (Version 12, Entscheidung R37; Art. 17 DSGVO).
   Die Datenbank-Funktion konto_loeschen() löscht in einem Zug: Anmeldung, Konto, Anfragen ohne Angebot
   oder Auftrag und nicht mehr gebrauchte Datensätze. Anfragen mit Angebot oder Auftrag bleiben gesperrt
   (Aufbewahrungspflicht). Admins löschen nur im SQL Editor, deshalb fehlt der Bereich für sie. */
function loeschenHtml() {
  return `<section class="loeschen-bereich mt-2" aria-labelledby="loeschen-titel">
      <h2 id="loeschen-titel">Zugang löschen</h2>
      <p>Wir löschen sofort Ihre Anmeldedaten (E-Mail-Adresse, Passwort, Name) und Ihre Anfragen, zu denen es noch kein Angebot und keinen Auftrag gibt.</p>
      <p class="klein-text">Anfragen mit Angebot oder Auftrag müssen wir aus steuer- und handelsrechtlichen Gründen aufbewahren (8 Jahre). Sie werden gesperrt und nur dafür genutzt. Mehr dazu in der <a href="${BASIS}datenschutz.html#konto-loeschen">Datenschutzerklärung</a>.</p>
      <p class="feld-fehler" id="loeschen-status" role="alert"></p>
      <div class="check">
        <input type="checkbox" id="loeschen-ok" aria-describedby="loeschen-ok-fehler">
        <label for="loeschen-ok">Ich möchte meinen Zugang endgültig löschen. Das kann nicht rückgängig gemacht werden.</label>
      </div>
      <p class="feld-fehler" id="loeschen-ok-fehler"></p>
      <button class="btn btn-loeschen" type="button" id="loeschen-knopf">Zugang löschen</button>
    </section>`;
}

function zugangLoeschenStarten(app) {
  const knopf = document.getElementById("loeschen-knopf");
  if (!knopf) return;
  const ok = document.getElementById("loeschen-ok");
  const status = document.getElementById("loeschen-status");
  ok.addEventListener("change", () => { if (ok.checked) fehlerLoeschen(ok); });
  knopf.addEventListener("click", async () => {
    if (knopf.getAttribute("aria-disabled") === "true") return;
    status.textContent = "";
    if (!ok.checked) {
      fehlerSetzen(ok, "Zugang löschen: Bitte bestätigen Sie mit dem Haken, dass Sie Ihren Zugang endgültig löschen möchten.");
      ok.focus();
      ansage("Bitte bestätigen Sie zuerst mit dem Haken.");
      return;
    }
    knopf.setAttribute("aria-disabled", "true");
    knopf.textContent = "Wird gelöscht …";
    try {
      const { data, error } = await mitFrist(sb().rpc("konto_loeschen"));
      if (error) throw error;
      eigeneAbmeldung = true;
      try { await sb().auth.signOut({ scope: "local" }); } catch (f) { /* Anmeldung ist ohnehin gelöscht */ }
      kontoKopf(false);
      const behalten = data && Number(data.aufbewahrt) > 0
        ? ` ${data.aufbewahrt === 1 ? "Eine Anfrage mit Angebot oder Auftrag bleibt" : `${data.aufbewahrt} Anfragen mit Angebot oder Auftrag bleiben`} wegen der Aufbewahrungspflicht gesperrt gespeichert.`
        : "";
      kontoErgebnis(app, "Ihr Zugang ist gelöscht.",
        `Ihre Anmeldedaten und Ihre Anfragen ohne Angebot oder Auftrag sind gelöscht.${behalten} Sie können jederzeit einen neuen Zugang anlegen.`,
        `<p class="textlinks">${knopfLink("index.html", "Zur Startseite")}</p>`);
      melde("Ihr Zugang ist gelöscht.", null, { stumm: true });
    } catch (f) {
      const code = f && f.code;
      status.textContent = code === "PGRST202"
        ? "Die Funktion zum Löschen fehlt in der Datenbank (alte Version). Bitte schema.sql im SQL Editor ausführen."
        : (f && f.message && /SQL Editor/.test(f.message)) ? "Admin-Zugänge werden nur im SQL Editor gelöscht."
        : kontoFehlerText(f);
      knopf.removeAttribute("aria-disabled");
      knopf.textContent = "Zugang löschen";
      melde(status.textContent);
    }
  });
}

let eigeneAbmeldung = false;
async function seiteKonto({ session, fehler, linkFehler, kamMitCode }) {
  const app = document.getElementById("konto-app");
  const nichtAngemeldet = (text, ansagen) => {
    app.innerHTML = `<div class="bestaetigung">
        <h2>Sie sind nicht angemeldet</h2>
        <p>${esc(text)}</p>
        <div class="knopfreihe mt-05">${knopfLink("anmelden.html", "Anmelden")}${knopfLink("registrieren.html", "Registrieren", "btn-hell-rand")}</div>
      </div>`;
    if (ansagen) ansage(text);
  };
  if (!session) {
    const text = linkFehler ? kontoFehlerText({ code: linkFehler })
      : kamMitCode ? "Ihre E-Mail-Adresse ist bestätigt. Der Link wurde aber in einem anderen Browser geöffnet. Bitte melden Sie sich an."
      : fehler ? kontoFehlerText(fehler)
      : "Bitte melden Sie sich an, um Ihr Kundenkonto zu sehen.";
    nichtAngemeldet(text, Boolean(linkFehler || kamMitCode || fehler));
    return;
  }
  // Abgelaufen oder in einem anderen Tab abgemeldet
  document.addEventListener("bc:abgemeldet", () => {
    if (!eigeneAbmeldung) nichtAngemeldet("Ihre Anmeldung ist abgelaufen oder Sie haben sich in einem anderen Fenster abgemeldet.", true);
  });
  if (kamMitCode) melde("Ihre E-Mail-Adresse ist bestätigt. Sie sind angemeldet.");

  const user = session.user;
  const meta = user.user_metadata || {};
  const name = [meta.vorname, meta.nachname].filter((x) => typeof x === "string" && x.trim()).join(" ") || "nicht hinterlegt";
  let daten = null, ladeFehler = null;
  try { daten = await kontoDatenLaden(user.id); } catch (f) { ladeFehler = f; }
  const person = daten && daten.person;
  const kunde = person && person.kunde;
  // Bestellungen gibt es erst mit Ansprechperson und Unternehmen
  let bestellungen = [], bestellFehler = null;
  if (person) { try { bestellungen = await bestellungenLaden(); } catch (f) { bestellFehler = f; } }
  const bestellTeil = ladeFehler ? "" : bestellungenHtml(bestellungen, bestellFehler);
  const adminTeil = daten && daten.admin
    ? `<p class="hinweis-box mt-15">Sie haben die Rolle Admin. <a href="${BASIS}admin.html">Zur Verwaltung</a></p>` : "";

  let teil;
  if (ladeFehler) {
    teil = `<div class="hinweis-box mt-15"><p>${esc(kontoFehlerText(ladeFehler))}</p><button class="btn btn-primaer mt-1" type="button" id="konto-neu">Erneut laden</button></div>`;
  } else if (!daten.konto) {
    teil = '<p class="hinweis-box mt-15">Ihr Kundenkonto ist noch nicht vollständig eingerichtet. Bitte wenden Sie sich an uns: [TELEFON], [E-MAIL].</p>';
  } else if (!person) {
    teil = '<p class="hinweis-box mt-15">Telefon und Adresse können Sie hier ändern, sobald Ihre erste Anfrage mit diesem Kundenkonto gespeichert ist. Demo: Anfragen werden noch nicht gespeichert.</p>';
  } else {
    teil = `<h2 class="mt-2" id="aendern-titel">Telefon und Adresse ändern</h2>
      <div id="fehlerliste" class="fehlerliste mt-1" tabindex="-1" hidden><h2>Bitte prüfen Sie Ihre Angaben</h2><ul></ul></div>
      <form id="konto-form" class="formular mt-1" novalidate aria-labelledby="aendern-titel">
        <p class="demo-form-hinweis">Demo: Bitte keine echten Daten eingeben.</p>
        <p>Alle Felder sind Pflichtfelder, außer sie sind als freiwillig markiert.</p>
        <fieldset>
          <legend>Telefon</legend>
          ${feldHtml("k-telefon", "Telefonnummer", "tel", "tel", person.telefon, true)}
        </fieldset>
        <fieldset>
          <legend>Rechnungsadresse</legend>
          ${feldHtml("k-rech-strasse", "Straße und Hausnummer", "text", "billing address-line1", kunde.rechnung_strasse_hausnr)}
          <div class="zwei-spalten">
            ${feldHtml("k-rech-plz", "PLZ", "text", "billing postal-code", kunde.rechnung_plz)}
            ${feldHtml("k-rech-ort", "Ort", "text", "billing address-level2", kunde.rechnung_ort)}
          </div>
        </fieldset>
        <fieldset>
          <legend>Firmensitz (freiwillig)</legend>
          <p class="feld-hilfe">Nur nötig, wenn er von der Rechnungsadresse abweicht. Bitte alle drei Felder ausfüllen oder alle leer lassen.</p>
          ${feldHtml("k-sitz-strasse", "Straße und Hausnummer", "text", "address-line1", kunde.sitz_strasse_hausnr, true)}
          <div class="zwei-spalten">
            ${feldHtml("k-sitz-plz", "PLZ", "text", "postal-code", kunde.sitz_plz, true)}
            ${feldHtml("k-sitz-ort", "Ort", "text", "address-level2", kunde.sitz_ort, true)}
          </div>
        </fieldset>
        <button class="btn btn-dunkel" type="submit">Änderungen speichern</button>
      </form>`;
  }

  app.innerHTML = `<section class="summen konto-angaben" aria-labelledby="angaben-titel">
      <h2 id="angaben-titel">Ihre Angaben</h2>
      <dl>
        <div><dt>Name</dt><dd>${esc(name)}</dd></div>
        <div><dt>E-Mail-Adresse</dt><dd>${esc(user.email || "")}</dd></div>
        ${kunde ? `<div><dt>Unternehmen</dt><dd>${esc(kunde.firmenname)}</dd></div>` : ""}
      </dl>
      <p class="klein-text">Name und E-Mail-Adresse ändern wir auf Wunsch für Sie: [TELEFON], [E-MAIL].</p>
    </section>
    ${adminTeil}
    ${bestellTeil}
    ${teil}
    <div class="knopfreihe">
      <button class="btn btn-hell-rand" type="button" id="abmelden">Abmelden</button>
    </div>
    ${daten && daten.admin ? "" : loeschenHtml()}`;

  const neu = document.getElementById("konto-neu");
  if (neu) neu.addEventListener("click", () => location.reload());

  // PDF je Bestellung aus den gespeicherten Angaben (Firma und Rechnungsadresse: aktueller Stand des Kontos)
  app.querySelectorAll("[data-pdf]").forEach((knopf) => {
    knopf.addEventListener("click", () => {
      const z = bestellungen[Number(knopf.dataset.pdf)];
      if (!z) return;
      const sto = z.standort || {}, ap = z.ansprechperson || {};
      anfragePdfLaden({
        nummer: z.bestellnummer, datum: z.erstellt_am, gespeichert: true,
        firma: kunde ? kunde.firmenname : "", branche: kunde && kunde.branche ? kunde.branche.bezeichnung : "",
        anrede: ap.anrede || "", vorname: ap.vorname || meta.vorname || "", nachname: ap.nachname || meta.nachname || "", email: ap.email || user.email || "", telefon: ap.telefon || "",
        rechnung: { strasse: kunde ? kunde.rechnung_strasse_hausnr : "", plz: kunde ? kunde.rechnung_plz : "", ort: kunde ? kunde.rechnung_ort : "" },
        standort: { strasse: sto.strasse_hausnr || "", plz: sto.plz || "", ort: sto.ort || "" },
        parkplaetze: sto.anzahl_parkplaetze != null ? String(sto.anzahl_parkplaetze) : "", malo: sto.malo_id || "", melo: sto.melo_id || "",
        modell: z.modell ? z.modell.bezeichnung : "", nachricht: z.nachricht || "",
        positionen: (z.bestellposition || []).filter((p) => p.produkt && SHOP_ARTEN[p.produkt.slug])
          .map((p) => ({ slug: p.produkt.slug, name: p.produkt.name, art: SHOP_ARTEN[p.produkt.slug], menge: p.menge }))
      });
    });
  });

  // Abmelden: Anmeldung beim Server beenden; ohne Verbindung wenigstens in diesem Browser
  const abmelden = document.getElementById("abmelden");
  abmelden.addEventListener("click", async () => {
    if (abmelden.getAttribute("aria-disabled") === "true") return;
    abmelden.setAttribute("aria-disabled", "true");
    eigeneAbmeldung = true;
    try {
      const { error } = await mitFrist(sb().auth.signOut());
      if (error) await sb().auth.signOut({ scope: "local" });
    } catch (f) {
      await sb().auth.signOut({ scope: "local" });
    }
    kontoKopf(false);
    kontoErgebnis(app, "Sie sind abgemeldet.", "Auf diesem Gerät ist keine Anmeldung mehr gespeichert.",
      `<p class="textlinks">${knopfLink("index.html", "Zur Startseite")} ${knopfLink("anmelden.html", "Wieder anmelden", "btn-hell-rand")}</p>`);
    melde("Sie sind abgemeldet.", null, { stumm: true });
  });

  zugangLoeschenStarten(app);

  if (!person) return;
  // Firmensitz: alle drei Felder oder keines
  const sitzLeer = () => ["k-sitz-strasse", "k-sitz-plz", "k-sitz-ort"].every((id) => feldWert(id).trim() === "");
  kontoFormular(document.getElementById("konto-form"), [
    ["k-telefon", (v) => v.trim() === "" || TELEFON_MUSTER.test(v.trim()), "Telefon – Telefonnummer: Bitte nur Ziffern, Leerzeichen, +, /, ( ) oder - verwenden (6 bis 20 Zeichen)."],
    ["k-rech-strasse", (v) => v.trim() !== "", "Rechnungsadresse – Straße und Hausnummer: Bitte ausfüllen."],
    ["k-rech-plz", (v) => PLZ_MUSTER.test(v.trim()), "Rechnungsadresse – PLZ: Bitte genau 5 Ziffern eingeben, z. B. 97070."],
    ["k-rech-ort", (v) => v.trim() !== "", "Rechnungsadresse – Ort: Bitte ausfüllen."],
    ["k-sitz-strasse", (v) => sitzLeer() || v.trim() !== "", "Firmensitz – Straße und Hausnummer: Bitte ergänzen oder den Firmensitz ganz leer lassen."],
    ["k-sitz-plz", (v) => sitzLeer() || PLZ_MUSTER.test(v.trim()), "Firmensitz – PLZ: Bitte genau 5 Ziffern eingeben oder den Firmensitz ganz leer lassen."],
    ["k-sitz-ort", (v) => sitzLeer() || v.trim() !== "", "Firmensitz – Ort: Bitte ergänzen oder den Firmensitz ganz leer lassen."]
  ], async () => {
    const leerZuNull = (id) => feldWert(id).trim() || null;
    // Die Zugriffsregeln lassen nur die eigene Ansprechperson und das eigene Unternehmen zu
    const r1 = await mitFrist(sb().from("ansprechperson").update({ telefon: leerZuNull("k-telefon") })
      .eq("ansprechperson_id", person.ansprechperson_id).select("ansprechperson_id"));
    if (r1.error) throw abfrageFehler(r1);
    if (!r1.data || !r1.data.length) throw { code: "42501" };
    const r2 = await mitFrist(sb().from("kunde").update({
      rechnung_strasse_hausnr: feldWert("k-rech-strasse").trim(), rechnung_plz: feldWert("k-rech-plz").trim(), rechnung_ort: feldWert("k-rech-ort").trim(),
      sitz_strasse_hausnr: leerZuNull("k-sitz-strasse"), sitz_plz: leerZuNull("k-sitz-plz"), sitz_ort: leerZuNull("k-sitz-ort")
    }).eq("kunde_id", kunde.kunde_id).select("kunde_id"));
    if (r2.error) throw Object.assign(abfrageFehler(r2), { teil: "Das Telefon ist gespeichert, die Adressen nicht:" });
    if (!r2.data || !r2.data.length) throw { code: "42501", teil: "Das Telefon ist gespeichert, die Adressen nicht:" };
    melde("Ihre Änderungen sind gespeichert.");
  });
}

/* Seite „Verwaltung“ (admin.html): nur Rolle ADMIN. Produkte mit Preis und „im Shop“ ändern,
   Konten und Bestellungen lesen. Die Datenbank prüft die Rolle selbst (Zugriffsregeln, Funktionen);
   die Seite zeigt Nicht-Admins nur „Kein Zugriff“. */
const heuteUtc = () => new Date().toISOString().slice(0, 10);   // „heute“ wie in der Datenbank (UTC)
// Fehler der Datenbank: eigene deutsche Meldungen der Funktionen und Trigger direkt zeigen
function adminFehlerText(f) {
  const code = (f && f.code) || "";
  if (code === "PGRST202") return "Eine Funktion fehlt in der Datenbank (alte Version). Bitte schema.sql im SQL Editor ausführen.";
  if ((code === "22023" || code === "P0001" || code === "42501") && f.message) return f.message;
  return kontoFehlerText(f);
}
function preisAktuell(preise, tag) {
  return (preise || []).filter((x) => x.gueltig_ab <= tag && (!x.gueltig_bis || x.gueltig_bis >= tag))
    .sort((x, y) => (x.gueltig_ab < y.gueltig_ab ? 1 : -1))[0] || null;
}
const preisGeplant = (preise, tag) => (preise || []).filter((x) => x.gueltig_ab > tag).sort((x, y) => (x.gueltig_ab > y.gueltig_ab ? 1 : -1))[0] || null;
const PREIS_MUSTER = /^\d{1,9}([.,]\d{1,2})?$/;

async function adminProdukteLaden() {
  const [p, s] = await Promise.all([
    mitFrist(sb().from("produkt")
      .select("produkt_id,slug,name,ist_aktiv,produkttyp(code,bezeichnung),produkt_preis(produkt_preis_id,preis_netto,gueltig_ab,gueltig_bis)")
      .order("produkt_id")),
    mitFrist(sb().from("v_shop_produkte").select("slug,preis_netto"))
  ]);
  if (p.error) throw abfrageFehler(p);
  if (s.error) throw abfrageFehler(s);
  const shopPreis = new Map((s.data || []).map((r) => [r.slug, r.preis_netto]));
  return (p.data || []).map((r) => ({ ...r, shopPreis: shopPreis.get(r.slug) }));
}

function adminProduktHtml(pr) {
  const tag = heuteUtc();
  const typ = pr.produkttyp ? pr.produkttyp.code : "";
  const id = pr.produkt_id;
  const akt = preisAktuell(pr.produkt_preis, tag);
  const plan = preisGeplant(pr.produkt_preis, tag);
  const kombi = typ === "KOMBINATION";
  let preisInfo;
  if (kombi) preisInfo = pr.shopPreis != null ? `${esc(euro.format(pr.shopPreis))} netto (Summe der Bestandteile)` : "Summe der Bestandteile (derzeit nicht im Shop)";
  else preisInfo = akt ? `${esc(euro.format(akt.preis_netto))} netto, gültig seit ${esc(datumText(akt.gueltig_ab))}` : "kein gültiger Preis";
  if (plan) preisInfo += `<br>Geplant: ${esc(euro.format(plan.preis_netto))} netto ab ${esc(datumText(plan.gueltig_ab))}`;
  const preisFelder = kombi
    ? `<p class="feld-hilfe">Eine Kombination hat keinen eigenen Preis. Ändern Sie die Preise der Bestandteile (Ladesäule, Speicher-Kabinett).</p>`
    : `<div class="zwei-spalten">
          <div class="feld">
            <label for="ap-preis-${id}">Neuer Preis netto in Euro <span class="pflicht">(leer = unverändert)</span></label>
            <input id="ap-preis-${id}" type="text" inputmode="decimal" autocomplete="off" aria-describedby="ap-preis-${id}-fehler ap-preis-${id}-hilfe">
            <p class="feld-hilfe" id="ap-preis-${id}-hilfe">z. B. 31000 oder 31000,50</p><p class="feld-fehler" id="ap-preis-${id}-fehler"></p>
          </div>
          <div class="feld">
            <label for="ap-ab-${id}">Gültig ab</label>
            <input id="ap-ab-${id}" type="date" min="${tag}" value="${tag}" aria-describedby="ap-ab-${id}-fehler ap-ab-${id}-hilfe">
            <p class="feld-hilfe" id="ap-ab-${id}-hilfe">Frühestens heute. Der alte Preis endet am Vortag.</p><p class="feld-fehler" id="ap-ab-${id}-fehler"></p>
          </div>
        </div>`;
  const baustein = typ === "SPEICHER" ? '<p class="feld-hilfe">Baustein für Kombinationen, nicht einzeln im Shop.</p>' : "";
  return `<article class="bestell-karte admin-produkt" id="ap-${id}" aria-labelledby="ap-titel-${id}">
      <h3 id="ap-titel-${id}">${esc(pr.name)}</h3>
      <dl>
        <div><dt>Typ</dt><dd>${esc(pr.produkttyp ? pr.produkttyp.bezeichnung : "")}</dd></div>
        <div><dt>Preis</dt><dd>${preisInfo}</dd></div>
        <div><dt>Im Shop</dt><dd>${pr.ist_aktiv ? "ja" : "nein"}</dd></div>
      </dl>
      ${baustein}
      <div id="ap-fehler-${id}" class="fehlerliste mt-1" tabindex="-1" hidden><h2>Bitte prüfen Sie Ihre Angaben</h2><ul></ul></div>
      <form class="formular mt-1" id="ap-form-${id}" novalidate aria-label="${esc(pr.name)} ändern">
        <p class="demo-form-hinweis">Demo: Bitte keine echten Daten eingeben.</p>
        ${preisFelder}
        <div class="check">
          <input type="checkbox" id="ap-aktiv-${id}"${pr.ist_aktiv ? " checked" : ""}>
          <label for="ap-aktiv-${id}">Im Shop anbieten</label>
        </div>
        <button class="btn btn-dunkel" type="submit">Änderungen speichern</button>
      </form>
    </article>`;
}

function adminProduktBinden(pr, neuZeichnen) {
  const id = pr.produkt_id;
  const kombi = pr.produkttyp && pr.produkttyp.code === "KOMBINATION";
  const regeln = kombi ? [] : [
    [`ap-preis-${id}`, (v) => v.trim() === "" || PREIS_MUSTER.test(v.trim()), `${pr.name} – Neuer Preis: Bitte nur Ziffern, höchstens zwei Nachkommastellen (z. B. 31000,50), ohne Tausenderpunkte.`],
    [`ap-ab-${id}`, (v) => feldWert(`ap-preis-${id}`).trim() === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && v >= heuteUtc()), `${pr.name} – Gültig ab: Bitte ein Datum ab heute wählen.`]
  ];
  kontoFormular(document.getElementById(`ap-form-${id}`), regeln, async () => {
    const meldungen = [];
    const aktivNeu = document.getElementById(`ap-aktiv-${id}`).checked;
    const preisText = kombi ? "" : feldWert(`ap-preis-${id}`).trim();
    if (aktivNeu === pr.ist_aktiv && !preisText) throw { code: "nichts" };
    if (aktivNeu !== pr.ist_aktiv) {
      const r = await mitFrist(sb().from("produkt").update({ ist_aktiv: aktivNeu }).eq("produkt_id", id).select("produkt_id,ist_aktiv"));
      if (r.error) throw abfrageFehler(r);
      // Prüfen, ob wirklich genau eine Zeile geändert wurde (die Zugriffsregeln melden sonst keinen Fehler)
      if (!r.data || r.data.length !== 1 || r.data[0].ist_aktiv !== aktivNeu) throw { code: "42501", message: "Nichts geändert: Dafür fehlt die Berechtigung." };
      meldungen.push(aktivNeu ? "jetzt im Shop" : "aus dem Shop genommen");
    }
    if (preisText) {
      const preis = Number(preisText.replace(",", "."));
      const ab = feldWert(`ap-ab-${id}`);
      const r = await mitFrist(sb().rpc("admin_preis_aendern", { p_produkt_id: id, p_preis_netto: preis, p_gueltig_ab: ab }));
      if (r.error) throw Object.assign(abfrageFehler(r), meldungen.length ? { teil: `${pr.name}: ${meldungen.join(", ")}. Der Preis wurde nicht geändert:` } : {});
      if (!r.data) throw { code: "42501", message: "Nichts geändert: Es wurde kein neuer Preiszeitraum angelegt." };
      meldungen.push(`neuer Preis ${euro.format(preis)} netto ab ${datumText(ab)}`);
    }
    await neuZeichnen(id, `Gespeichert: ${pr.name}, ${meldungen.join(", ")}.`);
  }, document.getElementById(`ap-fehler-${id}`), (f) => (f && f.code === "nichts" ? "Es gibt keine Änderung zum Speichern." : adminFehlerText(f)));
}

function tabelleHtml(titelId, titel, kopf, zeilen, leerText) {
  if (!zeilen.length) return `<p>${esc(leerText)}</p>`;
  return `<div class="tabelle-rahmen" role="region" aria-labelledby="${titelId}" tabindex="0">
      <table class="admin-tabelle"><caption class="sr-only">${esc(titel)}</caption>
        <thead><tr>${kopf.map((k) => `<th scope="col">${esc(k)}</th>`).join("")}</tr></thead>
        <tbody>${zeilen.map((z) => `<tr>${z.map((zelle) => `<td>${zelle}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>
    </div>`;
}

async function seiteAdmin({ session, fehler }) {
  const app = document.getElementById("admin-app");
  const keinZugriff = (text) => {
    app.innerHTML = `<div class="bestaetigung">
        <h2 id="ergebnis-titel">Kein Zugriff</h2>
        <p>${esc(text)}</p>
        <p class="textlinks">${knopfLink("index.html", "Zur Startseite")}${session ? "" : " " + knopfLink("anmelden.html", "Anmelden", "btn-hell-rand")}</p>
      </div>`;
    ansage(`Kein Zugriff. ${text}`);
  };
  if (!session) { keinZugriff(fehler ? kontoFehlerText(fehler) : "Diese Seite ist nur für die Verwaltung. Bitte melden Sie sich mit einem Admin-Konto an."); return; }
  let daten;
  try { daten = await kontoDatenLaden(session.user.id); } catch (f) { keinZugriff(kontoFehlerText(f)); return; }
  if (!daten.admin) { keinZugriff("Diese Seite ist nur für die Rolle Admin. Ihr Konto hat diese Rolle nicht."); return; }

  let produkte = [], konten = [], bestellungen = [];
  const ladeFehler = [];
  const [rp, rk, rb] = await Promise.allSettled([
    adminProdukteLaden(),
    mitFrist(sb().rpc("admin_konten")),
    mitFrist(sb().from("v_bestellung_uebersicht").select("*").order("erstellt_am", { ascending: false }))
  ]);
  if (rp.status === "fulfilled") produkte = rp.value; else ladeFehler.push(`Produkte: ${adminFehlerText(rp.reason)}`);
  if (rk.status === "fulfilled" && !rk.value.error) konten = rk.value.data || [];
  else ladeFehler.push(`Konten: ${adminFehlerText(rk.status === "fulfilled" ? abfrageFehler(rk.value) : rk.reason)}`);
  if (rb.status === "fulfilled" && !rb.value.error) bestellungen = rb.value.data || [];
  else ladeFehler.push(`Bestellungen: ${adminFehlerText(rb.status === "fulfilled" ? abfrageFehler(rb.value) : rb.reason)}`);

  const rolleText = (c) => (c === "ADMIN" ? "Admin" : c === "BESTELLER" ? "Kunde" : c || "");
  const kontenZeilen = konten.map((k) => [
    esc(k.email || ""), esc([k.vorname, k.nachname].filter(Boolean).join(" ") || k.ansprechperson || ""),
    esc(rolleText(k.rolle)), esc(k.firmenname || "noch keine Anfrage"), esc(k.ort || ""), esc(datumText(k.erstellt_am))
  ]);
  const bestellZeilen = bestellungen.map((b) => [
    esc(b.bestellnummer), esc(datumText(b.erstellt_am)), esc(b.firmenname), esc(b.ansprechperson_vorname || ""), esc(b.ansprechperson_nachname || "") + (b.ist_gast ? " (Gast)" : ""),
    esc(b.standort), esc(b.modell), b.status ? `${esc(b.status)}<br><span class="klein-text">seit ${esc(datumText(b.status_seit))}</span>` : "noch ohne Status",
    esc(b.zustaendiger_mitarbeiter || "nicht zugewiesen")
  ]);

  app.innerHTML = `${ladeFehler.length ? `<div class="fehlerliste" tabindex="-1" id="admin-ladefehler"><h2>Nicht alles konnte geladen werden</h2><ul>${ladeFehler.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>` : ""}
    <nav class="textlinks" aria-label="Bereiche der Verwaltung"><a href="#produkte-titel">Produkte (${produkte.length})</a> <a href="#konten-titel">Konten (${konten.length})</a> <a href="#bestellungen-titel">Bestellungen (${bestellungen.length})</a> <a href="${BASIS}admin-statistik.html">Statistik</a></nav>
    <section aria-labelledby="produkte-titel">
      <h2 class="mt-2" id="produkte-titel" tabindex="-1">Produkte</h2>
      <p class="klein-text">Ein neuer Preis legt einen neuen Zeitraum an; der laufende Preis endet am Vortag. Alte Preise bleiben unverändert. Alle Preise netto, Demo-Preise.</p>
      <div id="admin-produkte">${produkte.map(adminProduktHtml).join("")}</div>
    </section>
    <section aria-labelledby="konten-titel">
      <h2 class="mt-2" id="konten-titel" tabindex="-1">Konten</h2>
      <p class="klein-text">Nur lesen. Die Rolle wird im SQL Editor vergeben. Ort: Firmensitz, sonst Rechnungsort.</p>
      ${tabelleHtml("konten-titel", "Alle Konten", ["E-Mail", "Name", "Rolle", "Unternehmen", "Ort", "Seit"], kontenZeilen, "Noch keine Konten.")}
    </section>
    <section aria-labelledby="bestellungen-titel">
      <h2 class="mt-2" id="bestellungen-titel" tabindex="-1">Bestellungen</h2>
      ${tabelleHtml("bestellungen-titel", "Alle Bestellungen", ["Nummer", "Datum", "Unternehmen", "Vorname", "Nachname", "Standort", "Modell", "Status", "Zuständig"], bestellZeilen, "Noch keine Bestellungen.")}
    </section>`;
  if (ladeFehler.length) { document.getElementById("admin-ladefehler").focus(); melde("Nicht alles konnte geladen werden. Die Liste steht oben."); }

  // Eine Produktkarte nach dem Speichern neu laden und neu zeichnen (zeigt den Stand der Datenbank)
  async function neuZeichnen(id, text) {
    let frisch;
    try { frisch = (await adminProdukteLaden()).find((x) => x.produkt_id === id); } catch (f) { frisch = null; }
    if (!frisch) { melde(`${text} Die Anzeige konnte nicht aktualisiert werden, bitte Seite neu laden.`); return; }
    const alt = document.getElementById(`ap-${id}`);
    alt.outerHTML = adminProduktHtml(frisch);
    adminProduktBinden(frisch, neuZeichnen);
    const titel = document.getElementById(`ap-titel-${id}`);
    titel.setAttribute("tabindex", "-1");
    titel.focus();
    melde(text);
  }
  produkte.forEach((pr) => adminProduktBinden(pr, neuZeichnen));
}

/* Seite „Statistik“ (admin-statistik.html, Version 11, R34): nur Rolle ADMIN, nur zusammengefasste Werte.
   Grafiken: eine Datenreihe je Grafik in Petrol, schmale Balken, Tooltip, dazu immer eine Tabelle. */
const STAT_ZAHL = new Intl.NumberFormat("de-DE");
const STAT_PROZENT = new Intl.NumberFormat("de-DE", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
const statQuote = (z, n) => (n > 0 ? z / n : null);
const statKlein = (v) => (v === null || v === undefined ? "< 3" : STAT_ZAHL.format(v));
const STAT_GRUPPEN = { besucher: "Besucher", kunde: "Kunden", admin: "Admins" };
const STAT_HERKUNFT = { direkt: "Direkt", suche: "Suchmaschine", extern: "Andere Website", intern: "Eigene Website" };
const STAT_GERAET = { mobil: "Handy", tablet: "Tablet", desktop: "Desktop" };
const STAT_PRODUKTNAMEN = {
  "dc-ladesaeule-150-kw-speicher": "DC-Ladesäule 150 kW mit 60-kWh-Speicher", "dc-doppel-ladesaeule-150-kw-speicher": "DC-Doppel-Ladesäule 150 kW mit 125-kWh-Speicher",
  "dc-ladesaeule-150-kw": "DC-Ladesäule 150 kW", "dc-doppel-ladesaeule-150-kw": "DC-Doppel-Ladesäule 150 kW"
};
const statProduktName = (s) => (DB.produkte.get(s) || {}).name || STAT_PRODUKTNAMEN[s] || s;
const STAT_SEITEN = ["index.html", "loesungen.html", "shop.html", "warenkorb.html", "kasse.html", "kontakt.html", "faq.html", "ueber-uns.html", "karriere.html"];

// Kennzahlen aus den Zählwerten der Datenbank ableiten (Quoten werden nie gespeichert)
function statKennzahlen(k) {
  const z = (n) => Number(k && k[n]) || 0;
  return [
    { name: "Seitenaufrufe", wert: z("seitenaufrufe"), art: "zahl", basis: "mit und ohne Einwilligung" },
    { name: "Sitzungen", wert: z("sitzungen"), art: "zahl", basis: "mit Einwilligung" },
    { name: "Produktansichten", wert: z("produktansichten"), art: "zahl" },
    { name: "Warenkorbquote", wert: statQuote(z("sitz_warenkorb"), z("sitzungen")), art: "quote", basis: `${STAT_ZAHL.format(z("sitz_warenkorb"))} von ${STAT_ZAHL.format(z("sitzungen"))} Sitzungen` },
    { name: "Bestellquote", wert: statQuote(z("sitz_bestellung"), z("sitzungen")), art: "quote", basis: `${STAT_ZAHL.format(z("sitz_bestellung"))} von ${STAT_ZAHL.format(z("sitzungen"))} Sitzungen` },
    { name: "Abbruch im Warenkorb", wert: z("sitz_warenkorb") ? 1 - z("sitz_bestellung") / z("sitz_warenkorb") : null, art: "quote", besserNiedrig: true, basis: `Sitzungen mit Warenkorb ohne Anfrage` },
    { name: "Bestellungen", wert: z("bestellungen"), art: "zahl", basis: "Demo-Anfragen" },
    { name: "Umsatz", wert: z("umsatz"), art: "euro", basis: "Anfragewert netto, Demo-Preise" },
    { name: "Abbruch in der Kasse", wert: z("sitz_kasse") ? 1 - z("sitz_bestellung") / z("sitz_kasse") : null, art: "quote", besserNiedrig: true, basis: "Kasse geöffnet, keine Anfrage" },
    { name: "Ø Anfragewert", wert: z("bestellungen") ? z("umsatz") / z("bestellungen") : null, art: "euro", basis: "netto" },
    { name: "Seiten je Sitzung", wert: z("sitzungen") ? z("seitenaufrufe_mit") / z("sitzungen") : null, art: "dezimal" },
    { name: "Absprungrate", wert: statQuote(z("absprung_sitzungen"), z("sitzungen")), art: "quote", besserNiedrig: true, basis: "Sitzungen mit nur einer Seite" },
    { name: "Einwilligungsquote", wert: statQuote(z("einwilligung_erlaubt"), z("einwilligung_erlaubt") + z("einwilligung_abgelehnt")), art: "quote", basis: `${STAT_ZAHL.format(z("einwilligung_erlaubt"))} erlaubt, ${STAT_ZAHL.format(z("einwilligung_abgelehnt"))} abgelehnt` }
  ];
}
function statWertText(m) {
  if (m.wert === null || m.wert === undefined) return "–";
  if (m.art === "quote") return STAT_PROZENT.format(m.wert);
  if (m.art === "euro") return euro.format(m.wert);
  if (m.art === "dezimal") return m.wert.toLocaleString("de-DE", { maximumFractionDigits: 1 });
  return STAT_ZAHL.format(m.wert);
}
// Veränderung zum Vorzeitraum: Zahlen in Prozent, Quoten in Prozentpunkten; Pfeil und Text, nie nur Farbe
function statVeraenderung(m, v) {
  if (m.wert === null || v.wert === null) return "kein Vergleich";
  let d, text;
  if (m.art === "quote") { d = (m.wert - v.wert) * 100; text = `${d > 0 ? "+" : ""}${d.toLocaleString("de-DE", { maximumFractionDigits: 1 })} Prozentpunkte`; }
  else { if (!v.wert) return m.wert ? "neu im Zeitraum" : "unverändert"; d = (m.wert - v.wert) / v.wert * 100; text = `${d > 0 ? "+" : ""}${d.toLocaleString("de-DE", { maximumFractionDigits: 0 })} %`; }
  if (Math.abs(d) < 0.05) return "unverändert";
  return `<span aria-hidden="true">${d > 0 ? "▲" : "▼"}</span> ${text}`;
}

// Säulen je Tag (eine Datenreihe, gemeinsame Grundlinie, Tooltip über data-Attribute)
function statSaeulen(tage, feld, titel) {
  const B = 640, H = 220, L = 44, R = 8, O = 12, U = 28;
  const werte = tage.map((t) => Number(t[feld]) || 0);
  const max = Math.max(1, ...werte);
  // Runde Achsenschritte (1, 2, 5, 10, 20, 50 …), etwa vier Linien
  const roh = max / 4, zehner = Math.pow(10, Math.floor(Math.log10(roh)));
  const schritt = Math.max(1, [1, 2, 5, 10].map((f) => f * zehner).find((x) => x >= roh));
  const oben = Math.ceil(max / schritt) * schritt;
  const ticks = [];
  for (let v = 0; v <= oben; v += schritt) ticks.push(v);
  const breite = (B - L - R) / Math.max(1, werte.length);
  const dicke = Math.min(24, Math.max(2, breite - 2));
  const y = (v) => O + (H - O - U) * (1 - v / oben);
  const raster = ticks.map((v) => `<line x1="${L}" x2="${B - R}" y1="${y(v)}" y2="${y(v)}" class="stat-raster"/>` +
    `<text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="stat-achse">${STAT_ZAHL.format(v)}</text>`).join("");
  const jedeN = Math.ceil(werte.length / 8);
  const saeulen = tage.map((t, i) => {
    const v = werte[i], x = L + i * breite + (breite - dicke) / 2, h = (H - O - U) * v / oben;
    const tag = datumText(t.tag).slice(0, 6);
    const marke = v > 0
      ? `<rect x="${x}" y="${y(v)}" width="${dicke}" height="${h}" rx="4" class="stat-marke"/>` +
        (h > 4 ? `<rect x="${x}" y="${y(v) + h - 4}" width="${dicke}" height="4" class="stat-marke"/>` : "")
      : "";
    const label = i % jedeN === 0 ? `<text x="${x + dicke / 2}" y="${H - 8}" text-anchor="middle" class="stat-achse">${esc(tag)}</text>` : "";
    return `<g class="stat-ziel" data-tip="${esc(`${datumText(t.tag)}: ${STAT_ZAHL.format(v)}`)}"><rect x="${L + i * breite}" y="${O}" width="${breite}" height="${H - O - U}" class="stat-treffer"/>${marke}</g>${label}`;
  }).join("");
  return `<svg class="stat-grafik" viewBox="0 0 ${B} ${H}" role="img" aria-label="${esc(titel)}, Säulen je Tag. Die Werte stehen in der Tabelle darunter.">
      ${raster}<line x1="${L}" x2="${B - R}" y1="${y(0)}" y2="${y(0)}" class="stat-grundlinie"/>${saeulen}</svg>`;
}
// Waagerechte Balken (Trichter, Aufschlüsselungen): Wert am Balkenende
function statBalken(zeilen, titel) {
  const B = 640, zeile = 34, L = 190, R = 90;
  const max = Math.max(1, ...zeilen.map((z) => z.wert || 0));
  const H = zeilen.length * zeile + 8;
  const inhalt = zeilen.map((z, i) => {
    const w = z.wert ? Math.max(4, (B - L - R) * z.wert / max) : 0, y = 4 + i * zeile;
    return `<g class="stat-ziel" data-tip="${esc(`${z.name}: ${z.text}`)}">
        <rect x="0" y="${y}" width="${B}" height="${zeile}" class="stat-treffer"/>
        <text x="0" y="${y + 21}" class="stat-achse stat-name">${esc(z.name)}</text>
        ${w ? `<rect x="${L}" y="${y + 6}" width="${w}" height="20" rx="4" class="stat-marke"/><rect x="${L}" y="${y + 6}" width="${Math.min(4, w)}" height="20" class="stat-marke"/>` : ""}
        <text x="${L + w + 8}" y="${y + 21}" class="stat-wert">${esc(z.text)}</text></g>`;
  }).join("");
  return `<svg class="stat-grafik" viewBox="0 0 ${B} ${H}" role="img" aria-label="${esc(titel)}. Die Werte stehen in der Tabelle darunter.">${inhalt}</svg>`;
}

async function seiteAdminStatistik({ session, fehler }) {
  const app = document.getElementById("admin-app");
  const keinZugriff = (text) => {
    app.innerHTML = `<div class="bestaetigung"><h2 id="ergebnis-titel">Kein Zugriff</h2><p>${esc(text)}</p>
        <p class="textlinks">${knopfLink("index.html", "Zur Startseite")}${session ? "" : " " + knopfLink("anmelden.html", "Anmelden", "btn-hell-rand")}</p></div>`;
    ansage(`Kein Zugriff. ${text}`);
  };
  if (!session) { keinZugriff(fehler ? kontoFehlerText(fehler) : "Diese Seite ist nur für die Verwaltung. Bitte melden Sie sich mit einem Admin-Konto an."); return; }
  let daten;
  try { daten = await kontoDatenLaden(session.user.id); } catch (f) { keinZugriff(kontoFehlerText(f)); return; }
  if (!daten.admin) { keinZugriff("Diese Seite ist nur für die Rolle Admin. Ihr Konto hat diese Rolle nicht."); return; }

  const pfad = location.pathname.replace(/[^/]*$/, "");          // z. B. "/" oder "/ki-demo-shop/"
  const option = (wert, text) => `<option value="${esc(wert)}">${esc(text)}</option>`;
  const produktOptionen = Object.keys(SHOP_ARTEN).map((s) => option(s, statProduktName(s))).join("");
  app.innerHTML = `
    <form class="stat-filter" id="stat-filter" aria-label="Filter der Statistik">
      <div class="feld"><label for="sf-zeitraum">Zeitraum</label>
        <select id="sf-zeitraum">${option("7", "Letzte 7 Tage")}${option("14", "Letzte 14 Tage")}${option("30", "Letzte 30 Tage")}</select></div>
      <fieldset class="stat-gruppen"><legend>Nutzergruppen</legend>
        ${Object.entries(STAT_GRUPPEN).map(([w, t]) => `<label class="checkbox"><input type="checkbox" name="gruppe" value="${w}"${w === "admin" ? "" : " checked"}> ${t}</label>`).join("")}
      </fieldset>
      <div class="feld"><label for="sf-geraet">Gerät</label><select id="sf-geraet">${option("", "Alle")}${Object.entries(STAT_GERAET).map(([w, t]) => option(w, t)).join("")}</select></div>
      <div class="feld"><label for="sf-herkunft">Herkunft</label><select id="sf-herkunft">${option("", "Alle")}${Object.entries(STAT_HERKUNFT).map(([w, t]) => option(w, t)).join("")}</select></div>
      <div class="feld"><label for="sf-stufe">Einwilligung</label><select id="sf-stufe">${option("", "Alle")}${option("1", "Mit Einwilligung")}${option("0", "Ohne Einwilligung")}</select></div>
      <div class="feld"><label for="sf-seite">Seite</label><select id="sf-seite">${option("", "Alle")}${STAT_SEITEN.map((s) => option(pfad + s, s)).join("")}</select></div>
      <div class="feld"><label for="sf-produkt">Produkt</label><select id="sf-produkt">${option("", "Alle")}${produktOptionen}</select></div>
      <div class="stat-filter-knoepfe"><button class="btn btn-hell-rand" type="reset">Filter zurücksetzen</button></div>
    </form>
    <p class="stat-aktiv" id="stat-aktiv"></p>
    <div id="stat-ergebnis"><p class="hinweis-box">Die Statistik wird geladen …</p></div>
    <div class="stat-tooltip" id="stat-tooltip" role="tooltip" hidden></div>`;

  const form = document.getElementById("stat-filter");
  const ziel = document.getElementById("stat-ergebnis");
  const tip = document.getElementById("stat-tooltip");

  function filterLesen() {
    const g = [...form.querySelectorAll('input[name="gruppe"]:checked')].map((i) => i.value);
    return {
      tage: Number(document.getElementById("sf-zeitraum").value),
      filter: {
        gruppen: g, geraet: document.getElementById("sf-geraet").value, herkunft: document.getElementById("sf-herkunft").value,
        stufe: document.getElementById("sf-stufe").value, seite: document.getElementById("sf-seite").value, produkt: document.getElementById("sf-produkt").value
      }
    };
  }
  function aktivText({ tage, filter: f }) {
    const teile = [`letzte ${tage} Tage`, f.gruppen.length ? f.gruppen.map((g) => STAT_GRUPPEN[g]).join(", ") : "keine Nutzergruppe"];
    if (f.geraet) teile.push(STAT_GERAET[f.geraet]);
    if (f.herkunft) teile.push(`Herkunft ${STAT_HERKUNFT[f.herkunft]}`);
    if (f.stufe) teile.push(f.stufe === "1" ? "mit Einwilligung" : "ohne Einwilligung");
    if (f.seite) teile.push(`Seite ${f.seite.replace(pfad, "")}`);
    if (f.produkt) teile.push(`Produkt ${statProduktName(f.produkt)}`);
    return `Aktive Filter: ${teile.join(" · ")}`;
  }

  let laufNr = 0;
  async function laden() {
    const auswahl = filterLesen();
    document.getElementById("stat-aktiv").textContent = aktivText(auswahl);
    if (!auswahl.filter.gruppen.length) { ziel.innerHTML = '<p class="hinweis-box">Bitte mindestens eine Nutzergruppe wählen.</p>'; return; }
    const nr = ++laufNr;
    const heute = new Date();
    const von = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() - auswahl.tage + 1);
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    let r;
    try { r = await mitFrist(sb().rpc("admin_statistik", { p_von: iso(von), p_bis: iso(heute), p_filter: auswahl.filter })); }
    catch (f) { r = { error: f }; }
    if (nr !== laufNr) return;                                    // inzwischen neu gefiltert
    if (r.error) {
      const text = (r.error.code === "PGRST202") ? "Die Statistik fehlt in der Datenbank. Bitte schema.sql (Version 11) im SQL Editor ausführen." : adminFehlerText(r.error);
      ziel.innerHTML = `<div class="fehlerliste" tabindex="-1" id="stat-fehler"><h2>Die Statistik konnte nicht geladen werden</h2><p>${esc(text)}</p></div>`;
      document.getElementById("stat-fehler").focus();
      melde(text);
      return;
    }
    zeichnen(r.data, auswahl);
    ansage(`Statistik aktualisiert. ${aktivText(auswahl)}.`);
  }

  function zeichnen(d, auswahl) {
    const jetzt = statKennzahlen(d.aktuell), vorher = statKennzahlen(d.vorher);
    const z = d.zeitraum;
    const vorAltText = new Date(z.vorher_von) < new Date(Date.now() - 29 * 86400000)
      ? " Der Vergleichszeitraum liegt teilweise vor den 30 gespeicherten Tagen und ist deshalb unvollständig." : "";
    const leer = !Number(d.aktuell.seitenaufrufe) && !Number(d.aktuell.sitzungen);
    const kacheln = jetzt.map((m, i) => `<div class="stat-kachel" role="listitem">
        <p class="stat-kachel-name">${esc(m.name)}</p>
        <p class="stat-kachel-wert">${esc(statWertText(m))}</p>
        <p class="stat-kachel-vergleich">${statVeraenderung(m, vorher[i])}</p>
        ${m.basis ? `<p class="stat-kachel-basis">${esc(m.basis)}</p>` : ""}</div>`).join("");
    const a = d.aktuell;
    const zaehler = [["„Preis auf Anfrage“ (mehr als 10 Stück)", a.preis_auf_anfrage], ["PDF-Downloads", a.pdf_downloads], ["Registrierungen", a.registrierungen],
      ["Anmeldungen", a.anmeldungen], ["Kontaktanfragen", a.kontakte], ["Datenbank-Fehler", a.fehler]];
    const trichter = [["Produkt angesehen", a.sitz_ansicht], ["In den Warenkorb", a.sitz_warenkorb], ["Kasse geöffnet", a.sitz_kasse],
      ["Formular begonnen", a.sitz_formular], ["Anfrage gesendet", a.sitz_bestellung]].map(([name, n]) => ({
      name, wert: Number(n) || 0, text: `${STAT_ZAHL.format(Number(n) || 0)}${Number(a.sitzungen) ? ` (${STAT_PROZENT.format((Number(n) || 0) / Number(a.sitzungen))})` : ""}`
    }));
    const tabelle = (id, titel, kopf, zeilen, leerText) => tabelleHtml(id, titel, kopf, zeilen, leerText);

    ziel.innerHTML = `
      <p class="klein-text">Zeitraum ${esc(datumText(z.von))} bis ${esc(datumText(z.bis))}, verglichen mit ${esc(datumText(z.vorher_von))} bis ${esc(datumText(z.vorher_bis))}.
        Quoten beziehen sich auf Sitzungen mit Einwilligung. Werte unter 3 werden in Aufschlüsselungen als „&lt; 3“ gezeigt.${esc(vorAltText)}</p>
      ${leer ? '<p class="hinweis-box">Keine Daten in diesem Zeitraum (mit diesen Filtern).</p>' : ""}
      <h2 class="mt-2" id="stat-kz-titel">Kennzahlen</h2>
      <div class="stat-kacheln" role="list">${kacheln}</div>

      <section aria-labelledby="stat-tage-titel">
        <h2 class="mt-2" id="stat-tage-titel">Seitenaufrufe je Tag</h2>
        <div class="stat-karte">${statSaeulen(d.tage, "seitenaufrufe", "Seitenaufrufe je Tag")}</div>
        <details class="stat-tabelle"><summary>Als Tabelle anzeigen</summary>
          ${tabelle("stat-tage-titel", "Seitenaufrufe, Sitzungen und Anfragen je Tag", ["Tag", "Seitenaufrufe", "Sitzungen", "Anfragen"],
            d.tage.map((t) => [esc(datumText(t.tag)), STAT_ZAHL.format(t.seitenaufrufe), STAT_ZAHL.format(t.sitzungen), STAT_ZAHL.format(t.bestellungen)]), "Keine Tage.")}
        </details>
      </section>

      <section aria-labelledby="stat-trichter-titel">
        <h2 class="mt-2" id="stat-trichter-titel">Weg zur Anfrage (Sitzungen)</h2>
        <p class="klein-text">Basis: ${STAT_ZAHL.format(Number(a.sitzungen) || 0)} Sitzungen mit Einwilligung; Prozent bezogen auf alle Sitzungen.</p>
        <div class="stat-karte">${statBalken(trichter, "Weg zur Anfrage")}</div>
        <details class="stat-tabelle"><summary>Als Tabelle anzeigen</summary>
          ${tabelle("stat-trichter-titel", "Weg zur Anfrage", ["Schritt", "Sitzungen"], trichter.map((t) => [esc(t.name), esc(t.text)]), "Keine Daten.")}
        </details>
      </section>

      <div class="stat-zwei">
        <section aria-labelledby="stat-seiten-titel">
          <h2 class="mt-2" id="stat-seiten-titel">Top-Seiten</h2>
          ${tabelle("stat-seiten-titel", "Meistbesuchte Seiten", ["Seite", "Aufrufe"], d.top_seiten.map((s) => [esc(s.seite.replace(pfad, "/")), statKlein(s.aufrufe)]), "Keine Seitenaufrufe.")}
        </section>
        <section aria-labelledby="stat-produkte-titel">
          <h2 class="mt-2" id="stat-produkte-titel">Top-Produkte</h2>
          ${tabelle("stat-produkte-titel", "Produkte nach Ansichten", ["Produkt", "Ansichten", "In den Warenkorb"], d.top_produkte.map((p) => [esc(statProduktName(p.produkt)), statKlein(p.ansichten), statKlein(p.warenkorb)]), "Keine Produktdaten.")}
        </section>
        <section aria-labelledby="stat-geraete-titel">
          <h2 class="mt-2" id="stat-geraete-titel">Geräte (Sitzungen)</h2>
          ${tabelle("stat-geraete-titel", "Sitzungen nach Gerät", ["Gerät", "Sitzungen"], d.geraete.map((g) => [esc(STAT_GERAET[g.wert] || g.wert), statKlein(g.sitzungen)]), "Keine Sitzungen.")}
        </section>
        <section aria-labelledby="stat-herkunft-titel">
          <h2 class="mt-2" id="stat-herkunft-titel">Herkunft (Sitzungen)</h2>
          ${tabelle("stat-herkunft-titel", "Sitzungen nach Herkunft", ["Herkunft", "Sitzungen"], d.herkunft.map((h) => [esc(STAT_HERKUNFT[h.wert] || h.wert), statKlein(h.sitzungen)]), "Keine Sitzungen.")}
        </section>
      </div>

      <section aria-labelledby="stat-weitere-titel">
        <h2 class="mt-2" id="stat-weitere-titel">Weitere Zähler</h2>
        ${tabelle("stat-weitere-titel", "Weitere Zähler", ["Ereignis", "Anzahl"], zaehler.map(([n, w]) => [esc(n), STAT_ZAHL.format(Number(w) || 0)]), "")}
      </section>`;
  }

  // Tooltip für Säulen und Balken (Maus und Tastatur-Fokus auf der Grafik)
  ziel.addEventListener("mousemove", (e) => {
    const g = e.target.closest(".stat-ziel");
    if (!g) { tip.hidden = true; return; }
    tip.textContent = g.dataset.tip;
    tip.hidden = false;
    const x = Math.min(window.innerWidth - tip.offsetWidth - 8, e.clientX + 12);
    tip.style.left = `${Math.max(8, x)}px`;
    tip.style.top = `${e.clientY + 14}px`;
  });
  ziel.addEventListener("mouseleave", () => { tip.hidden = true; });

  let verzoegerung;
  form.addEventListener("change", () => { clearTimeout(verzoegerung); verzoegerung = setTimeout(laden, 250); });
  form.addEventListener("reset", () => { setTimeout(laden, 0); melde("Filter zurückgesetzt: letzte 7 Tage, ohne Admins."); });
  laden();
}

const KONTO_START = {
  "anmelden.html": seiteAnmelden, "registrieren.html": seiteRegistrieren,
  "passwort-vergessen.html": seiteVergessen, "passwort-neu.html": seitePasswortNeu, "konto.html": seiteKonto,
  "admin.html": seiteAdmin, "admin-statistik.html": seiteAdminStatistik
};

// Adresse nach einem Link aus der E-Mail aufräumen (Code und Fehler nicht in Verlauf und Lesezeichen)
function linkAufraeumen() {
  if (["code", "error", "error_code", "error_description"].some((k) => START_PARAMETER.has(k))) {
    history.replaceState(null, "", location.pathname);
  }
}

async function anmeldungStarten() {
  const seitenStart = KONTO_START[SEITE];
  if (!dbEingerichtet() || !window.supabase) {
    kontoKopf(false);
    statGruppeFestlegen(null);
    anmeldungGeprueftSetzen(null);
    if (seitenStart) kontoNichtEingerichtet();
    return;
  }
  // Sofort aus dem Speicher anzeigen, danach von Supabase bestätigen lassen
  kontoKopf(Boolean(lokalerSpeicher.getItem(ANMELDE_SCHLUESSEL)));
  const client = sb();
  client.auth.onAuthStateChange((ereignis, s) => {
    kontoKopf(Boolean(s));
    if (ereignis === "SIGNED_OUT") document.dispatchEvent(new CustomEvent("bc:abgemeldet"));
  });
  let session = null, fehler = null;
  try {
    const r = await mitFrist(client.auth.getSession());
    session = r.data.session;
    fehler = r.error;
  } catch (f) {
    fehler = f;
  }
  // Gespeicherte Anmeldung beim Server bestätigen lassen; ungültige oder abgelaufene im Browser löschen
  if (session) {
    try {
      const u = await mitFrist(client.auth.getUser());
      const st = u.error && u.error.status;
      if (u.error && (st === 401 || st === 403 || ["bad_jwt", "session_not_found", "user_not_found", "refresh_token_not_found"].includes(u.error.code))) {
        await client.auth.signOut({ scope: "local" });
        session = null;
        fehler = { code: "session_not_found" };
      }
    } catch (f) { /* keine Verbindung: Anmeldung vorerst behalten */ }
  }
  kontoKopf(Boolean(session));
  statGruppeFestlegen(session);
  anmeldungGeprueftSetzen(session);
  linkAufraeumen();
  if (seitenStart) seitenStart({
    session, fehler,
    linkFehler: START_PARAMETER.get("error_code") || START_PARAMETER.get("error"),
    kamMitCode: START_PARAMETER.has("code")
  });
}

/* 14. Statistik mit Einwilligung (Version 11, Entscheidungen R32 bis R36) ---------------
   Eigene Messung ohne Drittanbieter; gespeichert in Supabase (Frankfurt), höchstens 30 Tage.
   Stufe 0 (ohne Einwilligung): nur Seitenaufruf und Banner-Entscheidung, nichts im Browser gespeichert.
   Stufe 1 (mit Einwilligung): zufällige Sitzungsnummer im sessionStorage, alle Ereignisse des Messplans.
   Nie gesendet: Namen, E-Mails, Konto-ID, Anfragenummer, Formulareingaben, Adresse mit Parametern.
   Messplan: planung/statistik-implementierungsplan_V1.0.md, Abschnitt 3. */
const STATISTIK = {
  stufe0: true,                        // false = ohne Einwilligung gar nichts senden (rechtlich prüfen)
  fassung: "2026-12-04b",               // Fassung der Datenschutzerklärung; neue Fassung = Banner erscheint erneut
  laufzeitTage: 183,                   // Einwilligung gilt 6 Monate (R33)
  schluessel: "bc-einwilligung",       // localStorage: nur die Entscheidung
  sitzungSchluessel: "bc-statistik-sitzung",   // sessionStorage: zufällige Nummer, nur mit Einwilligung
  sitzungMinuten: 30
};
// Je Ereignis erlaubte Parameter (die Datenbank prüft dieselbe Liste noch einmal)
const STAT_EREIGNISSE = {
  page_view: ["seite", "herkunft"], consent_update: ["einwilligung"], view_item_list: [],
  view_item: ["produkt"], select_item: ["produkt"],
  add_to_cart: ["produkt", "menge", "wert_netto"], remove_from_cart: ["produkt", "menge", "wert_netto"],
  view_cart: ["wert_netto"], begin_checkout: ["wert_netto"], form_start: [],
  purchase: ["wert_netto", "positionen"], file_download: ["art"], generate_lead: ["methode"],
  sign_up: [], login: [], preis_auf_anfrage: ["produkt"], exception: ["art"]
};
const STAT_OHNE_EINWILLIGUNG = ["page_view", "consent_update"];
const statWarteschlange = [];
let statUhr = null;
let statEntscheidungOffen = false;     // Banner sichtbar, noch keine Wahl: Ereignisse warten
let statGruppe = null;                 // besucher | kunde | admin (aus der Anmeldung, nie eine Konto-ID)
let statGruppeGesetzt;
const statGruppeBereit = new Promise((r) => { statGruppeGesetzt = r; });

// Browser-Signale „nicht verfolgen“ (Do Not Track, Global Privacy Control) gelten wie „Nur notwendige“
function statSignalAus() {
  try { return navigator.globalPrivacyControl === true || navigator.doNotTrack === "1" || window.doNotTrack === "1"; } catch (e) { return false; }
}
// Bots und automatisierte Browser zählen nicht (der User-Agent wird nur gelesen, nie gesendet)
function statIstBot() {
  try {
    return navigator.webdriver === true ||
      /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|phantom|selenium|puppeteer|playwright/i.test(navigator.userAgent || "");
  } catch (e) { return true; }
}
function einwilligungLesen() {
  try {
    const e = JSON.parse(lokalerSpeicher.getItem(STATISTIK.schluessel) || "null");
    if (!e || e.fassung !== STATISTIK.fassung || typeof e.statistik !== "boolean") return null;
    const tage = (Date.now() - Date.parse(e.datum)) / 86400000;
    return tage >= 0 && tage <= STATISTIK.laufzeitTage ? e : null;   // nach 6 Monaten erneut fragen
  } catch (f) { return null; }
}
const statistikErlaubt = () => { const e = einwilligungLesen(); return Boolean(e && e.statistik); };

function statUuid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
// Sitzungsnummer: nur mit Einwilligung; endet mit dem Tab oder nach 30 Minuten ohne Aktivität
function statSitzung() {
  let s = null;
  try { s = JSON.parse(sessionStorage.getItem(STATISTIK.sitzungSchluessel) || "null"); } catch (e) { s = null; }
  const jetzt = Date.now();
  if (!s || !/^[0-9a-f-]{36}$/.test(s.id) || !(jetzt - s.zuletzt <= STATISTIK.sitzungMinuten * 60000)) s = { id: statUuid() };
  s.zuletzt = jetzt;
  try { sessionStorage.setItem(STATISTIK.sitzungSchluessel, JSON.stringify(s)); } catch (e) { return null; }
  return s.id;
}
const statGeraet = () => (window.innerWidth < 768 ? "mobil" : window.innerWidth < 1100 ? "tablet" : "desktop");
function statHerkunft() {
  let r = null;
  try { r = document.referrer ? new URL(document.referrer) : null; } catch (e) { r = null; }
  if (!r) return "direkt";
  if (r.host === location.host) return "intern";
  return /(^|\.)(google|bing|duckduckgo|ecosia|yahoo|startpage|qwant|yandex|baidu)\./i.test(r.hostname) ? "suche" : "extern";
}
const statSeite = () => (location.pathname.replace(/[^A-Za-z0-9/_.-]/g, "") || "/").slice(0, 100);
const korbNetto = (korb) => Math.round(summe(korb, (p) => preisNetto(p.art, p.menge)) * 100) / 100;

// Ein Ereignis vormerken. Darf die Seite nie stören, deshalb alles in try/catch.
function messen(ereignis, parameter = {}) {
  try {
    if (!dbEingerichtet() || statIstBot() || !STAT_EREIGNISSE[ereignis]) return;
    const stufe = statistikErlaubt() ? 1 : 0;
    if (stufe === 0 && (!STATISTIK.stufe0 || statSignalAus() || !STAT_OHNE_EINWILLIGUNG.includes(ereignis))) return;
    const e = { ereignis, stufe, geraet: statGeraet() };
    STAT_EREIGNISSE[ereignis].forEach((k) => { if (parameter[k] !== undefined && parameter[k] !== null) e[k] = parameter[k]; });
    if (stufe === 1) {
      const id = statSitzung();
      if (!id) return;
      e.sitzung_id = id;
    }
    statWarteschlange.push(e);
    clearTimeout(statUhr);
    statUhr = setTimeout(statSenden, statWarteschlange.length >= 20 ? 0 : 1500);
  } catch (f) { /* Messung ist nie wichtiger als die Seite */ }
}

// Gebündelt senden (höchstens 20 je Aufruf). Beim Verlassen der Seite sofort und mit keepalive.
async function statSenden(beimVerlassen) {
  clearTimeout(statUhr);
  if (!statWarteschlange.length) return;
  if (statEntscheidungOffen && !beimVerlassen) return;            // erst die Wahl im Banner abwarten
  if (!beimVerlassen) await Promise.race([statGruppeBereit, new Promise((r) => setTimeout(r, 4000))]);
  const gruppe = statGruppe || (lokalerSpeicher.getItem(ANMELDE_SCHLUESSEL) ? "kunde" : "besucher");
  const paket = statWarteschlange.splice(0, 20)
    .filter((e) => !(e.stufe === 0 && gruppe === "admin"))        // Admins zählen ohne Einwilligung gar nicht
    .map((e) => Object.assign(e, { nutzergruppe: e.stufe === 1 ? gruppe : "besucher" }));
  if (statWarteschlange.length) statUhr = setTimeout(() => statSenden(beimVerlassen), 0);
  if (!paket.length) return;
  const c = window.BC_SUPABASE;
  try {
    await fetch(`${c.url}/rest/v1/rpc/statistik_erfassen`, {
      method: "POST", keepalive: true, credentials: "omit",
      headers: { "Content-Type": "application/json", apikey: c.publishableKey },
      body: JSON.stringify({ p_ereignisse: paket })
    });
  } catch (f) { /* keine Verbindung: Ereignisse werden verworfen */ }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") statSenden(true); });
window.addEventListener("pagehide", () => statSenden(true));

// Nutzergruppe aus der Anmeldung (nur besucher/kunde/admin; keine Konto-ID verlässt diese Funktion)
async function statGruppeFestlegen(session) {
  if (!session || statIstBot()) { statGruppe = "besucher"; statGruppeGesetzt(); return; }
  try {
    const r = await mitFrist(sb().from("konto").select("rolle(code)").eq("konto_id", session.user.id).maybeSingle());
    statGruppe = r.data && r.data.rolle && r.data.rolle.code === "ADMIN" ? "admin" : "kunde";
  } catch (f) { statGruppe = "kunde"; }
  statGruppeGesetzt();
}

// „Preis auf Anfrage“ je Produkt höchstens einmal pro Seite zählen
const statPreisGezaehlt = new Set();
function statPreisAufAnfrage(produkt) {
  if (statPreisGezaehlt.has(produkt)) return;
  statPreisGezaehlt.add(produkt);
  messen("preis_auf_anfrage", { produkt });
}

/* Banner: unten am Bildschirm, im Quelltext direkt nach dem Sprunglink (früh per Tastatur erreichbar).
   Drei gleichwertige Buttons, nichts vorausgewählt; Widerruf über „Cookie-Einstellungen“ im Fuß. */
(function () {
  const b = document.createElement("section");
  b.className = "cookie-banner";
  b.id = "cookie-banner";
  b.setAttribute("aria-labelledby", "cookie-titel");
  b.hidden = true;
  b.innerHTML = `<div class="cookie-innen">
      <h2 id="cookie-titel" tabindex="-1">Statistik: Dürfen wir zählen, wie unser Shop genutzt wird?</h2>
      <p>Wir zählen anonym, welche Seiten und Produkte genutzt werden und wo Anfragen abbrechen, um den Shop zu verbessern.
        Ohne Drittanbieter, ohne Namen und E-Mail-Adressen, 30 Tage gespeichert (Frankfurt).
        Widerruf jederzeit über „Cookie-Einstellungen“ unten auf jeder Seite.
        <a href="${BASIS}datenschutz.html#statistik">Datenschutzerklärung</a></p>
      <p class="cookie-stand" id="cookie-stand"></p>
      <div class="cookie-knoepfe">
        <button class="btn cookie-knopf" type="button" data-cookie="erlauben">Statistik erlauben</button>
        <button class="btn cookie-knopf" type="button" data-cookie="ablehnen">Nur notwendige</button>
        <button class="btn cookie-knopf" type="button" data-cookie="einstellungen" aria-expanded="false" aria-controls="cookie-details">Einstellungen</button>
      </div>
      <div id="cookie-details" class="cookie-details" hidden>
        <h3>Was gespeichert wird und wie lange</h3>
        <div class="tabelle-rahmen" role="region" aria-label="Speicher-Einträge mit Laufzeit" tabindex="0">
          <table class="admin-tabelle">
            <thead><tr><th scope="col">Eintrag</th><th scope="col">Ort</th><th scope="col">Zweck</th><th scope="col">Laufzeit</th><th scope="col">Notwendig</th></tr></thead>
            <tbody>
              <tr><td>bc-einwilligung</td><td>Browser (localStorage)</td><td>Ihre Entscheidung merken</td><td>6 Monate</td><td>ja</td></tr>
              <tr><td>bc-statistik-sitzung</td><td>Browser (sessionStorage)</td><td>Seitenaufrufe einer Sitzung zusammenfassen (zufällige Nummer, kein Bezug zu Ihrer Person)</td><td>bis der Tab geschlossen wird, spätestens 30 Minuten ohne Aktivität</td><td>nein, nur mit Einwilligung</td></tr>
              <tr><td>bc-warenkorb</td><td>Browser (sessionStorage)</td><td>Warenkorb</td><td>bis der Tab geschlossen wird</td><td>ja</td></tr>
              <tr><td>bc-anmeldung</td><td>Browser (localStorage)</td><td>angemeldet bleiben</td><td>bis zur Abmeldung</td><td>ja, nur bei Anmeldung</td></tr>
              <tr><td>Statistik-Einträge</td><td>Datenbank Supabase, Frankfurt</td><td>Kennzahlen für den Shop-Betreiber, ohne Namen und E-Mails</td><td>30 Tage</td><td>nein, nur mit Einwilligung (anonyme Seitenaufrufe auch ohne)</td></tr>
            </tbody>
          </table>
        </div>
        <p class="klein-text">Ohne Einwilligung zählen wir nur anonym, welche Seite aufgerufen wurde, ohne Speicher in Ihrem Browser. Es werden keine Drittanbieter eingebunden. <span class="demo-marke">Demo-Entwurf, rechtlich prüfen lassen.</span></p>
        <p><button class="link-knopf" type="button" data-cookie="schliessen">Einstellungen schließen</button></p>
      </div>
    </div>`;
  const sprung = document.querySelector(".sprunglink");
  if (sprung) sprung.after(b); else document.body.prepend(b);

  const details = b.querySelector("#cookie-details");
  const knopfDetails = b.querySelector('[data-cookie="einstellungen"]');
  const stand = b.querySelector("#cookie-stand");
  let geoeffnetVon = null;

  function abstand() { document.body.style.paddingBottom = b.hidden ? "" : `${b.offsetHeight}px`; }
  function standZeigen() {
    const e = einwilligungLesen();
    stand.textContent = !e ? ""
      : e.statistik ? `Ihre Auswahl: Statistik erlaubt (seit ${datumText(e.datum)}). Mit „Nur notwendige“ widerrufen Sie sofort.`
      : `Ihre Auswahl: nur notwendige (seit ${datumText(e.datum)}).`;
  }
  function detailsSetzen(offen) {
    details.hidden = !offen;
    knopfDetails.setAttribute("aria-expanded", String(offen));
    abstand();
  }
  function zeigen(mitDetails, fokus) {
    standZeigen();
    b.hidden = false;
    detailsSetzen(mitDetails);
    if (fokus) b.querySelector("#cookie-titel").focus();
  }
  function schliessen() {
    b.hidden = true;
    abstand();
    const ziel = geoeffnetVon || document.querySelector("h1");
    geoeffnetVon = null;
    if (ziel) { if (ziel.tagName === "H1") ziel.setAttribute("tabindex", "-1"); ziel.focus(); }
  }
  function entscheiden(erlaubt) {
    const vorher = einwilligungLesen();
    lokalerSpeicher.setItem(STATISTIK.schluessel, JSON.stringify({ fassung: STATISTIK.fassung, statistik: erlaubt, datum: new Date().toISOString() }));
    statEntscheidungOffen = false;
    if (erlaubt) {
      // Seitenaufruf dieser Seite gehört schon zur Sitzung (gemessen, aber noch nicht gesendet)
      const id = statSitzung();
      statWarteschlange.forEach((e) => { if (e.stufe === 0 && id) Object.assign(e, { stufe: 1, sitzung_id: id }); });
    } else {
      try { sessionStorage.removeItem(STATISTIK.sitzungSchluessel); } catch (e) { /* nichts zu tun */ }
      for (let i = statWarteschlange.length - 1; i >= 0; i--) if (statWarteschlange[i].stufe === 1) statWarteschlange.splice(i, 1);
    }
    if (!vorher || vorher.statistik !== erlaubt) messen("consent_update", { einwilligung: erlaubt ? "erlaubt" : "abgelehnt" });
    statSenden();
    schliessen();
    melde(erlaubt
      ? "Danke, die Statistik ist erlaubt. Widerrufen können Sie jederzeit über „Cookie-Einstellungen“ unten auf der Seite."
      : "Gespeichert: nur notwendige Speicher. Es wird keine Statistik mit Sitzung erfasst.");
  }

  b.addEventListener("click", (e) => {
    const k = e.target.closest("[data-cookie]");
    if (!k) return;
    const was = k.dataset.cookie;
    if (was === "erlauben") entscheiden(true);
    if (was === "ablehnen") entscheiden(false);
    if (was === "einstellungen") detailsSetzen(details.hidden);
    if (was === "schliessen") { if (einwilligungLesen()) schliessen(); else { detailsSetzen(false); knopfDetails.focus(); } }
  });
  document.querySelectorAll("[data-cookie-oeffnen]").forEach((k) => k.addEventListener("click", () => {
    geoeffnetVon = k;
    zeigen(true, true);
  }));
  window.addEventListener("resize", () => { if (!b.hidden) abstand(); });

  // Beim ersten Besuch (oder nach 6 Monaten / neuer Fassung) sofort fragen, auf jeder Seite.
  // Sendet der Browser „nicht verfolgen“, wird trotzdem gefragt; ohne Wahl zählt dann gar nichts.
  if (dbEingerichtet() && !einwilligungLesen()) {
    statEntscheidungOffen = true;
    zeigen(false, false);
  }
})();

/* Ereignisse beim Laden der Seite */
(function () {
  messen("page_view", { seite: statSeite(), herkunft: statHerkunft() });
  if (SEITE === "shop.html") {
    messen("view_item_list");
    document.addEventListener("click", (e) => {
      const a = e.target.closest('a[href*="produkte/"]');
      if (a) messen("select_item", { produkt: a.getAttribute("href").split("/").pop().replace(/\.html.*$/, "") });
    });
  }
  const produktForm = location.pathname.includes("/produkte/") && document.querySelector("form.kauf");
  if (produktForm) messen("view_item", { produkt: produktForm.dataset.id });
  // Warenkorbwert erst messen, wenn die Preise aus der Datenbank da sind (sonst zählt der Rückfall-Preis)
  function nachPreisen(fn) {
    if (!brauchtDaten() || !dbEingerichtet()) { fn(); return; }
    const warten = () => { if (DB.zustand === "ok" || DB.zustand === "fehler") { document.removeEventListener("bc:daten", warten); fn(); } };
    document.addEventListener("bc:daten", warten);
  }
  const korb = korbLesen();
  if (document.getElementById("korb-app") && korb.length) nachPreisen(() => messen("view_cart", { wert_netto: korbNetto(korbLesen()) }));
  const kasse = document.getElementById("kasse-form");
  if (kasse && korb.length) {
    nachPreisen(() => messen("begin_checkout", { wert_netto: korbNetto(korbLesen()) }));
    kasse.addEventListener("focusin", () => messen("form_start"), { once: true });   // nur das Ereignis, nie Eingaben
  }
})();

/* 12. Daten laden (am Ende, damit alle Abschnitte oben auf „bc:daten“ hören) */
datenLaden(false);
anmeldungStarten();
