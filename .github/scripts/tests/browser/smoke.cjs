'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright-core');

const clientPort = Number(process.env.CLIENT_PORT ?? 4200);
const apiPort = Number(process.env.API_PORT ?? 8080);
const client = `http://127.0.0.1:${clientPort}`;
const api = 'http://localhost:8080';
let step = 'Démarrage du navigateur';

async function checkResponse(response, port) {
  const address = await response.serverAddr();
  const path = new URL(response.url()).pathname;
  console.log(response.request().method(), path, response.status(), 'port', address?.port);
  assert(address?.ipAddress === '127.0.0.1' && address.port === port, 'Destination inattendue');
  assert(response.ok(), 'Réponse HTTP en échec');
}

async function main() {
  assert(process.env.CHROME_BIN, 'Définir CHROME_BIN avec le chemin de Chrome ou Chromium');
  for (const port of [clientPort, apiPort]) {
    assert(Number.isInteger(port) && port > 0 && port <= 65535, 'Port invalide');
  }
  // Conserver l’origine de l’API utilisée par Angular, même en recette sur un port dédié.
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    chromiumSandbox: true,
    args: [`--host-resolver-rules=MAP localhost:8080 127.0.0.1:${apiPort}`, '--no-proxy-server']
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    async function waitApi(method, path) {
      const response = await page.waitForResponse(r => r.url() === api + path && r.request().method() === method);
      await checkResponse(response, apiPort);
      return response.json();
    }

    step = 'Lecture du tableau de bord';
    const [persons, organizations, root] = await Promise.all([
      waitApi('GET', '/persons'), waitApi('GET', '/organizations'),
      page.goto(client, { waitUntil: 'domcontentloaded' })
    ]);
    await checkResponse(root, clientPort);
    const person = persons._embedded.persons.find(p => p.firstName === 'John' && p.lastName === 'Doe');
    const org = organizations._embedded.organizations.find(o => o.name === 'Orion Incorporated');
    assert(Number.isInteger(person?.id) && Number.isInteger(org?.id), 'Jeu initial absent');
    await page.locator(`a[href="/persons/${person.id}"]`).waitFor();

    step = 'Vérification de la relation dans la fiche de l’organisation';
    const orgPath = `/organizations/${org.id}`;
    const [detail, related] = await Promise.all([
      waitApi('GET', orgPath), waitApi('GET', orgPath + '/persons'),
      page.getByRole('link', { name: org.name, exact: true }).click()
    ]);
    assert(detail.id === org.id && related._embedded.persons.some(p => p.id === person.id), 'Relation absente');
    await page.locator(`form[name=org] a[href="/persons/${person.id}"]`).waitFor();

    step = 'Création d’une fiche fictive';
    const run = randomUUID().slice(0, 8);
    const lastName = 'Recette' + run;
    const first = page.locator('input[name=firstName]');
    const last = page.locator('input[name=lastName]');
    const save = page.getByRole('button', { name: 'Save', exact: true });
    await checkResponse(await page.goto(client + '/persons/new', { waitUntil: 'domcontentloaded' }), clientPort);
    await first.fill('Test');
    await last.fill(lastName);
    await page.locator('input[name=email]').fill(`recette-${run}@example.invalid`);
    const [created] = await Promise.all([waitApi('POST', '/persons'), save.click()]);
    assert(Number.isInteger(created.id) && created.lastName === lastName, 'Création non confirmée');
    const path = `/persons/${created.id}`;
    await page.waitForURL(client + path);

    step = 'Modification de la fiche créée';
    await first.fill('TestModifie');
    const [edited] = await Promise.all([waitApi('PUT', path), save.click()]);
    assert(edited.id === created.id && edited.firstName === 'TestModifie', 'Modification non confirmée');

    step = 'Relecture après actualisation';
    const [stored, reload] = await Promise.all([
      waitApi('GET', path), page.reload({ waitUntil: 'domcontentloaded' })
    ]);
    await checkResponse(reload, clientPort);
    assert(stored.id === created.id && stored.firstName === 'TestModifie' && stored.lastName === lastName, 'Fiche incohérente');
    await page.waitForFunction(() => document.querySelector('input[name=firstName]')?.value === 'TestModifie');
    assert(await last.inputValue() === lastName, 'Fiche affichée incohérente');
    console.log('DOCKER-002 OK — consultation, relation, création, modification et relecture');
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  // Un message de Playwright ou de décodage JSON peut contenir des données de la fiche.
  console.error('Échec', step, error instanceof assert.AssertionError ? error.message : error.name);
  process.exitCode = 1;
});
