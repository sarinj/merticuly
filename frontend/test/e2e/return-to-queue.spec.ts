import { expect, test } from '@playwright/test';

test('an operator can return an accidental start to the same queue', async ({
  page,
}) => {
  await page.goto('/pipeline');
  await page.getByRole('button', { name: 'ORD-2026-079', exact: true }).click();
  const order = page.getByRole('dialog', { name: /ORD-2026-079/ });
  const returnAction = order.getByRole('button', {
    name: 'Return to queue',
    exact: true,
  });
  const stage = order.locator('[aria-current="step"]');
  await expect(stage).toHaveText('3. Sterilize');
  await returnAction.click();
  await order.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(order.getByText('In Progress', { exact: true })).toBeVisible();

  await returnAction.click();
  const confirm = order.getByRole('button', {
    name: 'Confirm return to queue',
  });
  await confirm.click();
  await expect(
    order.getByText('Enter a reason for returning this step.')
  ).toBeVisible();
  await expect(
    order.getByText('Confirm that work on this step has not begun.', {
      exact: true,
    })
  ).toBeVisible();
  const reason = 'Selected the wrong order before loading the autoclave.';
  await order.getByRole('textbox', { name: 'Return reason' }).fill(reason);
  await order
    .getByRole('checkbox', {
      name: 'I confirm that work on this step has not begun.',
    })
    .check();
  await confirm.click();

  await expect(order.getByText('Queued', { exact: true })).toBeVisible();
  await expect(stage).toHaveText('3. Sterilize');
  await expect(returnAction).toHaveCount(0);
  await expect(order.getByText('Unassigned', { exact: true })).toBeVisible();
  const originalStart = order
    .getByRole('listitem')
    .filter({ hasText: 'Step 3 Started' });
  await expect(originalStart).toContainText('Autoclave #02');
  const returned = order
    .getByRole('listitem')
    .filter({ hasText: /returned to queue/i });
  await expect(returned).toContainText(reason);

  await order.getByRole('combobox', { name: 'Available Station' }).click();
  await expect(
    page.getByRole('option', { name: 'Autoclave #02 (Available)' })
  ).toBeEnabled();
  await page.keyboard.press('Escape');
  await order.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('link', { name: 'Resource & Inventory' }).click();
  await page
    .getByRole('searchbox', { name: 'Search stock movements' })
    .fill('ORD-2026-079');
  const movements = page
    .getByRole('table', { name: 'Stock Movement Ledger' })
    .getByRole('row')
    .filter({
      has: page.getByRole('button', { name: 'ORD-2026-079', exact: true }),
    });
  await expect(movements).toHaveCount(1);
  await expect(movements).toContainText('LOT-PK-26044B');
  await expect(
    movements.getByRole('cell', { name: '−38g', exact: true })
  ).toBeVisible();
});
