// tests/e2e/analysis.spec.js -- paineis analiticos

import { test, expect } from '@playwright/test';

test.describe('Analises', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    const overlay = page.locator('#loading-overlay');
    await expect(overlay).toHaveClass(/hidden/, { timeout: 45000 });
  });

  test('abre agregacao por UF', async ({ page }) => {
    await page.locator('#aggregation-toggle').click();
    await expect(page.locator('#aggregation-panel')).toBeVisible();
    await expect(page.locator('#aggregation-body table')).toBeVisible();
    await expect(page.locator('#aggregation-body tbody tr')).toHaveCount(27);
  });

  test('abre scatter de correlacao', async ({ page }) => {
    await page.locator('#scatter-toggle').click();
    await expect(page.locator('#scatter-panel')).toBeVisible();
    await expect(page.locator('#scatter-summary')).toContainText('n =', { timeout: 15000 });
    await expect(page.locator('#scatter-canvas')).toBeVisible();
  });

  test('restaura painel e filtro pelo hash', async ({ page }) => {
    await page.goto('/#t=populacao&uf=MG,SP&p=aggregation&ag=renda&agl=region&lat=-18.5&lng=-45.0&z=5');
    await expect(page.locator('#loading-overlay')).toHaveClass(/hidden/, { timeout: 45000 });
    await expect(page.locator('#aggregation-panel')).toBeVisible();
    await expect(page.locator('#aggregation-level')).toHaveValue('region');
    await expect(page.locator('#aggregation-indicator')).toHaveValue('renda');
  });
});
