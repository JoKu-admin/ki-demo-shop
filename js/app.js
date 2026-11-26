/* =========================================================
   KI-Dienstleistungen – Demo-Shop
   1 Merker „JavaScript läuft“   2 Handy-Menü   3 Aktiver Menüpunkt
   4 Einblenden   5 Hilfen (Geld in Cent, Speicher)   6 Meldungen
   7 Warenkorb-Zähler   8 Produktseite   9 Warenkorb-Seite
   10 Kasse   11 Kontaktformular
   Demo: keine Zahlung, es wird nichts gesendet. Keine Bibliotheken.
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

/* 5. Hilfen ------------------------------------------------ */
const MAX_MENGE = 15;                 // höchstens 15 Stück je Artikel
const SPEICHER = "kd-warenkorb";      // Name im sessionStorage
const MWST_SATZ = 19;                 // Prozent, in allen Preisen enthalten

// Alle Beträge sind ganze Cent (keine Kommazahlen beim Rechnen). Ausgabe in Euro mit 2 Nachkommastellen.
const euroFormat = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const euro = (cent) => euroFormat.format(cent / 100);
const mwstAnteil = (bruttoCent) => Math.round(bruttoCent * MWST_SATZ / (100 + MWST_SATZ));

// Fiktive Versandkosten in Cent (Demo, anpassbar). Schulungen werden nicht versendet.
const VERSAND = {
  merch:   { standard: { DE: 490, EU: 990 }, express: { DE: 990, EU: 1990 } },
  rechner: { standard: { DE: 2900, EU: 4900 } }      // Spedition, kein Express
};
const LIEFERZEIT = {
  merch:   { standard: { DE: "3–5 Werktage", EU: "5–8 Werktage" }, express: { DE: "1–2 Werktage", EU: "2–4 Werktage" } },
  rechner: "auf Anfrage",
  schulung: "Termin nach Absprache"
};

// Text sicher in HTML einsetzen (Inhalte aus dem Speicher nie ungeprüft einbauen)
const esc = (t) => String(t).replace(/[&<>"']/g, (z) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[z]));

// Im Speicher stehen nur Artikeldaten, nie Namen, Adressen oder E-Mails.
function korbLesen() {
  try {
    const roh = JSON.parse(sessionStorage.getItem(SPEICHER) || "[]");
    return Array.isArray(roh) ? roh.filter(positionGueltig) : [];
  } catch (e) {
    return [];
  }
}
function positionGueltig(p) {
  return p && typeof p.id === "string" && typeof p.name === "string" &&
    Number.isInteger(p.preisCent) && p.preisCent >= 0 &&
    Number.isInteger(p.menge) && p.menge >= 1 && p.menge <= MAX_MENGE &&
    ["merch", "rechner", "schulung"].includes(p.art);
}
function korbSpeichern(korb) {
  try { sessionStorage.setItem(SPEICHER, JSON.stringify(korb)); } catch (e) { /* Speicher gesperrt: Demo läuft ohne */ }
  zaehlerAktualisieren(korb);
}
function korbLeeren() {
  try { sessionStorage.removeItem(SPEICHER); } catch (e) { /* nichts zu tun */ }
  zaehlerAktualisieren([]);
}
const stueck = (korb) => korb.reduce((s, p) => s + p.menge, 0);
const warenwert = (korb) => korb.reduce((s, p) => s + p.preisCent * p.menge, 0);

// Welche Versandart braucht der Warenkorb? Rechner bestimmen den Versand (Spedition).
function versandTyp(korb) {
  if (korb.some((p) => p.art === "rechner")) return "rechner";
  if (korb.some((p) => p.art === "merch")) return "merch";
  return "keiner";
}
// Versandkosten in Cent oder null, solange Land/Versandart fehlen
function versandkosten(korb, land, art) {
  const typ = versandTyp(korb);
  if (typ === "keiner") return 0;
  if (!land) return null;
  const zone = land === "DE" ? "DE" : "EU";
  if (typ === "rechner") return VERSAND.rechner.standard[zone];
  return art ? VERSAND.merch[art][zone] : null;
}
function lieferzeitText(p) {
  if (p.art === "merch") return `${LIEFERZEIT.merch.standard.DE} (Deutschland), ${LIEFERZEIT.merch.standard.EU} (EU)`;
  return LIEFERZEIT[p.art];
}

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
  const anzahl = stueck(korb);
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

/* 8. Produktseite: Menge, Größe, „In den Warenkorb“ ----------- */
document.querySelectorAll("form.kauf").forEach((form) => {
  const d = form.dataset;
  const input = form.querySelector(".menge input");
  const mengeHinweis = form.querySelector("#menge-fehler");
  const gruppe = form.querySelector("fieldset.optionen");

  // Tippen über 15 wird sofort begrenzt und erklärt
  input.addEventListener("input", () => {
    if (parseInt(input.value, 10) > MAX_MENGE) {
      input.value = MAX_MENGE;
      mengeHinweis.textContent = `Höchstens ${MAX_MENGE} Stück pro Artikel.`;
    } else {
      mengeHinweis.textContent = "";
    }
  });
  input.addEventListener("blur", () => mengeBegrenzen(input));
  form.querySelectorAll("[data-schritt]").forEach((b) => b.addEventListener("click", () => {
    const vorher = parseInt(input.value, 10) || 1;
    const neu = vorher + Number(b.dataset.schritt);
    input.value = Math.min(MAX_MENGE, Math.max(1, neu));
    mengeHinweis.textContent = neu > MAX_MENGE ? `Höchstens ${MAX_MENGE} Stück pro Artikel.` : "";
    ansage(`Menge: ${input.value}`);
  }));
  if (gruppe) gruppe.addEventListener("change", () => fehlerLoeschen(gruppe));

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    let variante = "";
    if (gruppe) {
      const gewaehlt = gruppe.querySelector("input:checked");
      if (!gewaehlt) {
        const was = gruppe.dataset.bezeichnung || "eine Variante"; // z. B. „eine Größe“, „ein Format“
        fehlerSetzen(gruppe, `Bitte wählen Sie ${was}.`);
        melde(`Bitte wählen Sie zuerst ${was}.`, { text: "Hilfe", href: BASIS + "faq.html#bestellung" });
        gruppe.querySelector("input").focus();
        return;
      }
      variante = gewaehlt.value;
    }
    const menge = mengeBegrenzen(input);
    const korb = korbLesen();
    const vorhanden = korb.find((p) => p.id === d.id && p.variante === variante);
    let zusatz = "";
    if (vorhanden) {
      const summe = vorhanden.menge + menge;
      vorhanden.menge = Math.min(MAX_MENGE, summe);
      if (summe > MAX_MENGE) zusatz = ` Höchstens ${MAX_MENGE} Stück je Artikel, jetzt ${vorhanden.menge}.`;
    } else {
      // DEMO: Der Preis kommt aus dem HTML. ECHTBETRIEB: Der Server prüft jeden Preis gegen die Datenbank.
      korb.push({
        id: d.id, name: d.name, variante, menge,
        preisCent: parseInt(d.preisCent, 10), art: d.art, bild: d.bild, url: d.url
      });
    }
    korbSpeichern(korb);
    const text = `${menge} × ${d.name}${variante ? " (" + variante + ")" : ""} liegt jetzt im Warenkorb.${zusatz}`;
    melde(text, { text: "Zum Warenkorb", href: BASIS + "warenkorb.html" });
  });
});

/* 9. Warenkorb-Seite ---------------------------------------- */
(function () {
  const ziel = document.getElementById("korb-app");
  if (!ziel) return;

  function versandZeile(korb) {
    const typ = versandTyp(korb);
    if (typ === "keiner") return `<div><dt>Versand</dt><dd>entfällt (Schulung)</dd></div>`;
    if (typ === "rechner") {
      return `<div><dt>Versand Deutschland (Spedition)</dt><dd>${euro(VERSAND.rechner.standard.DE)}</dd></div>
        <div><dt>Versand EU (Spedition)</dt><dd>${euro(VERSAND.rechner.standard.EU)}</dd></div>`;
    }
    return `<div><dt>Versand Deutschland</dt><dd>Standard ${euro(VERSAND.merch.standard.DE)}<br>Express ${euro(VERSAND.merch.express.DE)}</dd></div>
      <div><dt>Versand EU</dt><dd>Standard ${euro(VERSAND.merch.standard.EU)}<br>Express ${euro(VERSAND.merch.express.EU)}</dd></div>`;
  }

  function zeichnen() {
    const korb = korbLesen();
    if (!korb.length) {
      ziel.innerHTML = `<div class="leer">
          <h2 id="korb-titel" tabindex="-1">Ihr Warenkorb ist leer.</h2>
          <p>Stöbern Sie im Shop und legen Sie Artikel hinein.</p>
          <a class="btn btn-dunkel" href="${BASIS}shop.html">Zum Shop</a>
        </div>`;
      return;
    }
    const zeilen = korb.map((p, i) => {
      const titel = esc(p.name) + (p.variante ? ` (${esc(p.variante)})` : "");
      return `<li class="korb-pos">
        <img src="${esc(BASIS + p.bild)}" alt="" width="96" height="96">
        <div>
          <h3><a href="${esc(BASIS + p.url)}">${titel}</a></h3>
          <p class="korb-meta">Einzelpreis ${euro(p.preisCent)}${p.art === "schulung" ? " pro Tag" : ""} · Lieferzeit: ${esc(lieferzeitText(p))}</p>
          <div class="korb-aktionen">
            <div class="menge" role="group" aria-label="${p.art === "schulung" ? "Anzahl Tage" : "Menge"} für ${titel}">
              <button type="button" data-aktion="minus" data-index="${i}" aria-label="Eins weniger">−</button>
              <input type="number" inputmode="numeric" min="1" max="${MAX_MENGE}" value="${p.menge}" data-index="${i}" aria-label="${p.art === "schulung" ? "Anzahl Tage" : "Menge"}">
              <button type="button" data-aktion="plus" data-index="${i}" aria-label="Eins mehr">+</button>
            </div>
            <button type="button" class="link-knopf" data-aktion="entfernen" data-index="${i}">Entfernen<span class="sr-only">: ${titel}</span></button>
          </div>
        </div>
        <p class="korb-pos-preis">${euro(p.preisCent * p.menge)}</p>
      </li>`;
    }).join("");

    const wert = warenwert(korb);
    ziel.innerHTML = `<div class="korb-layout">
        <section aria-labelledby="korb-titel">
          <h2 id="korb-titel" tabindex="-1" class="sr-only">Artikel im Warenkorb</h2>
          <ul class="korb-liste">${zeilen}</ul>
          <p style="margin-top:1.25rem"><a class="zurueck" href="${BASIS}shop.html"><span aria-hidden="true">←</span> Weiter einkaufen</a></p>
        </section>
        <aside class="summen" aria-labelledby="summen-titel">
          <h2 id="summen-titel">Übersicht</h2>
          <dl>
            <div><dt>Zwischensumme (${stueck(korb)} ${stueck(korb) === 1 ? "Artikel" : "Artikel"})</dt><dd>${euro(wert)}</dd></div>
            ${versandZeile(korb)}
            <div class="gesamt"><dt>Summe ohne Versand</dt><dd>${euro(wert)}</dd></div>
          </dl>
          <p class="klein-text">Alle Preise inkl. ${MWST_SATZ}&nbsp;% MwSt. (enthalten: ${euro(mwstAnteil(wert))}). Die Gesamtsumme mit Versand sehen Sie in der Kasse, sobald Sie Land und Versandart wählen. <a href="${BASIS}faq.html#versand">Versandkosten</a></p>
          <a class="btn btn-dunkel" href="${BASIS}kasse.html">Zur Kasse</a>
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
    let text = `Menge ${p.name}: ${p.menge}. Zwischensumme ${euro(warenwert(korb))}.`;
    if (neu > MAX_MENGE) text = `Höchstens ${MAX_MENGE} Stück. ` + text;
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

/* 10. Kasse -------------------------------------------------- */
(function () {
  const form = document.getElementById("kasse-form");
  if (!form) return;
  const app = document.getElementById("kasse-app");
  const korb = korbLesen();

  if (!korb.length) {
    app.innerHTML = `<div class="leer">
        <h2>Ihr Warenkorb ist leer.</h2>
        <p>Für die Kasse brauchen Sie mindestens einen Artikel.</p>
        <a class="btn btn-dunkel" href="${BASIS}shop.html">Zum Shop</a>
      </div>`;
    return;
  }

  const typ = versandTyp(korb);
  const versandGruppe = document.getElementById("versand-gruppe");
  const zahlGruppe = document.getElementById("zahlung-gruppe");
  const summeBox = document.getElementById("kasse-summe");
  const fehlerBox = document.getElementById("fehlerliste");
  const schulungStart = document.getElementById("schulung-start-feld");

  // Versandarten passend zum Warenkorb anzeigen
  const standardInfo = form.querySelector('[data-versand-info="standard"]');
  const expressInfo = form.querySelector('[data-versand-info="express"]');
  if (typ === "keiner") {
    versandGruppe.hidden = true;
    document.getElementById("kein-versand").hidden = false;
  } else if (typ === "rechner") {
    // Mit KI-Rechner gibt es nur eine Versandart: Spedition. Keine Auswahl nötig.
    versandGruppe.querySelector(".wahl-liste").hidden = true;
    const info = document.getElementById("versand-rechner");
    info.textContent = `Versand per Spedition, versichert: Deutschland ${euro(VERSAND.rechner.standard.DE)}, EU ${euro(VERSAND.rechner.standard.EU)}. Gilt für die ganze Bestellung. Express ist nicht möglich. Lieferzeit auf Anfrage.`;
    info.hidden = false;
  } else {
    standardInfo.textContent = `Deutschland ${euro(VERSAND.merch.standard.DE)} (${LIEFERZEIT.merch.standard.DE}) · EU ${euro(VERSAND.merch.standard.EU)} (${LIEFERZEIT.merch.standard.EU})`;
    expressInfo.textContent = `Deutschland ${euro(VERSAND.merch.express.DE)} (${LIEFERZEIT.merch.express.DE}) · EU ${euro(VERSAND.merch.express.EU)} (${LIEFERZEIT.merch.express.EU})`;
  }
  if (korb.some((p) => p.art === "schulung")) schulungStart.hidden = false;

  const wert = (name) => { const el = form.elements[name]; return el ? el.value : ""; };
  const zahlNamen = { paypal: "PayPal", klarna: "Klarna", amazonpay: "Amazon Pay", vorkasse: "Vorkasse (Überweisung)" };

  function lieferzeitGesamt(land, art) {
    const teile = [];
    if (typ === "merch" && land && art) teile.push(`Merchandise: ${LIEFERZEIT.merch[art][land === "DE" ? "DE" : "EU"]}`);
    if (typ === "merch" && !(land && art)) teile.push("Merchandise: je nach Land und Versandart");
    if (typ === "rechner") teile.push("Lieferung auf Anfrage (wir melden uns mit einem Termin)");
    if (korb.some((p) => p.art === "schulung")) teile.push("Schulung: Termin nach Absprache");
    return teile.join(" · ");
  }

  let letzteGesamt = null;
  function summeZeichnen() {
    const land = wert("land");
    const art = typ === "merch" ? wert("versand") : (typ === "rechner" ? "standard" : "");
    const waren = warenwert(korb);
    const versand = versandkosten(korb, land, art);
    const gesamt = versand === null ? null : waren + versand;
    const posten = korb.map((p) => `<div><dt>${p.menge} × ${esc(p.name)}${p.variante ? ` (${esc(p.variante)})` : ""}</dt><dd>${euro(p.preisCent * p.menge)}</dd></div>`).join("");
    summeBox.innerHTML = `
      <h3 id="summe-titel">Ihre Bestellung</h3>
      <dl>
        ${posten}
        <div><dt>Zwischensumme</dt><dd>${euro(waren)}</dd></div>
        <div><dt>Versand</dt><dd>${typ === "keiner" ? "entfällt" : (versand === null ? (typ === "rechner" ? "bitte Lieferland wählen" : "bitte Land und Versandart wählen") : euro(versand))}</dd></div>
        <div class="gesamt"><dt>Gesamtsumme</dt><dd>${gesamt === null ? "–" : euro(gesamt)}</dd></div>
      </dl>
      <p class="klein-text">${gesamt === null ? "" : `Enthält ${MWST_SATZ}&nbsp;% MwSt.: ${euro(mwstAnteil(gesamt))}. `}Keine weiteren Kosten.</p>
      <p class="klein-text"><strong>Lieferzeit:</strong> ${esc(lieferzeitGesamt(land, art))}</p>
      <p class="klein-text"><strong>Zahlungsart:</strong> ${wert("zahlung") ? zahlNamen[wert("zahlung")] : "noch nicht gewählt"}</p>`;
    if (gesamt !== null && gesamt !== letzteGesamt) ansage(`Gesamtsumme jetzt ${euro(gesamt)}.`);
    letzteGesamt = gesamt;
  }
  form.addEventListener("change", summeZeichnen);
  summeZeichnen();

  // Prüfregeln: [Feld, Prüfung, Fehlertext]
  const regeln = [
    ["vorname", (v) => v.trim() !== "", "Bitte geben Sie Ihren Vornamen ein."],
    ["nachname", (v) => v.trim() !== "", "Bitte geben Sie Ihren Nachnamen ein."],
    ["email", (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()), "Bitte geben Sie eine gültige E-Mail-Adresse ein, z. B. name@beispiel.de."],
    ["strasse", (v) => v.trim() !== "", "Bitte geben Sie Straße und Hausnummer ein."],
    ["land", (v) => v !== "", "Bitte wählen Sie das Lieferland."],
    ["plz", (v) => (wert("land") === "DE" ? /^\d{5}$/ : /^[A-Za-z0-9 -]{3,10}$/).test(v.trim()),
      wert("land") === "DE" ? "Die Postleitzahl hat in Deutschland 5 Ziffern." : "Bitte geben Sie eine gültige Postleitzahl ein."],
    ["ort", (v) => v.trim() !== "", "Bitte geben Sie den Ort ein."]
  ];

  function pruefen() {
    const fehler = [];
    regeln.forEach(([name, ok, text]) => {
      const el = document.getElementById(name);
      if (name === "plz") text = wert("land") === "DE" ? "Die Postleitzahl hat in Deutschland 5 Ziffern." : "Bitte geben Sie eine gültige Postleitzahl ein.";
      if (ok(el.value)) fehlerLoeschen(el); else { fehlerSetzen(el, text); fehler.push([el.id, text]); }
    });
    if (typ === "merch") {
      if (wert("versand")) fehlerLoeschen(versandGruppe);
      else { fehlerSetzen(versandGruppe, "Bitte wählen Sie eine Versandart."); fehler.push(["versand-standard", "Bitte wählen Sie eine Versandart."]); }
    }
    if (wert("zahlung")) fehlerLoeschen(zahlGruppe);
    else { fehlerSetzen(zahlGruppe, "Bitte wählen Sie eine Zahlungsart."); fehler.push(["zahlung-paypal", "Bitte wählen Sie eine Zahlungsart."]); }
    const agb = document.getElementById("agb");
    if (agb.checked) fehlerLoeschen(agb);
    else { fehlerSetzen(agb, "Bitte bestätigen Sie die AGB und die Widerrufsbelehrung."); fehler.push(["agb", "Bitte bestätigen Sie die AGB und die Widerrufsbelehrung."]); }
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
      melde(`Es fehlen noch ${fehler.length} Angaben. Die Liste steht oben im Formular.`, { text: "Hilfe", href: BASIS + "faq.html#bestellung" }, { stumm: true });
      return;
    }

    /* ECHTBETRIEB (nicht Teil der Demo):
       Der Browser schickt nur Artikelnummern, Varianten und Mengen an den Server.
       Der Server liest die Preise aus der Datenbank, rechnet alles neu, speichert die Bestellung
       und leitet direkt zum gewählten Zahlungsanbieter weiter. Browser-Preisen wird nie vertraut. */
    const land = wert("land");
    const art = typ === "merch" ? wert("versand") : (typ === "rechner" ? "standard" : "");
    const versand = versandkosten(korb, land, art);
    const gesamt = warenwert(korb) + versand;
    const zahlung = zahlNamen[wert("zahlung")];
    const nummer = "DEMO-" + new Date().toISOString().slice(0, 10).replace(/-/g, "") + "-" + Math.floor(1000 + Math.random() * 9000);
    const posten = korb.map((p) => `<li>${p.menge} × ${esc(p.name)}${p.variante ? ` (${esc(p.variante)})` : ""}: ${euro(p.preisCent * p.menge)}</li>`).join("");

    // Formulardaten werden nicht gespeichert und nicht angezeigt (Datensparsamkeit).
    app.innerHTML = `<div class="bestaetigung">
        <h2 id="bestaetigung-titel" tabindex="-1">Vielen Dank! Ihre Demo-Bestellung ist eingegangen.</h2>
        <p><strong>Bestellnummer:</strong> ${nummer}</p>
        <ul class="liste-punkte">${posten}</ul>
        <p>Versand: ${typ === "keiner" ? "entfällt" : euro(versand)} · <strong>Gesamtsumme: ${euro(gesamt)}</strong> (enthält ${euro(mwstAnteil(gesamt))} MwSt.)</p>
        <p><strong>Lieferzeit:</strong> ${esc(lieferzeitGesamt(land, art))}</p>
        <p class="hinweis-box">Demo: Es wurde nichts bezahlt und nichts gesendet. ${wert("zahlung") === "vorkasse"
          ? "Im Echtbetrieb bekämen Sie jetzt die Bankverbindung für die Überweisung."
          : `Im Echtbetrieb würden Sie jetzt zu ${esc(zahlung)} weitergeleitet.`} Ihre Eingaben wurden nicht gespeichert, der Warenkorb ist geleert.</p>
        <p class="textlinks"><a href="${BASIS}index.html">Zur Startseite</a> <a href="${BASIS}shop.html">Weiter einkaufen</a></p>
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
    ansage("Demo-Bestellung abgeschlossen. Bestellnummer " + nummer + ".");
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
