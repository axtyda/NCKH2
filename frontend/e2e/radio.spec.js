/**
 * E2E tests for Radio component — User flows 1 & 2
 * @see docs/ai/testing/feature-radio-component.md
 */
const { test, expect } = require('@playwright/test');

test.describe('Radio component E2E', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Radio Demo' }).click();
    await expect(page.getByRole('heading', { name: 'Radio Component Demo' })).toBeVisible();
  });

  /**
   * User flow 1: User selects an option using mouse/touch and the selection is reflected.
   * (Mocked handler = React state; we assert Selected text.)
   * Note: Native input is visually hidden; click the label (getByLabel) to activate.
   */
  test('User flow 1: mouse selection updates choice in vertical group', async ({ page }) => {
    const verticalGroup = page.getByRole('radiogroup', { name: 'Options' }).first();
    await verticalGroup.scrollIntoViewIfNeeded();
    await expect(verticalGroup.getByRole('radio', { name: 'Option 2' })).toBeChecked();

    await verticalGroup.getByText('Option 3', { exact: true }).click();

    await expect(verticalGroup.getByRole('radio', { name: 'Option 3' })).toBeChecked();
    await expect(verticalGroup.getByRole('radio', { name: 'Option 2' })).not.toBeChecked();
    await expect(page.getByText('Selected: option3').first()).toBeVisible();
  });

  /**
   * User flow 1 (horizontal): Mouse selection in horizontal group.
   */
  test('User flow 1: mouse selection updates choice in horizontal group', async ({ page }) => {
    const horizontalGroups = page.getByRole('radiogroup', { name: 'Options' });
    const horizontalGroup = horizontalGroups.nth(1);
    await horizontalGroup.scrollIntoViewIfNeeded();
    await expect(horizontalGroup.getByRole('radio', { name: 'Option 2' })).toBeChecked();

    await horizontalGroup.getByText('Option 4', { exact: true }).click();

    await expect(horizontalGroup.getByRole('radio', { name: 'Option 4' })).toBeChecked();
    await expect(page.getByText('Selected: option4')).toBeVisible();
  });

  /**
   * User flow 2: Keyboard-only — Tab to group, Arrow keys to move, Space to select.
   * Note: We focus the input (hidden for styling); Arrow/Space work via native behavior.
   */
  test('User flow 2: keyboard navigation and Space selects option', async ({ page }) => {
    const verticalGroup = page.getByRole('radiogroup', { name: 'Options' }).first();
    await verticalGroup.scrollIntoViewIfNeeded();
    const option1 = verticalGroup.getByRole('radio', { name: 'Option 1' });
    const option3 = verticalGroup.getByRole('radio', { name: 'Option 3' });

    await option1.focus();

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(option3).toBeFocused();

    await page.keyboard.press('Space');
    await expect(option3).toBeChecked();
    await expect(page.getByText('Selected: option3').first()).toBeVisible();
  });
});
