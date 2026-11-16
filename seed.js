// Données de départ.
// base() : la structure (réglages, zones, rôles, kits types) sans contenu personnel.
// demo() : un exemple complet pour tester toutes les fonctions (bouton dans Réglages).

'use strict';

const CATEGORIES = ['Déco', 'Papeterie', 'Cérémonie civile', 'Cérémonie laotienne', 'Cérémonie marocaine', 'Confessionnal', 'Tenues', 'Technique', 'Boîte à outils', 'Kit urgence', 'Autre'];

function settings() {
  return {
    names: ['Yous', 'Dany'],
    weddingDate: '2027-04-23',
    categories: CATEGORIES.slice(),
    rules: { delete: true, schedule: true, add: true, storage: false },
    bufferMin: 45,
    emergency: '',
    publicUrl: ''
  };
}

const L = (name, qty, done) => ({ id: Math.random().toString(36).slice(2, 9), name, qty, done: !!done });

function base() {
  return {
    settings: settings(),
    zones: [
      { id: 'z-mairie', name: 'Mairie' },
      { id: 'z-salle', name: 'Salle' },
      { id: 'z-pelouse', name: 'Pelouse' },
      { id: 'z-terrasse', name: 'Terrasse' },
      { id: 'z-suite', name: 'Suite des mariés' },
      { id: 'z-entree', name: 'Entrée de la salle' },
      { id: 'z-parking', name: 'Parking' },
      { id: 'z-confession', name: 'Coin confessionnal' },
      { id: 'z-tipis', name: 'Tipis' }
    ],
    people: [
      { id: 'p-wp', role: 'Wedding planner', name: '', phone: '' },
      { id: 'p-ty', role: 'Témoin de Yous', name: '', phone: '' },
      { id: 'p-td', role: 'Témoin de Dany', name: '', phone: '' },
      { id: 'p-dh', role: 'Demoiselles d’honneur', name: '', phone: '' },
      { id: 'p-gh', role: 'Garçons d’honneur', name: '', phone: '' }
    ],
    kits: [
      { id: 'k-outils', name: 'Boîte à outils', keeperId: 'p-ty', container: 'Caisse rouge', lines: [
        L('Tournevis plat + cruciforme', 2), L('Multiprises', 4), L('Rallonges 10 m', 4), L('Gaffer noir + scotch double face', 3),
        L('Colliers de serrage', 50), L('Ciseaux + cutter', 2), L('Fil de pêche (suspensions)', 1), L('Pistolet à colle + bâtons', 1),
        L('Briquet long', 2), L('Piles AA / AAA', 12), L('Lampe frontale', 2), L('Sacs poubelle', 20)] },
      { id: 'k-urgence', name: 'Kit urgence', keeperId: 'p-dh', container: 'Sac bleu', lines: [
        L('Épingles à nourrice', 20), L('Kit couture (fil blanc, bleu, rouge)', 1), L('Pansements anti-ampoules', 10), L('Mouchoirs + lingettes', 4),
        L('Stylo détachant', 1), L('Barrettes + laque', 1), L('Lime + vernis de retouche', 1), L('Ballerines de rechange', 1),
        L('Chargeur + batterie externe', 2), L('Eau + en-cas pour les mariés', 1)] },
      { id: 'k-ceremonies', name: 'Kit cérémonies', keeperId: 'p-td', container: 'Pochette', lines: [
        L('Alliances', 2), L('Pièces d’identité', 4), L('Stylos pour le registre', 2), L('Discours imprimés', 4),
        L('Enveloppes de solde prestataires', 4), L('Liste des photos de groupe', 1)] }
    ],
    boxes: [],
    items: [],
    moments: [],
    vendors: []
  };
}

function demo() {
  const d = base();
  const P = d.people;
  P[0].name = 'Camille'; // prénoms fictifs pour l'exemple
  P[1].name = 'Inès';
  P[2].name = 'Sami';

  d.vendors = [
    { id: 'v-traiteur', cat: 'Traiteur', name: '[Nom]', phone: '', contact: 'Référent sur place', arrivalDay: 'jourj', arrival: '07:00', departure: '01:00', needs: ['Cuisine', 'Électricité'], meal: false, balanceOnDay: false, balanceHolderId: '', status: 'confirme', notes: '' },
    { id: 'v-photo', cat: 'Photographe', name: '[Nom]', phone: '', contact: '', arrivalDay: 'jourj', arrival: '08:45', departure: '23:30', needs: [], meal: true, balanceOnDay: true, balanceHolderId: 'p-ty', status: 'confirme', notes: '' },
    { id: 'v-video', cat: 'Vidéaste', name: '[Nom]', phone: '', contact: '', arrivalDay: 'jourj', arrival: '10:30', departure: '23:30', needs: ['Prise'], meal: true, balanceOnDay: true, balanceHolderId: 'p-ty', status: 'confirme', notes: '' },
    { id: 'v-coiffure', cat: 'Coiffure & maquillage', name: '[Nom]', phone: '', contact: '', arrivalDay: 'jourj', arrival: '08:30', departure: '12:00', needs: ['Prise', 'Lumière'], meal: false, balanceOnDay: true, balanceHolderId: '', status: 'confirme', notes: '' },
    { id: 'v-officiant', cat: 'Officiant Baci', name: '[Nom]', phone: '', contact: 'Via la famille', arrivalDay: 'jourj', arrival: '14:00', departure: '16:30', needs: ['Assise', 'Micro'], meal: false, balanceOnDay: false, balanceHolderId: '', status: 'confirme', notes: '' },
    { id: 'v-negafa', cat: 'Negafa', name: '[Nom]', phone: '', contact: '', arrivalDay: 'jourj', arrival: '16:30', departure: '19:00', needs: ['Loge'], meal: true, balanceOnDay: true, balanceHolderId: '', status: 'devis', notes: '' },
    { id: 'v-musiciens', cat: 'Musiciens', name: '[Nom]', phone: '', contact: '', arrivalDay: 'jourj', arrival: '16:45', departure: '18:30', needs: ['Parking'], meal: false, balanceOnDay: false, balanceHolderId: '', status: 'devis', notes: '' },
    { id: 'v-dj', cat: 'DJ', name: '[Nom]', phone: '', contact: '', arrivalDay: 'jourj', arrival: '', departure: '04:00', needs: ['Électricité'], meal: true, balanceOnDay: false, balanceHolderId: '', status: 'confirme', notes: 'Fournit le micro HF du Baci' },
    { id: 'v-patissier', cat: 'Pâtissier cupcakes', name: '[Nom]', phone: '', contact: '', arrivalDay: 'jourj', arrival: '', departure: '', needs: ['Frigo'], meal: false, balanceOnDay: false, balanceHolderId: '', status: 'a_contacter', notes: '' },
    { id: 'v-location', cat: 'Location mobilier', name: '[Nom]', phone: '', contact: '', arrivalDay: 'veille', arrival: '13:00', departure: '', needs: ['Accès camion'], meal: false, balanceOnDay: false, balanceHolderId: '', status: 'confirme', notes: 'Reprise le lendemain 10h' }
  ];

  const M = (id, day, start, end, title, zoneId, kind, team, vendors, extra) => Object.assign({ id, day, start, end, title, zoneId, kind, team, vendors, guests: '', couple: '', outdoor: false, planB: '', notes: '' }, extra || {});
  d.moments = [
    M('m-recep', 'veille', '14:00', '17:00', 'Réception du matériel au domaine', 'z-salle', 'logistique', ['p-wp'], ['v-location'], { notes: 'Vérifier les cartons 01 → 12' }),
    M('m-instal', 'jourj', '08:00', '11:00', 'Installation de la salle', 'z-salle', 'logistique', ['p-wp', 'p-ty'], ['v-traiteur'], { couple: 'Absents (préparatifs)' }),
    M('m-prepa', 'jourj', '09:30', '11:00', 'Préparatifs mariée & marié', 'z-suite', 'logistique', ['p-dh'], ['v-coiffure', 'v-photo'], { couple: 'Coiffure, maquillage, habillage' }),
    M('m-civil', 'jourj', '11:30', '12:15', 'Cérémonie civile', 'z-mairie', 'civil', ['p-ty'], ['v-photo', 'v-video'], { guests: 'Arrivée 11h15, signature des témoins', couple: 'Échange des consentements', outdoor: true, planB: 'Sortie sous le porche' }),
    M('m-dej', 'jourj', '12:30', '14:30', 'Déjeuner', 'z-salle', 'fete', ['p-wp'], ['v-traiteur'], { guests: 'Déjeuner servi', couple: 'Photos de couple à 13h45' }),
    M('m-baci-inst', 'jourj', '14:30', '15:00', 'Installation espace Baci', 'z-pelouse', 'lao', ['p-gh'], [], { guests: 'Café en terrasse', couple: 'Tenue laotienne' }),
    M('m-baci', 'jourj', '15:00', '16:00', 'Cérémonie laotienne (Baci)', 'z-pelouse', 'lao', ['p-td'], ['v-officiant', 'v-photo', 'v-video', 'v-dj'], { guests: 'S’assoient autour du pha khouan, nouent les fils blancs aux poignets des mariés', couple: 'Assis face à l’officiant, reçoivent les vœux', outdoor: true, planB: 'Sous le chapiteau, coussins déplacés par les garçons d’honneur' }),
    M('m-musiciens', 'jourj', '15:00', '15:30', 'Accueil des musiciens au parking', 'z-parking', 'logistique', ['p-td'], [], {}),
    M('m-tenue', 'jourj', '17:00', '17:45', 'Changement de tenue marocaine', 'z-suite', 'maroc', ['p-dh'], ['v-negafa'], { guests: 'Temps libre, coin confessionnal ouvert', couple: 'Habillage avec la negafa' }),
    M('m-amariya', 'jourj', '17:45', '18:30', 'Entrée marocaine (amariya)', 'z-salle', 'maroc', ['p-ty'], ['v-negafa', 'v-musiciens'], { guests: 'Accueillent les mariés, lait & dattes', couple: 'Entrée portés sur l’amariya' }),
    M('m-cocktail', 'jourj', '19:00', '20:30', 'Cocktail', 'z-terrasse', 'fete', ['p-wp', 'p-td'], ['v-traiteur', 'v-dj'], { guests: 'Cocktail, confessionnal, livre d’or', couple: 'Photos de groupe', outdoor: true }),
    M('m-diner', 'jourj', '20:30', '23:00', 'Dîner & discours', 'z-salle', 'fete', ['p-wp', 'p-ty', 'p-td'], ['v-traiteur', 'v-dj'], { guests: 'Dîner placé, discours entre les plats', couple: 'Table d’honneur' }),
    M('m-dessert', 'jourj', '23:00', '23:30', 'Cupcakes & pièce montée', 'z-salle', 'fete', ['p-ty'], ['v-patissier', 'v-photo'], { couple: 'Découpe' }),
    M('m-soiree', 'jourj', '23:30', '04:00', 'Soirée dansante', 'z-salle', 'fete', [], ['v-dj'], { couple: 'Ouverture du bal' }),
    M('m-retour', 'lendemain', '10:00', '11:00', 'Retour des locations', 'z-salle', 'logistique', [], ['v-location'], {}),
    M('m-brunch', 'lendemain', '11:30', '14:00', 'Brunch', 'z-terrasse', 'fete', [], [], { outdoor: true })
  ];

  d.boxes = [
    { id: 'b01', num: '01', name: 'Papeterie accueil', place: 'Bureau', zoneId: 'z-entree', status: 'emballe' },
    { id: 'b03', num: '03', name: 'Livre d’or', place: 'Bureau', zoneId: 'z-terrasse', status: 'emballe' },
    { id: 'b04', num: '04', name: 'Lumières tables', place: 'Garage', zoneId: 'z-salle', status: 'emballe' },
    { id: 'b07', num: '07', name: 'Table dessert', place: 'Garage', zoneId: 'z-salle', status: 'emballe' },
    { id: 'b09', num: '09', name: 'Accueil marocain', place: 'Garage', zoneId: 'z-entree', status: 'emballe' },
    { id: 'b11', num: '11', name: 'Assises Baci', place: 'Garage', zoneId: 'z-pelouse', status: 'emballe' },
    { id: 'b12', num: '12', name: 'Rituel Baci', place: 'Garage', zoneId: 'z-pelouse', status: 'emballe' },
    { id: 'btech', num: 'T', name: 'Sac tech', place: 'Chez Yous', zoneId: 'z-confession', status: 'emballe' }
  ];

  const I = (id, name, cat, have, need, boxId, zoneId, momentId, bring, install, pickup, status, extra) => Object.assign({ id, name, cat, have, need, boxId, place: '', zoneId, momentId, bringId: bring, installId: install, pickupId: pickup, status, notes: '' }, extra || {});
  d.items = [
    I('i-photo', 'Photophores verre', 'Déco', 40, 40, 'b04', 'z-salle', 'm-instal', 'p-ty', 'p-wp', 'p-ty', 'emballe'),
    I('i-plan', 'Plan de table (cadre + cartes)', 'Papeterie', 0, 1, 'b01', 'z-entree', 'm-diner', 'p-ty', 'p-wp', 'p-td', 'en_cours'),
    I('i-marque', 'Marque-places', 'Papeterie', 0, 120, '', 'z-salle', 'm-diner', '', 'p-wp', '', 'a_fabriquer'),
    I('i-menus', 'Menus', 'Papeterie', 0, 120, '', 'z-salle', 'm-diner', '', 'p-wp', '', 'a_fabriquer'),
    I('i-fils', 'Fils de coton blanc', 'Cérémonie laotienne', 200, 200, 'b12', 'z-pelouse', 'm-baci', 'p-td', 'p-td', '', 'emballe'),
    I('i-pha', 'Pha khouan', 'Cérémonie laotienne', 0, 1, '', 'z-pelouse', 'm-baci', '', 'p-td', '', 'a_acheter', { place: 'Livré par la famille' }),
    I('i-coussins', 'Coussins d’assise', 'Cérémonie laotienne', 20, 20, 'b11', 'z-pelouse', 'm-baci-inst', 'p-gh', 'p-gh', 'p-gh', 'emballe'),
    I('i-bols', 'Bols pour offrandes', 'Cérémonie laotienne', 4, 6, 'b12', 'z-pelouse', 'm-baci', 'p-td', 'p-td', 'p-td', 'en_cours'),
    I('i-dattes', 'Plateau lait & dattes', 'Cérémonie marocaine', 1, 1, 'b09', 'z-entree', 'm-amariya', 'p-ty', 'p-ty', 'p-ty', 'pret'),
    I('i-cupcake', 'Présentoirs cupcakes', 'Déco', 2, 3, 'b07', 'z-salle', 'm-dessert', 'p-ty', 'p-wp', 'p-ty', 'en_cours'),
    I('i-ipad', 'iPad + trépied + micro', 'Confessionnal', 1, 1, 'btech', 'z-confession', 'm-cocktail', 'p-td', 'p-td', 'p-td', 'pret'),
    I('i-livre', 'Livre d’or + stylos', 'Papeterie', 1, 1, 'b03', 'z-terrasse', 'm-cocktail', 'p-wp', 'p-wp', 'p-ty', 'pret'),
    I('i-lampions', 'Lampions', 'Déco', 30, 30, '', '', '', '', '', '', 'pret')
  ];
  d.kits[0].lines.forEach((l, i) => { l.done = i % 3 !== 2; });
  d.kits[1].lines.forEach((l, i) => { l.done = i < 5; });
  d.kits[2].lines.forEach((l, i) => { l.done = i < 3; });
  return d;
}

module.exports = { base, demo, CATEGORIES };
