/* =========================================================
   Verbindung zur Datenbank (Supabase, Region Frankfurt)
   Hier stehen NUR die Project URL und der Publishable Key (beginnt mit sb_publishable_).
   Beide sind für den Browser gedacht und dürfen öffentlich sein: Geschützt wird über
   die Zugriffsregeln der Datenbank (RLS), nicht über diesen Schlüssel.
   NIE hier eintragen: den Secret Key (sb_secret_…) und das Datenbank-Passwort.
   Solange hier Platzhalter stehen, zeigt die Website die Werte aus dem HTML.
   ========================================================= */
window.BC_SUPABASE = Object.freeze({
  url: "https://bswdefnrfyxptmvyazvp.supabase.co",
  publishableKey: "sb_publishable_cbpoHcrfnGdAKK4315mjtw_kv8f7Eef"
});
