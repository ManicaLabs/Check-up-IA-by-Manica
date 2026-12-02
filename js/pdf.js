// Rapport en PDF, généré dans le navigateur avec jsPDF (js/vendor, licence MIT).
// La bibliothèque n'est chargée qu'au premier clic sur « Télécharger le rapport ».

import { fourchette, nombre } from './calcul.js';

const C = {
  encre: [22, 48, 42],      // #16302a
  texte: [47, 67, 60],      // #2f433c
  discret: [86, 102, 95],   // #56665f
  foret: [31, 74, 62],      // #1f4a3e
  ambre: [232, 135, 74],    // #e8874a
  creux: [228, 236, 229],   // #e4ece5
  trait: [213, 221, 212]    // #d5ddd4
};
const A4 = { l: 210, h: 297 };
const MARGE = 16;
const LARGEUR = A4.l - 2 * MARGE;

let chargement = null;
function chargerJsPdf() {
  if (window.jspdf) return Promise.resolve(window.jspdf.jsPDF);
  if (!chargement) {
    chargement = new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = 'js/vendor/jspdf-4.2.1.umd.min.js';
      s.onload = () => ok(window.jspdf.jsPDF);
      s.onerror = () => { chargement = null; ko(new Error('jsPDF indisponible')); };
      document.head.append(s);
    });
  }
  return chargement;
}

function logoEnDataUrl() {
  return new Promise(ok => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      ok({ data: c.toDataURL('image/png'), ratio: img.naturalWidth / img.naturalHeight });
    };
    img.onerror = () => ok(null);
    img.src = 'img/logo-manica-300.png';
  });
}

// Les polices standard du PDF ne connaissent pas les espaces fines ni le signe moins typographique.
const propre = t => String(t).replace(/[  ]/g, ' ').replace(/−/g, '-');
const euros = f => propre(`${nombre(f.bas)} à ${nombre(f.haut)} €`);

/** Construit le PDF et le télécharge. */
export async function telecharger(r, contenu, etat) {
  const [JsPdf, logo] = await Promise.all([chargerJsPdf(), logoEnDataUrl()]);
  const doc = new JsPdf({ unit: 'mm', format: 'a4' });
  let y = MARGE;

  const couleur = c => doc.setTextColor(...c);
  const police = (taille, gras) => { doc.setFont('helvetica', gras ? 'bold' : 'normal'); doc.setFontSize(taille); };
  const hauteurLigne = taille => taille * 0.3528 * 1.35;

  function place(h) {
    if (y + h > A4.h - MARGE - 8) { doc.addPage(); y = MARGE; }
  }
  function paragraphe(texte, { taille = 10, gras = false, c = C.texte, largeur = LARGEUR, x = MARGE, apres = 2 } = {}) {
    police(taille, gras);
    couleur(c);
    const lignes = doc.splitTextToSize(propre(texte), largeur);
    const h = lignes.length * hauteurLigne(taille);
    place(h);
    doc.text(lignes, x, y, { baseline: 'top', lineHeightFactor: 1.35 });
    y += h + apres;
    return h;
  }
  // Un titre ne reste jamais seul en bas de page : on garde la place du titre et du début de la partie.
  function titre(texte, garde = 40) {
    place(garde);
    y += 4;
    paragraphe(texte, { taille: 15, gras: true, c: C.encre, apres: 1 });
    doc.setDrawColor(...C.ambre);
    doc.setLineWidth(0.8);
    doc.line(MARGE, y, MARGE + 22, y);
    y += 5;
  }

  // En-tête
  if (logo) doc.addImage(logo.data, 'PNG', MARGE, y, 11 * logo.ratio, 11);
  police(9);
  couleur(C.discret);
  const date = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  doc.text(propre(`Check-up IA · ${date}`), A4.l - MARGE, y + 4, { align: 'right' });
  doc.text(propre(etat.profil), A4.l - MARGE, y + 9, { align: 'right' });
  y += 20;

  // Chiffre clé
  doc.setFillColor(...C.foret);
  doc.roundedRect(MARGE, y, LARGEUR, 42, 4, 4, 'F');
  police(10);
  doc.setTextColor(181, 202, 191);
  doc.text('Heures récupérables par mois', MARGE + 8, y + 10);
  police(34, true);
  doc.setTextColor(244, 243, 238);
  doc.text(propre(`${nombre(r.total)} h`), MARGE + 8, y + 25);
  police(11);
  doc.text(propre(`soit ${euros(fourchette(contenu, r.total, etat.cout))} par an (coût horaire ${etat.cout} €)`), MARGE + 8, y + 34);
  y += 50;

  // Détail
  titre('D\'où viennent ces heures');
  const max = Math.max(1, ...r.lignes.map(l => l.heures));
  for (const l of r.lignes) {
    place(16);
    police(10, true);
    couleur(C.encre);
    doc.text(propre(l.titre), MARGE, y, { baseline: 'top' });
    doc.text(propre(`${nombre(l.heures)} h/mois`), A4.l - MARGE, y, { baseline: 'top', align: 'right' });
    y += 5;
    doc.setFillColor(...C.creux);
    doc.roundedRect(MARGE, y, LARGEUR, 3.2, 1.6, 1.6, 'F');
    doc.setFillColor(...(l.marche ? C.ambre : C.foret));
    doc.roundedRect(MARGE, y, Math.max(3.2, LARGEUR * l.heures / max), 3.2, 1.6, 1.6, 'F');
    y += 5;
    paragraphe(l.hypothese, { taille: 8, c: C.discret, apres: 3 });
  }
  paragraphe(`Orange : faisable avec un outil du marché. Vert : demande une intégration à vos outils. Estimation prudente, à vérifier sur vos chiffres réels ; fourchette de -${Math.round(contenu.hypotheses.fourchette * 100)} % à +${Math.round(contenu.hypotheses.fourchette * 100)} %.`, { taille: 8, c: C.discret });

  // Priorités
  titre('Vos 3 priorités', 78);
  r.priorites.forEach((p, i) => {
    place(62); // une priorité reste sur une seule page
    paragraphe(`${i + 1}. ${p.titre} · ${nombre(p.heures)} h par mois`, { taille: 11.5, gras: true, c: C.encre, apres: 1.5 });
    paragraphe(p.solution, { taille: 10, gras: true, c: C.texte, apres: 1 });
    paragraphe(p.quotidien, { taille: 9.5, c: C.discret, apres: 2 });
    paragraphe(`Pour tester seul : ${p.seul}`, { taille: 9.5, apres: 1 });
    paragraphe(`Version sur mesure : ${p.sur_mesure}`, { taille: 9.5, apres: 1 });
    paragraphe(`Premier pas : ${p.premier_pas}`, { taille: 9.5, c: C.discret, apres: 5 });
  });
  paragraphe('Les versions sur mesure sont le type d\'outils que Manica conçoit et développe pour des enseignes et des e-commerçants.', { taille: 8, c: C.discret });

  // Risques
  titre(`Risque sur vos données : ${r.risque.niveau}`);
  for (const c of r.risque.constats) {
    police(10);
    const lignes = doc.splitTextToSize(propre(c), LARGEUR - 5);
    place(lignes.length * hauteurLigne(10));
    doc.setFillColor(...C.ambre);
    doc.circle(MARGE + 1.2, y + 1.8, 0.9, 'F');
    paragraphe(c, { x: MARGE + 5, largeur: LARGEUR - 5, apres: 2.5 });
  }

  // Plan
  titre('Votre plan sur 90 jours', 34);
  for (const p of r.plan) {
    place(18); // la période et son texte restent ensemble
    paragraphe(p.periode, { taille: 10.5, gras: true, c: C.encre, apres: 0.5 });
    paragraphe(p.texte, { apres: 3.5 });
  }

  // Prompts
  const kit = r.lignes.filter(l => l.marche && l.prompt);
  if (kit.length) {
    titre('Vos prompts prêts à l\'emploi');
    paragraphe('Remplacez les crochets, puis testez-les dans l\'outil validé par votre entreprise. Ne collez pas de données clients dans un compte personnel.', { taille: 9, c: C.discret, apres: 4 });
    for (const l of kit) {
      police(8.5);
      place(doc.splitTextToSize(propre(l.prompt), LARGEUR).length * hauteurLigne(8.5) + 8); // un prompt ne se coupe pas
      paragraphe(l.titre, { taille: 10.5, gras: true, c: C.encre, apres: 1 });
      paragraphe(l.prompt, { taille: 8.5, c: C.texte, apres: 5 });
    }
  }

  // Contact
  place(24);
  y += 4;
  doc.setDrawColor(...C.trait);
  doc.setLineWidth(0.3);
  doc.line(MARGE, y, A4.l - MARGE, y);
  y += 5;
  paragraphe(`Une question sur ce rapport ? ${contenu.contact.interlocuteur}, de Manica, répond volontiers.`, { taille: 10, c: C.encre, apres: 1 });
  police(10);
  doc.setTextColor(140, 74, 26);
  doc.textWithLink('Prendre 30 minutes', MARGE, y, { url: contenu.contact.lien_rdv, baseline: 'top' });
  y += 6;

  // Pied de page sur chaque page
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    police(8);
    couleur(C.discret);
    doc.text('Check-up IA by Manica · checkup-ia.manica.fr', MARGE, A4.h - 9);
    doc.text(`${i} / ${pages}`, A4.l - MARGE, A4.h - 9, { align: 'right' });
  }

  const jour = new Date().toISOString().slice(0, 10);
  doc.save(`Check-up IA Manica - ${jour}.pdf`);
}
