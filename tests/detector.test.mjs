import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { analyzeEmail, analyzeUrl, extractLinks } from '../js/detector.js';

const examples = JSON.parse(await readFile(new URL('../data/emails.json', import.meta.url), 'utf8'));

test('classifie les neuf messages de démonstration', () => {
  assert.deepEqual(examples.map(email => analyzeEmail(email).score), [80, 0, 30, 30, 0, 40, 0, 40, 0]);
  assert.deepEqual(examples.map(email => analyzeEmail(email).level),
    ['high', 'low', 'medium', 'medium', 'low', 'medium', 'low', 'medium', 'low']);
});

test('vérifie les limites de domaine et utilise le hostname réel', () => {
  assert.equal(analyzeUrl('https://a.banque-ondine.example./').score, 0);
  assert.equal(analyzeUrl('https://xbanque-ondine.example/').score, 30);
  assert.equal(analyzeUrl('https://banque-ondine.example.aide.example/').score, 30);
  assert.equal(analyzeUrl('https://0ndine-aide.example/').score, 30);
  const impersonation = analyzeUrl('https://banque-ondine.example@destination.example/');
  assert.equal(impersonation.hostname, 'destination.example');
  assert.equal(analyzeUrl('https://destination.example/?a=ondine').score, 0);
  assert.equal(analyzeUrl('http://192.0.2.18/').score, 30);
  assert.equal(analyzeUrl('https://[2001:db8::1]/').score, 20);
});

test('distingue les adresses non analysables des résultats à risque faible', () => {
  for (const input of ['', '/relative', 'https:', 'https:///onde.example', 'https://nom invalide.example',
    'http://[invalid]', 'https://hote.example\\suite', 'javascript:void(0)', 'data:text/plain,test',
    'ftp://depot.example/dossier']) {
    const result = analyzeUrl(input);
    assert.ok(result.error, input);
    assert.equal(result.score, undefined, input);
  }
});

test('extrait les liens distincts et ignore la ponctuation des phrases', () => {
  assert.deepEqual(extractLinks('Consultez (https://rives.example/a(1)). https://rives.example/a(1). \n ftp://depot.example/'),
    ['https://rives.example/a(1)', 'ftp://depot.example/']);
});

test('combine uniquement le lien de score maximal et déduplique ses règles', () => {
  const email = {
    from: 'test@ondine-aide.example',
    subject: 'Urgent, urgent',
    body: 'Envoyez votre mot de passe. http://ondine-aide.example https://192.0.2.18/',
  };
  const result = analyzeEmail(email);
  assert.equal(result.strongest.hostname, 'ondine-aide.example');
  assert.equal(result.score, 80);
  assert.deepEqual(result.rules.map(rule => rule.id), ['imitation', 'sensitive', 'urgency', 'http']);
});

test('analyse les signaux du message même en l’absence de lien valide', () => {
  const result = analyzeEmail({ from: 'test@rives.example', subject: 'Urgent', body: 'https:// ftp://rives.example' });
  assert.equal(result.strongest, null);
  assert.equal(result.links.length, 2);
  assert.equal(result.score, 15);
});
