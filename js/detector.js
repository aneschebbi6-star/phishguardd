const brands = [
  { name: 'Banque Ondine', token: 'ondine', domain: 'banque-ondine.example' },
  { name: 'Colis Atlas', token: 'atlas', domain: 'colis-atlas.example' },
  { name: 'Université Lumen', token: 'lumen', domain: 'universite-lumen.example' },
  { name: 'Factures Nova', token: 'nova', domain: 'factures-nova.example' },
];

const ipRule = { id: 'ip', points: 20, label: 'Adresse IP utilisée comme hôte' };
const httpRule = { id: 'http', points: 10, label: 'Connexion HTTP sans HTTPS' };
const sensitiveRule = { id: 'sensitive', points: 25, label: 'Demande de données sensibles' };
const urgencyRule = { id: 'urgency', points: 15, label: 'Expression d’urgence ou de menace' };

const sensitive = /\b(?:confirme[rz]?|saisir|saisissez|fournir|fournissez|envoye[rz]|indique[rz]|transmettez|communique[rz]|renseigne[rz]|partage[rz])\b[^.!?\n]{0,85}\b(?:mot de passe|identifiants?|code (?:de sécurité|de vérification|secret)|numéro de carte|coordonnées bancaires|données sensibles)\b/iu;
const urgency = /(?:\burgent(?:e|es|s)?\b|immédiatement|sans délai|dernier (?:avis|rappel)|sous \d+ (?:heures?|minutes?)|avant minuit|(?:compte|accès) sera (?:suspendu|bloqué|fermé)|sous peine de)/iu;

function normalizedHost(hostname) {
  return hostname.toLowerCase().replace(/\.$/u, '');
}

function matchesDomain(hostname, official) {
  return hostname === official || hostname.endsWith('.' + official);
}

function imitationRule(hostname) {
  const host = normalizedHost(hostname);
  const brand = brands.find(({ token, domain }) => {
    if (matchesDomain(host, domain)) return false;
    const comparable = host.replace(/[013457]/gu, digit => 'oieast'['013457'.indexOf(digit)]);
    return comparable.includes(token);
  });
  return brand && {
    id: 'imitation',
    points: 30,
    label: 'Domaine évoquant ' + brand.name + ' hors de son domaine officiel',
  };
}

function result(rules) {
  const score = Math.min(100, rules.reduce((sum, rule) => sum + rule.points, 0));
  const level = score >= 60 ? 'high' : score >= 30 ? 'medium' : 'low';
  return { rules, score, level };
}

export function analyzeUrl(input) {
  const source = input.trim();
  if (/^[a-z][a-z\d+.-]*:/iu.test(source) && !/^https?:/iu.test(source)) {
    return { source, error: 'Protocole non pris en charge. Seuls HTTP et HTTPS sont analysables.' };
  }
  let parsed;
  try {
    if (!/^https?:\/\/[^/]/iu.test(source) || /[\s\\\u0000-\u001f\u007f]/u.test(source)) {
      throw new TypeError('URL absolue requise');
    }
    parsed = new URL(source);
  } catch {
    return { source, error: 'URL invalide. Saisissez une adresse absolue commençant par https:// ou http://.' };
  }

  const { hostname, protocol } = parsed;
  const rules = [];
  const imitation = imitationRule(hostname);
  if (imitation) rules.push(imitation);
  if (/^(?:\[.+\]|\d+(?:\.\d+){3})$/u.test(hostname)) rules.push(ipRule);
  if (protocol === 'http:') rules.push(httpRule);
  return { source, hostname, protocol, ...result(rules) };
}

function trimLink(link) {
  let trimmed = link.replace(/[.,;!?]+$/u, '');
  for (const [opening, closing] of [['(', ')'], ['[', ']'], ['{', '}']]) {
    while (trimmed.endsWith(closing) && trimmed.split(closing).length > trimmed.split(opening).length) {
      trimmed = trimmed.slice(0, -1);
    }
  }
  return trimmed;
}

export function extractLinks(body) {
  const candidates = body.match(/\b(?:[a-z][a-z\d+.-]*:\/\/|https?:|(?:javascript|data|mailto|tel|file|vbscript|blob):)[^\s<>"'`«»]*/giu) ?? [];
  return [...new Set(candidates.map(trimLink))];
}

export function analyzeEmail(email) {
  const links = extractLinks(email.body).map(analyzeUrl);
  const strongest = links.reduce((best, link) =>
    !link.error && (!best || link.score > best.score) ? link : best, null);

  const senderHost = email.from.slice(email.from.lastIndexOf('@') + 1);
  const imitation = imitationRule(senderHost);
  const content = email.subject + '\n' + email.body;
  const messageRules = [];
  if (imitation) messageRules.push(imitation);
  if (sensitive.test(content)) messageRules.push(sensitiveRule);
  if (urgency.test(content)) messageRules.push(urgencyRule);

  const rules = new Map();
  for (const rule of [...messageRules, ...(strongest?.rules ?? [])]) {
    if (!rules.has(rule.id)) rules.set(rule.id, rule);
  }
  return { links, strongest, ...result([...rules.values()]) };
}
