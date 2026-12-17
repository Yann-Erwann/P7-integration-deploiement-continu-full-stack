import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';

const clientPort = Number(process.env.CLIENT_PORT ?? 4200);
const apiPort = Number(process.env.API_PORT ?? 8080);
const api = 'http://localhost:8080';

test.use({
  baseURL: `http://127.0.0.1:${clientPort}`,
  channel: process.env.CHROME_BIN ? undefined : 'chrome',
  launchOptions: {
    executablePath: process.env.CHROME_BIN,
    chromiumSandbox: true,
    args: [`--host-resolver-rules=MAP localhost:8080 127.0.0.1:${apiPort}`, '--no-proxy-server'],
  },
});

test.beforeEach(async ({ page }) => {
  // Confirmer les deux ports de recette avant toute écriture.
  const [persons, client] = await Promise.all([
    page.waitForResponse(`${api}/persons`),
    page.goto('/', { waitUntil: 'domcontentloaded' }),
  ]);
  expect(client?.status()).toBe(200);
  expect(persons.status()).toBe(200);
  expect(await client?.serverAddr()).toEqual({ ipAddress: '127.0.0.1', port: clientPort });
  expect(await persons.serverAddr()).toEqual({ ipAddress: '127.0.0.1', port: apiPort });
});

test('retrouve la personne du tableau de bord depuis son organisation', async ({ page }) => {
  const person = page.getByRole('link', { name: 'John Doe', exact: true });
  await expect(person).toBeVisible();
  const href = await person.getAttribute('href');
  await page.getByRole('link', { name: 'Orion Incorporated', exact: true }).click();
  await expect(page.locator(`form[name=org] a[href="${href}"]`)).toHaveText('John Doe');
});

test('crée une fiche, la modifie et relit les changements après actualisation', async ({ page }) => {
  const first = page.locator('input[name=firstName]');
  const last = page.locator('input[name=lastName]');
  const save = page.getByRole('button', { name: 'Save', exact: true });
  const lastName = `Recette-${randomUUID().slice(0, 8)}`;

  await page.goto('/persons/new', { waitUntil: 'domcontentloaded' });
  await first.fill('Test');
  await last.fill(lastName);
  const post = page.waitForResponse(r => r.url() === `${api}/persons` && r.request().method() === 'POST');
  await save.click();
  const created = await post;
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  await expect(page).toHaveURL(`/persons/${id}`);

  await first.fill('Modifié');
  const put = page.waitForResponse(r => r.url() === `${api}/persons/${id}` && r.request().method() === 'PUT');
  await save.click();
  expect((await put).status()).toBe(200);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(first).toHaveValue('Modifié');
  await expect(last).toHaveValue(lastName);
});

test('renvoie 404 pour les ressources Angular absentes', async ({ request }) => {
  for (const path of ['/main-introuvable.js', '/styles-introuvable.css', '/assets/introuvable.png']) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
  }
});
