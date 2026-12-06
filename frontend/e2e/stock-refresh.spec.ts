import { expect, test } from '@playwright/test';

test('an open order sees a stock receipt from another operator session', async ({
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
});
