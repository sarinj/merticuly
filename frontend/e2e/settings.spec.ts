import { expect, test } from '@playwright/test';

test('configure a pool and station, then copy, customize, and save an implant recipe', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  const dialog = page.getByRole('dialog');
  await page.getByRole('tab', { name: 'Material Pools' }).click();
  await page.getByRole('button', { name: 'Add Material Pool' }).click();
  await dialog.getByLabel('Material Pool Name').fill('Settings test powder');
  await dialog.getByLabel('Low Stock Threshold').fill('6.5');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  const pool = page.getByRole('row', { name: /Settings test powder/ });
  await expect(pool).toContainText('Low Stock');
  await pool.getByRole('button', { name: /Edit/ }).click();
  await dialog.getByLabel('Low Stock Threshold').fill('0');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(pool).toContainText('Healthy');

  await page.getByRole('tab', { name: /Stations/ }).click();
  await page.getByRole('button', { name: 'Add Station' }).click();
  await dialog.getByLabel('Station ID').fill('Settings test printer');
  await dialog.getByLabel('Availability').selectOption('maintenance');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: /^2\. 3D Print/ }).click();
  const station = page.getByRole('row', { name: /Settings test printer/ });
  await expect(station).toContainText('Maintenance');
  await station.getByRole('button', { name: /Delete/ }).click();
  await dialog.getByRole('button', { name: 'Confirm Delete' }).click();
  await expect(station).toHaveCount(0);

  await page.getByRole('tab', { name: /Implant Recipes/ }).click();
  await page.getByRole('button', { name: 'Add Implant Piece' }).click();
  await dialog.getByLabel('Implant Piece Name').fill('Settings test implant');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Settings test implant' })
  ).toBeVisible();
  await page
    .getByLabel('Copy recipe from another implant piece')
    .selectOption('CRANIAL_PEEK');
  const cad = page.getByRole('region', { name: 'Step 1 recipe' });
  await cad.getByRole('button', { name: 'Add Material' }).click();
  await cad
    .getByLabel('Step 1 material 1')
    .selectOption({ label: 'Settings test powder (g)' });
  await cad.getByLabel('Quantity for Settings test powder').fill('2.5');
  await cad
    .getByLabel('Timing for Settings test powder')
    .selectOption('COMPLETE');
  await page.getByRole('tab', { name: 'Material Pools' }).click();
  await page.getByRole('tab', { name: /Implant Recipes/ }).click();
  await expect(cad.getByLabel('Quantity for Settings test powder')).toHaveValue(
    '2.5'
  );
  await page.getByRole('button', { name: 'Save Recipe' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Saved step recipe for Settings test implant'
  );
  await page.reload();
  await page
    .getByRole('button', { name: /Settings test implant.*steps/ })
    .click();
  await expect(cad.getByLabel('Quantity for Settings test powder')).toHaveValue(
    '2.5'
  );
  await expect(cad.getByLabel('Timing for Settings test powder')).toHaveValue(
    'COMPLETE'
  );
  await page.getByRole('button', { name: 'New Manufacturing Order' }).click();
  await dialog.getByRole('combobox', { name: 'Implant Category' }).click();
  await page.getByRole('option', { name: 'Settings test implant' }).click();
  await expect(dialog.getByText(/2.5g Settings test powder/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page
    .getByRole('button', { name: 'Delete Settings test implant' })
    .click();
  await dialog.getByRole('button', { name: 'Confirm Delete' }).click();
  await expect(
    page.getByRole('heading', { name: 'Settings test implant' })
  ).toHaveCount(0);
  await page.getByRole('tab', { name: 'Material Pools' }).click();
  await pool.getByRole('button', { name: /Delete/ }).click();
  await dialog.getByRole('button', { name: 'Confirm Delete' }).click();
  await expect(pool).toHaveCount(0);
});
