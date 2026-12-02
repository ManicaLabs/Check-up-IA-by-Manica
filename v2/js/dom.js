// Petits outils DOM. Tout texte passe par textContent : aucune donnée n'est interprétée comme du HTML.

export const $ = id => document.getElementById(id);

/**
 * Crée un élément : el('p', { class: 'muted' }, 'texte', autreElement).
 * Les attributs commençant par « on » reçoivent une fonction (écouteur), les autres une valeur.
 */
export function el(tag, attrs, ...enfants) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const e of enfants.flat()) {
    if (e === null || e === undefined || e === false) continue;
    n.append(e instanceof Node ? e : document.createTextNode(String(e)));
  }
  return n;
}

export function vider(n) {
  while (n.firstChild) n.firstChild.remove();
  return n;
}

let minuteur = null;
export function annoncer(message) {
  const t = $('toast');
  t.textContent = message;
  t.classList.add('est-visible');
  clearTimeout(minuteur);
  minuteur = setTimeout(() => t.classList.remove('est-visible'), 1800);
}

export async function copier(texte, message) {
  try {
    await navigator.clipboard.writeText(texte);
    annoncer(message);
    return true;
  } catch (e) {
    annoncer('Copie refusée par le navigateur');
    return false;
  }
}
