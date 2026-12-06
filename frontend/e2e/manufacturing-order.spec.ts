import { expect, test } from '@playwright/test';

test('a PEEK order advances through five stages and posts actual quantities by lot', async ({
  page,
}) => {
  await page.goto('/pipeline');
  await page.getByRole('button', { name: 'ORD-2026-084', exact: true }).click();
  const drawer = page.getByRole('dialog');
  await drawer
    .getByRole('button', { name: 'Confirm Consumption & Advance' })
    .click();
  await expect(drawer.getByText('Queued', { exact: true })).toBeVisible();
  await drawer.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('link', { name: 'Resource & Inventory' }).click();
  await page.getByRole('button', { name: 'New Manufacturing Order' }).click();
  await drawer.getByPlaceholder('CASE-TH-4092').fill('CASE-TH-9501');
  await drawer.getByPlaceholder('BH-NEURO-04').fill('BH-NEURO-04');
  await drawer.getByRole('combobox', { name: 'Implant Category' }).click();
  await page.getByRole('option', { name: 'PEEK Cranial Prosthesis' }).click();
  await drawer
    .getByRole('button', { name: /Target Surgical Delivery Date/ })
    .click();
  await page.getByRole('button', { name: /^Today,/ }).click();
  await drawer
    .getByRole('button', { name: 'Create Manufacturing Order' })
    .click();
  await expect(drawer).toHaveAccessibleDescription(/CASE-TH-9501/);
  const orderCode = await drawer
    .getByRole('heading', { level: 2 })
    .getByText(/^ORD-\d{4}-\d+$/)
    .innerText();

  async function startStage(stage: string) {
    await expect(drawer.locator('[aria-current="step"]')).toHaveText(stage);
    await drawer
      .getByRole('button', { name: 'Start Step & Lock Reservation' })
      .click();
  }
  const verify = drawer.getByRole('button', { name: 'Confirm QA & Advance' });
  const consume = drawer.getByRole('button', {
    name: 'Confirm Consumption & Advance',
  });

  await startStage('1. CAD');
  await verify.click();
  await drawer.getByRole('combobox', { name: 'Available Station' }).click();
  await page.getByRole('option', { name: 'EOS M290 #02 (Available)' }).click();
  await startStage('2. 3D Print');
  const filament = drawer.getByRole('spinbutton', {
    name: 'Quantity for lot 1 (g)',
  });
  await expect(filament).toHaveValue('38');
  await filament.fill('37.5');
  await consume.click();
  const consumedFilament = drawer
    .getByRole('table', { name: 'Material consumed', exact: true })
    .getByRole('row')
    .filter({ hasText: 'LOT-PK-26044B' });
  await expect(
    consumedFilament.getByRole('cell', { name: '37.5g', exact: true })
  ).toBeVisible();
  await startStage('3. Sterilize');
  await consume.click();
  await startStage('4. QC');
  await verify.click();
  await startStage('5. UDI');
  const kits = drawer.getByRole('spinbutton', {
    name: 'Quantity for lot 1 (units)',
  });
  const dispatch = drawer.getByRole('button', {
    name: 'Confirm Consumption & Generate UDI',
  });
  await kits.fill('0');
  await dispatch.click();
  await expect(drawer.getByRole('alert')).toHaveText(
    'Dispatch requires at least one whole UDI kit.'
  );
  await kits.fill('1');
  await dispatch.click();
  await expect(
    drawer.getByRole('heading', { name: 'UDI Generated & Dispatched' })
  ).toBeVisible();
  await expect(drawer.getByText(/^UDI-\d{4}-\d+$/)).toBeVisible();
  await drawer.getByRole('button', { name: 'Close' }).click();

  await page
    .getByRole('searchbox', { name: 'Search stock movements' })
    .fill(orderCode);
  const ledger = page.getByRole('table', { name: 'Stock Movement Ledger' });
  const movements = ledger.getByRole('row').filter({
    has: page.getByRole('button', { name: orderCode, exact: true }),
  });
  await expect(movements).toHaveCount(3);
  for (const [lot, quantity] of [
    ['LOT-PK-26044B', '−37.5g'],
    ['LOT-SP-2603', '−1 unit'],
    ['LOT-UDI-2609', '−1 unit'],
  ]) {
    const movement = movements.filter({ hasText: lot });
    await expect(
      movement.getByRole('cell', { name: quantity, exact: true })
    ).toBeVisible();
  }
});
