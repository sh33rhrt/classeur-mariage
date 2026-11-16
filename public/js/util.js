// Petits outils partagés par tous les écrans.

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// "15:00" -> "15h00"
export const fmtTime = (t) => (t ? t.replace(':', 'h') : '');

// Minutes depuis minuit ; avant 6h = nuit suivante (la soirée finit à 4h).
export function toMin(t) {
  if (!t || !/^\d{1,2}:\d{2}$/.test(t)) return null;
  const [h, m] = t.split(':').map(Number);
  return (h < 6 ? h + 24 : h) * 60 + m;
}
export const fromMin = (n) => { const x = ((n % 1440) + 1440) % 1440; return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); };

export const DAYS = [
  { id: 'veille', label: 'Veille' },
  { id: 'jourj', label: 'Jour J' },
  { id: 'lendemain', label: 'Lendemain' }
];
export const dayLabel = (id) => (DAYS.find((d) => d.id === id) || { label: '' }).label;

export const KINDS = {
  civil: { label: 'Civil', color: '#1F2E5A' },
  lao: { label: 'Laotien', color: '#D9A400' },
  maroc: { label: 'Marocain', color: '#B23A2E' },
  fete: { label: 'Fête', color: '#5C7AB8' },
  logistique: { label: 'Logistique', color: '#9AA2B5' }
};

export const ITEM_STATUS = {
  a_acheter: { label: 'À acheter', cls: 'st-ko' },
  a_fabriquer: { label: 'À fabriquer', cls: 'st-wip' },
  en_cours: { label: 'En cours', cls: 'st-wip' },
  pret: { label: 'Prêt', cls: 'st-ok' },
  emballe: { label: 'Emballé', cls: 'st-ok' }
};
export const VENDOR_STATUS = {
  confirme: { label: 'Confirmé', cls: 'st-ok' },
  devis: { label: 'Devis reçu', cls: 'st-wip' },
  a_contacter: { label: 'À contacter', cls: 'st-ko' }
};
export const BOX_STATUS = [
  { id: 'emballe', label: 'Emballé' },
  { id: 'surplace', label: 'Sur place' },
  { id: 'installe', label: 'Installé' },
  { id: 'recupere', label: 'Récupéré' }
];

export const pill = (label, cls) => `<span class="pill ${cls || 'st-todo'}">${esc(label)}</span>`;

export function daysLeft(dateStr) {
  const d = Date.parse((dateStr || '2027-04-23') + 'T12:00:00');
  return Math.max(0, Math.ceil((d - Date.now()) / 864e5));
}

export function timeAgo(iso) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'à l’instant';
  if (s < 3600) return 'il y a ' + Math.floor(s / 60) + ' min';
  const d = new Date(iso);
  const today = new Date(); const y = new Date(Date.now() - 864e5);
  const hm = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
  if (d.toDateString() === today.toDateString()) return 'aujourd’hui, ' + hm;
  if (d.toDateString() === y.toDateString()) return 'hier, ' + hm;
  return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + hm;
}

export function dayGroup(iso) {
  const d = new Date(iso); const t = new Date(); const y = new Date(Date.now() - 864e5);
  if (d.toDateString() === t.toDateString()) return 'Aujourd’hui';
  if (d.toDateString() === y.toDateString()) return 'Hier';
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

// ------- Actions : chaque rendu enregistre ses fonctions, appelées via data-act
let H = {}; let n = 0;
export function resetActions() { H = {}; n = 0; }
export function act(fn) { const k = 'a' + (++n); H[k] = fn; return k; }
export function runAction(key, el, ev) { if (H[key]) H[key](el, ev); }

// ------- Notifications
export function toast(msg, kind) {
  const box = document.getElementById('toasts');
  if (!box) return;
  const t = document.createElement('div');
  t.className = 'toast' + (kind ? ' toast-' + kind : '');
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => t.classList.add('out'), 3200);
  setTimeout(() => t.remove(), 3700);
}

export const sortByTime = (a, b) => (toMin(a.start) ?? 9999) - (toMin(b.start) ?? 9999);
export const DAY_ORDER = { veille: 0, jourj: 1, lendemain: 2 };
export const sortMoments = (a, b) => (DAY_ORDER[a.day] - DAY_ORDER[b.day]) || sortByTime(a, b);
