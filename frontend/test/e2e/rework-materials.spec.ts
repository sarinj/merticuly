import { expect, test } from '@playwright/test';

test('QA reconciles the kit used on a held packaging attempt before rework', async ({
  page,
}) => {
  await page.goto('/pipeline');
  const code = 'ORD-2026-076';
  await page.getByRole('button', { name: code, exact: true }).click();
  const order = page.getByRole('dialog', { name: new RegExp(code) });
  await order.getByRole('button', { name: 'Place on Quality Hold' }).click();
  await order
    .getByLabel('Hold Reason')
    .fill('Packaging seal failed inspection.');
  await order.getByRole('button', { name: 'Confirm Quality Hold' }).click();
  await order.getByRole('button', { name: 'Send Back to Rework' }).click();
  await order.getByRole('combobox', { name: 'Return to Step' }).click();
  await page.getByRole('option', { name: /^4\./ }).click();
  await order
    .getByLabel('Rework Instruction')
    .fill('Reinspect the implant before repackaging.');
  await order.getByLabel('QA username').fill('OP-QA-01');
  await order.getByLabel('QA password').fill('demo-qa-release');
  const confirm = order.getByRole('button', { name: 'Sign & Confirm Rework' });
  await confirm.click();
  await expect(order.getByRole('alert')).toContainText(
    'Enter the quantity used or scrapped'
  );

  const unused = order.getByRole('checkbox', { name: /No material was used/ });
  const kits = order.getByRole('spinbutton', { name: /LOT-UDI-2609/ });
  await unused.check();
  await expect(kits).not.toBeEditable();
  await unused.uncheck();
  await kits.fill('1');
  await expect(unused).toBeDisabled();
  await confirm.click();
  await expect(order.locator('[aria-current="step"]')).toHaveText('4. QC');
  await expect(order.getByText('Queued', { exact: true })).toBeVisible();
  const event = order
    .getByRole('listitem')
    .filter({ hasText: 'Reinspect the implant before repackaging.' });
  await expect(event).toContainText('LOT-UDI-2609');
  await expect(event).toContainText('1 unit');
  await order.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('link', { name: 'Resource & Inventory' }).click();
  await page
    .getByRole('searchbox', { name: 'Search stock movements' })
    .fill(code);
  const deduction = page
    .getByRole('table', { name: 'Stock Movement Ledger' })
    .getByRole('row')
    .filter({ has: page.getByRole('button', { name: code, exact: true }) })
    .filter({ hasText: /Rework/ });
  await expect(deduction).toContainText('LOT-UDI-2609');
  await expect(
    deduction.getByRole('cell', { name: '−1 unit', exact: true })
  ).toBeVisible();
});
