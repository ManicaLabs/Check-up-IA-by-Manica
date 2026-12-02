// Bouton clair / sombre, comme sur la v1 et manica.fr. Le choix est mémorisé sous la même clé.

const CLE = 'checkup-ia:theme';
const bouton = document.getElementById('btn-theme');

function appliquer(theme) {
  document.documentElement.dataset.theme = theme;
  const sombre = theme === 'dark';
  bouton.setAttribute('aria-pressed', String(sombre));
  bouton.setAttribute('aria-label', sombre ? 'Mode clair' : 'Mode sombre');
  bouton.title = sombre ? 'Passer en mode clair' : 'Passer en mode sombre';
  document.querySelector('meta[name="theme-color"]').content = sombre ? '#0f1c18' : '#f4f3ee';
}

appliquer(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

bouton.addEventListener('click', () => {
  const suivant = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  appliquer(suivant);
  try { localStorage.setItem(CLE, suivant); } catch (e) { /* stockage bloqué */ }
});
