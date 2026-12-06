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
  const unit = dialog.getByRole('combobox', { name: 'Unit of Measure' });
  await unit.click();
  await page.getByRole('option', { name: 'units', exact: true }).click();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText(
    'Enter a whole number of units'
  );
  await unit.click();
  await page.getByRole('option', { name: 'grams (g)', exact: true }).click();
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
  await dialog.getByRole('combobox', { name: 'Assigned Step' }).click();
  await page.getByRole('option', { name: /^Step 3 ·/ }).click();
  await dialog.getByRole('combobox', { name: 'Availability' }).click();
  await page.getByRole('option', { name: 'Maintenance' }).click();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: /^3\./ }).click();
  const station = page.getByRole('row', { name: /Settings test printer/ });
  await expect(station).toContainText('Step 3');
  await expect(station).toContainText('Maintenance');
  await station.getByRole('button', { name: /Delete/ }).click();
  await dialog.getByRole('button', { name: 'Confirm Delete' }).click();
  await expect(station).toHaveCount(0);

  await page.getByRole('tab', { name: /Implant Recipes/ }).click();
  await page.getByRole('button', { name: 'Add Implant Piece' }).click();
  await dialog.getByLabel('Implant Piece Name').fill('Settings test implant');
  const status = dialog.getByRole('combobox', { name: 'Status' });
  await status.click();
  await page.getByRole('option', { name: 'Inactive', exact: true }).click();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Settings test implant' })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Rename' }).click();
  await expect(status).toHaveText('Inactive');
  await status.click();
  await page.getByRole('option', { name: 'Active', exact: true }).click();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  const copyRecipe = page.getByRole('combobox', {
    name: 'Copy recipe from another implant piece',
  });
  await copyRecipe.click();
  await page.getByRole('option', { name: 'PEEK Cranial Prosthesis' }).click();
  await expect(copyRecipe).toHaveText('Copy from…');
  const cad = page.getByRole('region', { name: 'Step 1 recipe' });
  await cad.getByRole('button', { name: 'Add Material' }).click();
  await cad.getByRole('combobox', { name: 'Step 1 material 1' }).click();
  await page.getByRole('option', { name: 'Settings test powder (g)' }).click();
  await cad.getByRole('button', { name: 'Add Material' }).click();
  const secondMaterial = cad.getByRole('combobox', {
    name: 'Step 1 material 2',
  });
  await secondMaterial.click();
  await expect(
    page.getByRole('option', { name: 'Settings test powder (g)' })
  ).toBeDisabled();
  await page.keyboard.press('Escape');
  await cad
    .getByRole('button', { name: /^Remove/ })
    .nth(1)
    .click();
  await cad.getByLabel('Quantity for Settings test powder').fill('2.5');
  const timing = cad.getByRole('combobox', {
    name: 'Timing for Settings test powder',
  });
  await timing.press('Enter');
  await expect(
    page.getByRole('option', { name: 'On Step Start' })
  ).toBeFocused();
  await page.keyboard.press('End');
  await expect(
    page.getByRole('option', { name: 'On Step Complete' })
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(timing).toHaveText('On Step Complete');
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
  await expect(timing).toHaveText('On Step Complete');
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
