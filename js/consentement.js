// Consentement à la mesure d'audience Google Analytics (demande de Cédric du 2/12/2026), même principe que manica.fr.
// GoatCounter, sans cookie, tourne toujours (js/suivi.js) ; la balise Google, qui dépose des cookies, ne se charge
// qu'après « Accepter ». Le choix est gardé 6 mois dans le navigateur (localStorage), puis redemandé (CNIL).
// tools/test.mjs refuse googletagmanager.com dans tout autre fichier : rien ne peut le charger sans ce bandeau.
(function (w, d) {
  var CLE = 'checkup-ia:consentement';
  var DUREE = 182 * 24 * 3600 * 1000;
  var BALISE = 'GTM-MXRQ8R3Z'; // balise Google de la propriété « checkup-ia.manica.fr »
  var FLUX = 'G-30T20JPZHQ';
  var HOTE = 'checkup-ia.manica.fr';

  function lire() {
    try {
      var v = JSON.parse(w.localStorage.getItem(CLE) || 'null');
      return v && (v.choix === 'accepte' || v.choix === 'refuse') && Date.now() - v.date < DUREE ? v.choix : null;
    } catch (e) { return null; }
  }
  function ecrire(choix) {
    try { w.localStorage.setItem(CLE, JSON.stringify({ choix: choix, date: Date.now() })); } catch (e) { /* navigation privée */ }
  }

  function chargerGoogle() {
    if (w.location.hostname !== HOTE || w.googleCharge) return; // ni en local ni sur une copie du site
    w.googleCharge = true;
    w.dataLayer = w.dataLayer || [];
    function gtag() { w.dataLayer.push(arguments); }
    // Mesure d'audience seulement : rien pour la publicité.
    gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    // Cookies propres à ce sous-domaine (l'accord donné ici ne vaut pas pour manica.fr), 13 mois sans prolongation (CNIL).
    gtag('set', { cookie_domain: HOTE, cookie_expires: 395 * 24 * 3600, cookie_update: false });
    gtag('js', new Date());
    var s = d.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtm.js?id=' + BALISE;
    d.head.appendChild(s);
  }

  // Retrait du consentement : effacer les cookies Google Analytics de ce sous-domaine, pas ceux de manica.fr.
  function effacerCookiesGoogle() {
    d.cookie.split(';').forEach(function (c) {
      var nom = c.split('=')[0].trim();
      if (!/^(_ga|_gid|_gat|_gcl)/.test(nom)) return;
      ['', '; domain=' + HOTE, '; domain=.' + HOTE].forEach(function (dom) {
        d.cookie = nom + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + dom;
      });
    });
  }

  function init() {
    var bandeau = d.getElementById('bandeau-consentement');
    if (!bandeau) return;
    function montrer() { bandeau.hidden = false; }
    function choisir(choix) {
      var avant = lire();
      ecrire(choix);
      bandeau.hidden = true;
      // Sans cela, le rechargement qui suit un retrait rouvrirait le bandeau.
      if (w.location.hash === '#cookies') w.history.replaceState(null, '', w.location.pathname + w.location.search);
      if (choix === 'accepte') chargerGoogle();
      else if (avant === 'accepte' || w.googleCharge) {
        w['ga-disable-' + FLUX] = true; // interrupteur de Google : plus d'envoi ni de cookie en quittant la page
        effacerCookiesGoogle();
        w.location.reload();
      }
    }
    bandeau.querySelector('[data-consentement="accepte"]').addEventListener('click', function () { choisir('accepte'); });
    bandeau.querySelector('[data-consentement="refuse"]').addEventListener('click', function () { choisir('refuse'); });
    d.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-consentement-ouvrir]')) { e.preventDefault(); montrer(); }
    });
    var choix = lire();
    if (choix === 'accepte') chargerGoogle();
    // La balise peut réécrire son cookie pendant le rechargement qui suit un retrait : on repasse derrière elle.
    else if (choix === 'refuse') effacerCookiesGoogle();
    // #cookies : lien « changer mon choix » des mentions légales.
    if (!choix || w.location.hash === '#cookies') montrer();
  }

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init);
  else init();
})(window, document);
