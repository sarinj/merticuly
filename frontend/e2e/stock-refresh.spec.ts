import { expect, test } from '@playwright/test';

test('an open order sees a stock receipt and releases both reserved lots on return', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto('/pipeline');
  await page.getByRole('button', { name: 'ORD-2026-083', exact: true }).click();
  const order = page.getByRole('dialog', { name: /ORD-2026-083/ });
  const shortage = order.getByText(
    'Ti-6Al-4V Powder needs 48g. 45g available.'
  );
  await expect(shortage).toBeVisible();

  const receiving = await browser.newContext({ baseURL });
  try {
    const warehouse = await receiving.newPage();
    await warehouse.goto('/resources');
    await warehouse
      .getByRole('button', { name: 'Replenish Stock', exact: true })
      .click();
    const receipt = warehouse.getByRole('dialog', { name: 'Replenish Stock' });
    await receipt
      .getByRole('spinbutton', { name: /Quantity to Add/ })
      .fill('3');
    await receipt
      .getByRole('textbox', { name: /New Lot/ })
      .fill('LOT-TI-RECEIPT');
    await receipt.getByRole('button', { name: 'Add Stock' }).click();
    await expect(receipt).toBeHidden();

    await expect(shortage).toBeHidden({ timeout: 20_000 });
    await expect(
      order.getByRole('heading', { name: 'Start Step & Lock Reservation' })
    ).toBeVisible();
  } finally {
    await receiving.close();
  }

  await order.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'ORD-2026-082', exact: true }).click();
  const printing = page.getByRole('dialog', { name: /ORD-2026-082/ });
  await printing
    .getByRole('button', { name: 'Confirm Consumption & Advance' })
    .click();
  await expect(printing.getByText('Queued', { exact: true })).toBeVisible();
  await printing.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'ORD-2026-083', exact: true }).click();
  await order.getByRole('combobox', { name: 'Available Station' }).click();
  await page.getByRole('option', { name: 'EOS M290 #01 (Available)' }).click();
  await order
    .getByRole('button', { name: 'Start Step & Lock Reservation' })
    .click();
  await order
    .getByRole('button', { name: 'Return to queue', exact: true })
    .click();
  await order
    .getByRole('textbox', { name: 'Return reason' })
    .fill('Wrong order selected');
  await order
    .getByRole('checkbox', {
      name: 'I confirm that work on this step has not begun.',
    })
    .check();
  await order.getByRole('button', { name: 'Confirm return to queue' }).click();
  await expect(order.getByText('Queued', { exact: true })).toBeVisible();

  for (const action of ['Material reserved', 'Reservation released']) {
    const table = order.getByRole('table', { name: action, exact: true });
    await expect(table).toContainText('48g total');
    const lotRows = table
      .getByRole('row')
      .filter({ has: page.getByRole('cell') });
    await expect(lotRows).toHaveCount(2);
    for (const [lotNumber, amount] of [
      ['LOT-TI-26119A', '45g'],
      ['LOT-TI-RECEIPT', '3g'],
    ]) {
      const lot = lotRows.filter({ hasText: lotNumber });
      await expect(
        lot.getByRole('cell', { name: amount, exact: true })
      ).toBeVisible();
    }
  }
  await expect(
    order.getByRole('table', { name: 'Material consumed', exact: true })
  ).toHaveCount(0);
});
