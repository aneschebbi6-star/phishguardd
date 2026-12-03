import { analyzeEmail, analyzeUrl } from './detector.js';

const storageKey = 'phishguard:mail-state:v1';
const stateFields = ['read', 'reported', 'deleted'];
const views = {
  inbox: ['Boîte de réception', 'Repérez les signes d’hameçonnage et inspectez les liens sans les ouvrir.'],
  suspect: ['Messages suspects', 'Retrouvez les messages à surveiller et ceux que vous avez signalés.'],
  trash: ['Corbeille', 'Consultez et restaurez les messages supprimés.'],
  scanner: ['Scanner URL', 'Examinez le domaine et les signaux d’une adresse sans établir de connexion.'],
  dashboard: ['Tableau de bord', 'Consultez les résultats de l’analyse et vos signalements.'],
};
const levels = { low: 'Risque faible', medium: 'Suspect', high: 'Risque élevé' };
const dateFormat = new Intl.DateTimeFormat('fr', { day: 'numeric', month: 'short' });
const fullDateFormat = new Intl.DateTimeFormat('fr', { dateStyle: 'long', timeStyle: 'short' });
const get = id => document.getElementById(id);

let mail = [];
let state = new Map();
let view = 'inbox';
let selectedId = null;
let loadError = false;
let loading = true;

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}

function button(label, className, iconName) {
  const node = element('button', 'button ' + className);
  node.type = 'button';
  if (iconName) node.append(icon(iconName));
  node.append(label);
  return node;
}

function badge(level, label = levels[level]) {
  return element('span', 'badge ' + level, label);
}

function avatar(email) {
  const node = element('span', 'avatar ' + email.color, email.initials);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function isSet(email, field) {
  return state.get(email.id)?.[field] === true;
}

function announce(message) {
  get('notice').textContent = message;
}

function saveState() {
  try {
    localStorage.setItem(storageKey, JSON.stringify([...state]));
    return true;
  } catch {
    return false;
  }
}

function loadState() {
  try {
    const stored = new Map(JSON.parse(localStorage.getItem(storageKey) || '[]'));
    for (const email of mail) {
      const entry = stored.get(email.id);
      const flags = stateFields.filter(field => entry?.[field] === true);
      if (flags.length) state.set(email.id, Object.fromEntries(flags.map(field => [field, true])));
    }
  } catch {
    state.clear();
  }
}

function setState(email, field, value, message) {
  state.set(email.id, { ...state.get(email.id), [field]: value });
  const saved = saveState();
  if (message || !saved) {
    announce([message, !saved && 'L’enregistrement local est indisponible.'].filter(Boolean).join(' '));
  }
}

function isSuspect(email) {
  return email.analysis.level !== 'low' || isSet(email, 'reported');
}

function visibleMail() {
  return mail.filter(email => {
    if (view === 'trash') return isSet(email, 'deleted');
    return !isSet(email, 'deleted') && (view !== 'suspect' || isSuspect(email));
  });
}

function selectView(next, focusHeading = true) {
  const previous = view;
  view = next;
  if (previous !== view) announce('');
  const mailboxView = ['inbox', 'suspect', 'trash'].includes(view);
  const [title, description] = views[view];
  get('view-title').textContent = title;
  get('view-description').textContent = description;
  get('mailbox').hidden = !mailboxView;
  get('scanner').hidden = view !== 'scanner';
  get('dashboard').hidden = view !== 'dashboard';
  for (const nav of document.querySelectorAll('[data-view]')) {
    if (nav.dataset.view === view) nav.setAttribute('aria-current', 'page');
    else nav.removeAttribute('aria-current');
  }
  if (mailboxView) {
    if (previous !== view) selectedId = visibleMail()[0]?.id ?? null;
    renderMailbox();
  }
  if (view === 'dashboard') renderDashboard();
  if (focusHeading) get('view-title').focus();
}

function renderCounts() {
  const inbox = mail.filter(email => !isSet(email, 'deleted'));
  get('inbox-count').textContent = inbox.length;
  get('suspect-count').textContent = inbox.filter(isSuspect).length;
}

function renderMailbox(focusMessage = false) {
  const emails = visibleMail();
  const selected = emails.find(email => email.id === selectedId);
  const list = get('messages');
  get('message-column').setAttribute('aria-busy', String(loading));
  get('list-count').textContent = loading || loadError ? '' : emails.length + (emails.length === 1 ? ' message' : ' messages');
  list.replaceChildren();
  if (!emails.length) {
    const message = loading ? 'Chargement des messages…' : loadError
      ? 'Les messages sont indisponibles. Lancez le serveur local puis rechargez la page.'
      : 'Aucun message dans ce dossier.';
    list.append(element('p', 'placeholder', message));
  }

  let selectedButton;
  for (const email of emails) {
    const item = element('button', 'message-item');
    item.type = 'button';
    const details = element('span', 'message-details');
    const meta = element('span', 'message-meta');
    if (!isSet(email, 'read')) {
      meta.append(element('span', 'unread-dot'), element('span', 'sr-only', 'Non lu. '));
    }
    if (isSet(email, 'reported')) {
      meta.append(icon('flag'), element('span', 'sr-only', 'Signalé. '));
    }
    meta.append(element('span', 'sender', email.sender), element('time', 'date', dateFormat.format(email.date)));
    meta.lastElementChild.dateTime = email.timestamp;
    details.append(meta, element('strong', 'subject', email.subject),
      element('span', 'preview', email.body.split('\n').filter(Boolean).slice(1).join(' ') || email.body),
      badge(email.analysis.level));
    item.append(avatar(email), details);
    if (email === selected) {
      item.setAttribute('aria-current', 'true');
      selectedButton = item;
    }
    item.addEventListener('click', () => {
      selectedId = email.id;
      setState(email, 'read', true);
      const narrowScreen = matchMedia('(max-width: 720px)').matches;
      renderMailbox(!narrowScreen);
      if (narrowScreen) get('message-subject')?.focus();
    });
    list.append(item);
  }

  renderReader(selected);
  if (focusMessage) (selectedButton ?? get('view-title')).focus();
}

function headingWithIcon(label, name) {
  const heading = element('h3', 'icon-title');
  heading.append(icon(name), label);
  return heading;
}

function report(analysis, title, hostname, guidance = false) {
  const section = element('section', 'report');
  const header = element('div', 'report-header');
  header.append(headingWithIcon(title, 'shield'),
    analysis.error ? badge('unknown', 'Non analysable') : badge(analysis.level));
  section.append(header);
  if (analysis.error) {
    section.append(element('p', 'report-error', analysis.error));
    return section;
  }

  const facts = element('dl', 'facts');
  for (const [term, value] of [['Score heuristique', analysis.score + ' / 100'], ['Domaine réel', hostname]]) {
    const cell = element('div');
    cell.append(element('dt', null, term), element('dd', null, value));
    facts.append(cell);
  }
  section.append(facts);
  if (analysis.rules.length) {
    const reasons = element('ul', 'rules');
    for (const rule of analysis.rules) {
      const row = element('li');
      row.append(element('span', null, rule.label), element('strong', null, '+' + rule.points));
      reasons.append(row);
    }
    section.append(reasons);
  } else {
    section.append(element('p', 'muted', 'Aucune règle déclenchée.'));
  }
  if (guidance) {
    section.append(element('p', 'advice', 'Pour toute demande sensible, contactez l’organisme via un canal officiel indépendant.'),
      element('p', 'muted limits', 'Le score repose sur des seuils pédagogiques non validés. Un score faible ou une adresse HTTPS ne garantit pas la sécurité.'));
  }
  return section;
}

function linksSection(links) {
  const section = element('section', 'links');
  section.append(headingWithIcon('Liens détectés', 'link'));
  if (!links.length) section.append(element('p', 'muted', 'Aucun lien détecté dans ce message.'));
  links.forEach((link, index) => {
    const group = element('div', 'link-group');
    const row = element('div', 'link-row');
    const inspect = button('Inspecter le lien', 'secondary');
    const result = element('div', 'link-result');
    result.id = 'link-detail-' + index;
    result.hidden = true;
    inspect.setAttribute('aria-label', 'Inspecter le lien ' + (index + 1) + ' : ' + link.source);
    inspect.setAttribute('aria-expanded', 'false');
    inspect.setAttribute('aria-controls', result.id);
    inspect.addEventListener('click', () => {
      result.hidden = !result.hidden;
      inspect.setAttribute('aria-expanded', String(!result.hidden));
      if (!result.hidden && !result.firstChild) {
        result.append(report(link, 'Analyse du lien', link.hostname, true));
      }
    });
    row.append(element('code', null, link.source), inspect);
    group.append(row, result);
    section.append(group);
  });
  return section;
}

function renderReader(email) {
  const reader = get('reader');
  reader.replaceChildren();
  if (!email) {
    const empty = element('div', 'empty-reader');
    empty.append(icon('mail'), element('p', null, 'Sélectionnez un message pour le lire.'));
    reader.append(empty);
    return;
  }

  const heading = element('h2', 'reader-title', email.subject);
  heading.id = 'message-subject';
  heading.tabIndex = -1;
  const header = element('div', 'reader-header');
  const headerTop = element('div', 'reader-top');
  headerTop.append(badge(email.analysis.level));
  if (isSet(email, 'reported')) headerTop.append(badge('unknown', 'Signalé'));
  const date = element('time', 'date', fullDateFormat.format(email.date));
  date.dateTime = email.timestamp;
  headerTop.append(date);
  const identity = element('div', 'identity');
  const sender = element('div', 'identity-text');
  sender.append(element('strong', null, email.sender), element('span', 'muted', email.from));
  identity.append(avatar(email), sender);
  header.append(headerTop, heading, identity);

  const actions = element('div', 'message-actions');
  const flagged = isSet(email, 'reported');
  const flag = button('Signaler', 'secondary', 'flag');
  flag.setAttribute('aria-pressed', String(flagged));
  flag.addEventListener('click', () => {
    setState(email, 'reported', !flagged, flagged ? 'Signalement retiré.' : 'Message signalé.');
    renderCounts();
    renderMailbox();
    (get('reader').querySelector('[aria-pressed]') ?? get('view-title')).focus();
  });
  const deleted = isSet(email, 'deleted');
  const move = button(deleted ? 'Restaurer' : 'Supprimer', 'secondary', deleted ? 'reset' : 'trash');
  move.addEventListener('click', () => {
    setState(email, 'deleted', !deleted, deleted ? 'Message restauré.' : 'Message déplacé dans la corbeille.');
    selectedId = visibleMail()[0]?.id ?? null;
    renderCounts();
    renderMailbox(true);
  });
  actions.append(flag, move);
  const body = element('p', 'message-body', email.body);
  const domain = email.analysis.strongest?.hostname;
  const domainText = domain ?? (email.analysis.links.length ? 'Aucun lien analysable' : 'Aucun lien');
  reader.append(header, body, linksSection(email.analysis.links),
    report(email.analysis, 'Rapport d’analyse', domainText, true), actions);
}

function renderDashboard() {
  const panel = get('dashboard');
  panel.replaceChildren();
  if (loading || loadError) {
    panel.append(element('p', 'panel', loading ? 'Analyse en cours…' : 'Les messages sont indisponibles.'));
    return;
  }
  const totals = [
    ['Mails analysés', mail.length, 'mail', 'blue'],
    ['Mails suspects', mail.filter(email => email.analysis.level === 'medium').length, 'alert', 'amber'],
    ['Risque élevé', mail.filter(email => email.analysis.level === 'high').length, 'shield', 'rose'],
    ['Mails signalés', mail.filter(email => isSet(email, 'reported')).length, 'flag', 'mint'],
  ];
  const cards = element('div', 'stats');
  for (const [title, value, glyph, color] of totals) {
    const card = element('article', 'panel stat');
    const mark = element('div', 'avatar ' + color);
    mark.append(icon(glyph));
    card.append(mark, element('strong', null, value), element('h2', 'muted', title));
    cards.append(card);
  }
  panel.append(cards, element('p', 'muted dashboard-note', 'Les statistiques couvrent tous les mails fictifs, y compris la corbeille. Le compteur « Mails suspects » correspond aux scores de 30 à 59.'));
}

for (const nav of document.querySelectorAll('[data-view]')) {
  nav.addEventListener('click', () => selectView(nav.dataset.view));
}

get('scanner-form').addEventListener('submit', event => {
  event.preventDefault();
  const analysis = analyzeUrl(get('scan-input').value);
  if (analysis.error) get('scan-input').setAttribute('aria-invalid', 'true');
  else get('scan-input').removeAttribute('aria-invalid');
  get('scan-result').replaceChildren(report(analysis, 'Résultat du scanner', analysis.hostname, true));
});

get('scan-input').addEventListener('input', () => {
  get('scan-input').removeAttribute('aria-invalid');
  get('scan-result').replaceChildren();
});

get('reset').addEventListener('click', () => {
  state.clear();
  const saved = saveState();
  selectedId = visibleMail()[0]?.id ?? null;
  renderCounts();
  selectView(view, false);
  announce(saved ? 'Les états des messages ont été réinitialisés.' : 'États réinitialisés pour cette session. L’enregistrement local est indisponible.');
});

selectView('inbox', false);
try {
  const response = await fetch('./data/emails.json');
  if (!response.ok) throw new Error('Chargement impossible');
  mail = (await response.json()).map(email => ({
    ...email,
    timestamp: email.date,
    date: new Date(email.date),
    analysis: analyzeEmail(email),
  })).sort((a, b) => b.date - a.date);
  loadState();
  selectedId = visibleMail()[0]?.id ?? null;
} catch {
  loadError = true;
} finally {
  loading = false;
  renderCounts();
  selectView(view, false);
}
