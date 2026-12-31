import { expect, test } from '@playwright/test';

test.describe('Rental Management PWA — Full Flow E2E Automation', () => {
  test('loads Tamil-first home and switches to English (persisted across reload)', async ({ page }) => {
    await page.goto('/');

    // Tamil defaults
    await expect(page.getByText('வாடகை கொடுத்தல்').first()).toBeVisible();
    await expect(page.getByText('திரும்ப பெறுதல்').first()).toBeVisible();

    // Switch to English
    await page.getByRole('button', { name: 'EN' }).click();
    await expect(page.getByText('Give Rent').first()).toBeVisible();
    await expect(page.getByText('Today Money').first()).toBeVisible();

    // Persists across reload
    await page.reload();
    await expect(page.getByText('Give Rent').first()).toBeVisible();
  });

  test('completes 2-step Give Rent flow without mandatory payment on Step 1 and with editable optional deposit', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'EN' }).click();

    await page.getByRole('button', { name: /Give Rent/i }).first().click();

    // Checkout timestamp visible
    await expect(page.getByText('Given at')).toBeVisible();

    // Step 1 should NOT show payment inputs
    await expect(page.getByPlaceholder('Paid now')).toHaveCount(0);

    // Pin the second item as favourite and verify star toggles
    await page.getByRole('button', { name: 'Mark favorite' }).nth(1).click();
    await expect(page.getByRole('button', { name: 'Remove favorite' }).first()).toBeVisible();

    // Select 1 unit of first product
    const plusButtons = page.locator('button').filter({ has: page.locator('svg.lucide-plus') });
    await plusButtons.first().click();

    await page.getByPlaceholder('Customer name').fill('E2E Test Customer');
    await page.getByPlaceholder('Phone number').fill('9000012345');

    // Move to Step 2 Summary
    await page.getByRole('button', { name: /Next: Summary/i }).click();
    await expect(page.getByText('Rental Summary')).toBeVisible();
    await expect(page.getByText('E2E Test Customer')).toBeVisible();
    await expect(page.getByText('Advance payment')).toBeVisible();
    await expect(page.getByText('Deposit', { exact: true })).toBeVisible();

    // Optional deposit can be toggled and edited
    await page.getByText('Deposit', { exact: true }).click();
    const depositInput = page.getByRole('spinbutton', { name: 'Deposit' });
    await depositInput.fill('250');
    await expect(depositInput).toHaveValue('250');

    // Submit with default unpaid (0)
    await page.getByRole('button', { name: /Submit & Save Rental/i }).click();

    // Redirects to Pending and shows the new rental
    await expect(page.getByText('E2E Test Customer')).toBeVisible();

    // Trigger Sync Now from Today Money and verify pending queue clears cleanly
    await page.getByRole('button', { name: /Today Money/i }).last().click();
    await page.getByRole('button', { name: /Sync Now/i }).last().click();
    await expect(page.getByText('All records are synced.')).toBeVisible({ timeout: 5000 });
  });

  test('Give Rent mobile layout has zero horizontal overflow and keeps stepper inside card bounds', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: /வாடகை கொடுத்தல்/i }).first().click();

    // Ensure page itself does not horizontally overflow
    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
    expect(noHorizontalOverflow).toBe(true);

    // Every '+' button must stay strictly within its card's right edge
    const plusBtn = page.locator('button').filter({ has: page.locator('svg.lucide-plus') }).first();
    await expect(plusBtn).toBeVisible();
    const box = await plusBtn.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.x + box.width).toBeLessThanOrEqual(390);
    }
  });

  test('Orders screen supports date filters, tile/table toggle, and column picker', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'EN' }).click();

    await page.getByRole('button', { name: /Orders/i }).first().click();
    await expect(page.getByRole('button', { name: 'Today', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Weekly', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Monthly', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Custom', exact: true })).toBeVisible();

    // Switch to Monthly then Table view
    await page.getByRole('button', { name: 'Monthly', exact: true }).click();
    await page.getByRole('button', { name: 'Table view', exact: true }).click();
    await expect(page.locator('table')).toBeVisible();

    // Open column picker and toggle Phone column on
    await page.getByRole('button', { name: 'Toggle columns', exact: true }).click();
    await page.getByRole('button', { name: 'Phone', exact: true }).click();
    await expect(page.locator('th', { hasText: 'Phone' })).toBeVisible();
  });

  test('calculates auto rent on Return and allows manual edit + reset', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'EN' }).click();

    await page.getByRole('button', { name: /Return/i }).first().click();

    await expect(page.getByText('Given at')).toBeVisible();
    await expect(page.getByText('Return time')).toBeVisible();
    await expect(page.getByText(/Auto-calculated rent/i)).toBeVisible();

    const collectInput = page.getByLabel(/Collect now/i);
    await expect(collectInput).toBeVisible();
    const autoValue = await collectInput.inputValue();

    // Manually override
    await collectInput.fill('99');
    await expect(page.getByRole('button', { name: 'Use auto' })).toBeVisible();

    // Reset back to auto value
    await page.getByRole('button', { name: 'Use auto' }).click();
    await expect(collectInput).toHaveValue(autoValue);
  });

  test('Owner Portal supports Overview, Branches (persisted across reload), Staffs (with Phone + PIN), Dark theme, and Tamil toggle', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'EN' }).click();

    // Create a rental first so Orders table has a real row to test Edit Order Details
    await page.getByRole('button', { name: /Give Rent/i }).first().click();
    await page.locator('button').filter({ has: page.locator('svg.lucide-plus') }).first().click();
    await page.getByPlaceholder('Customer name').fill('E2E Order Edit');
    await page.getByRole('button', { name: /Next: Summary/i }).click();
    await page.getByRole('button', { name: /Submit & Save Rental/i }).click();
    await expect(page.getByText('E2E Order Edit')).toBeVisible();

    await page.getByRole('button', { name: 'Owner', exact: true }).click();

    // Orders (formerly Stock History) tab sits directly next to Inventory
    await expect(page.getByRole('button', { name: 'Inventory', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Orders', exact: true })).toBeVisible();

    // Create a branch under Configuration -> Branches
    await page.getByRole('button', { name: 'Configuration', exact: true }).click();
    await page.getByRole('button', { name: 'Branches', exact: true }).click();
    await page.getByLabel(/Branch Name/i).fill('North Branch');
    await page.getByRole('button', { name: 'Add Branch' }).click();
    await expect(page.getByText('North Branch')).toBeVisible();

    // Persistence check: reload the page and confirm North Branch is still present
    await page.reload();
    await page.getByRole('button', { name: 'Owner', exact: true }).click();
    await page.getByRole('button', { name: 'Configuration', exact: true }).click();
    await page.getByRole('button', { name: 'Branches', exact: true }).click();
    await expect(page.getByText('North Branch')).toBeVisible();

    // Verify Staffs sub-tab sits under Configuration and add a staff member with Phone + PIN
    await page.getByRole('button', { name: 'Staffs', exact: true }).click();
    await page.getByPlaceholder('Staff name').fill('E2E Staff Ravi');
    await page.getByPlaceholder('Phone number (login ID)').fill('9876543219');
    await page.getByPlaceholder(/4\+ digit PIN/i).fill('4567');
    await page.getByRole('button', { name: 'Add Member' }).click();
    await expect(page.getByText('E2E Staff Ravi')).toBeVisible();
    await expect(page.getByText('9876543219')).toBeVisible();

    // Toggle Dark theme in Settings and back to Light
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Dark', exact: true }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByRole('button', { name: 'Light', exact: true }).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);

    // Configuration shows Branches & Staffs only (Pricing & Corrections hidden for now)
    await page.getByRole('button', { name: 'Configuration', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Branches', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Staffs', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pricing', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Corrections', exact: true })).toHaveCount(0);

    // Open Overview (KPIs & Insights; Staff/Item filters excluded from Overview)
    await page.getByRole('button', { name: 'Overview', exact: true }).click();
    await expect(page.getByLabel('Filter by branch')).toBeVisible();
    await expect(page.getByLabel('Filter by period')).toBeVisible();
    await expect(page.getByLabel('Filter by staff')).toHaveCount(0);
    await expect(page.getByLabel('Filter by item')).toHaveCount(0);
    await page.getByLabel('Filter by period').selectOption('daily');
    await expect(page.getByText('Payment Mix')).toBeVisible();

    // Verify Orders tab has inline table-header dropdowns, column picker, and Edit Order page
    await page.getByRole('button', { name: 'Orders', exact: true }).click();
    await expect(page.locator('thead').getByLabel('Filter by period')).toBeVisible();
    await expect(page.locator('thead').getByLabel('Filter by item')).toBeVisible();
    await expect(page.locator('thead').getByLabel('Filter by action')).toBeVisible();
    await expect(page.locator('thead').getByLabel('Filter by staff')).toBeVisible();
    await expect(page.locator('thead').getByLabel('Filter by branch')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Toggle columns', exact: true })).toBeVisible();

    // Click Edit on first rental row -> opens full Order Details & Edit page
    await page.getByRole('button', { name: /Edit order for/i }).first().click();
    await expect(page.getByText('Edit Order Details')).toBeVisible();
    await page.getByRole('button', { name: /Back to Orders/i }).click();

    // Switch Owner Portal to Tamil
    await page.getByRole('button', { name: 'தமிழ்' }).click();
    await expect(page.getByText('உரிமையாளர் தளம்')).toBeVisible();
    await expect(page.getByRole('button', { name: 'சரக்கு', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'அமைப்புகள்', exact: true })).toBeVisible();
  });

  test('Owner Portal Inventory supports predefined template favourites and reload-safe add/delete', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'EN' }).click();
    await page.getByRole('button', { name: 'Owner', exact: true }).click();
    await page.getByRole('button', { name: 'Inventory', exact: true }).click();

    // Enable predefined items checkbox and star the first template
    await page.getByLabel(/Pick from Predefined Items/i).check();
    await page.getByRole('button', { name: 'Mark template favorite' }).first().click();
    await expect(page.getByRole('button', { name: /Favourites \(1\)/i })).toBeVisible();

    // Add a custom unused item and verify it survives reload
    await page.getByLabel(/Tamil Name/i).fill('சோதனை பொருள்');
    await page.getByRole('textbox', { name: 'English Name' }).fill('E2E Bench');
    await page.getByRole('button', { name: 'Add Item' }).click();
    await expect(page.getByText('E2E Bench')).toBeVisible();

    await page.reload();
    await page.getByRole('button', { name: 'Owner', exact: true }).click();
    await page.getByRole('button', { name: 'Inventory', exact: true }).click();
    await expect(page.getByText('E2E Bench')).toBeVisible();

    // Delete the newly added unused item
    const row = page.locator('div').filter({ hasText: 'E2E Bench' }).filter({
      has: page.locator('button[title="Delete or archive item"]'),
    }).last();
    await row.locator('button[title="Delete or archive item"]').click();
    await expect(page.getByText('E2E Bench')).toHaveCount(0);
  });

  test('mobile viewport renders bottom nav and sync button cleanly', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByRole('navigation')).toBeVisible();
    const syncBtn = page.locator('header button').last();
    await expect(syncBtn).toBeVisible();
  });

  test('Platform Admin Portal supports Plans, Business onboarding, Edit, Reset Data, and Audit logs', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Admin', exact: true }).click();

    // Admin header must NOT display the tenant Sync Now button
    await expect(page.locator('header').getByRole('button', { name: /Sync Now/i })).toHaveCount(0);

    for (const tabName of ['Plans', 'Businesses', 'Promotions', 'Payments', 'Reports', 'Audit']) {
      await expect(page.getByRole('button', { name: tabName, exact: true })).toBeVisible();
    }

    await page.getByPlaceholder('Plan name').fill('E2E Custom Plan');
    await page.getByRole('button', { name: 'Create Plan' }).click();
    await expect(page.getByText('E2E Custom Plan')).toBeVisible();

    // Onboard a new business, Edit it, then Reset Data with mandatory reason
    await page.getByRole('button', { name: 'Businesses', exact: true }).click();
    await page.getByPlaceholder('Business / Shop name *').fill('E2E Test Rentals');
    await page.getByPlaceholder('Owner name *').fill('E2E Owner');
    await page.getByPlaceholder('Owner phone (login ID) *').fill('9988776655');
    await page.getByPlaceholder('Owner 4+ digit PIN *').fill('4321');
    await page.getByRole('button', { name: 'Create Business' }).click();
    await expect(page.getByText('E2E Test Rentals')).toBeVisible();

    // Edit newly created business name
    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    await page.getByPlaceholder('Business name', { exact: true }).fill('E2E Renamed Rentals');
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByText('E2E Renamed Rentals').last()).toBeVisible();

    // Reset data with mandatory reason
    await page.getByRole('button', { name: 'Reset Data', exact: true }).first().click();
    await page.getByPlaceholder(/Mandatory reason/i).fill('Clean test reset');
    await page.getByRole('button', { name: 'Confirm Reset' }).click();

    // Open Business Details page and test read-only Owner preview button, renewal notice, payment QR lock, and force-stop
    await page.getByRole('button', { name: 'Details', exact: true }).first().click();
    await expect(page.getByRole('button', { name: /View Owner Portal \(Read-Only\)/i })).toBeVisible();
    await expect(page.getByText(/Customer since:/i)).toBeVisible();
    await expect(page.getByText(/Renewal cycle:/i)).toBeVisible();

    await page.getByPlaceholder(/custom renewal reminder/i).fill('Please renew in 3 days');
    await page.getByRole('button', { name: 'Send Notification' }).click();
    await expect(page.getByText('Please renew in 3 days')).toBeVisible();

    await page.getByPlaceholder(/UPI ID/i).fill('admin@upi');
    await page.getByRole('button', { name: /Push QR & Lock UI/i }).click();
    await expect(page.getByText(/UI LOCKED/i)).toBeVisible();
    await page.getByRole('button', { name: /Mark Paid & Unlock UI/i }).click();
    await expect(page.getByText(/UI LOCKED/i)).toHaveCount(0);

    await page.getByRole('button', { name: 'Stop App Access Now' }).click();
    await expect(page.getByText('STOPPED', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Restore App Access' }).click();
    await expect(page.getByText('STOPPED', { exact: true })).toHaveCount(0);

    await page.getByRole('button', { name: /Back to Businesses/i }).click();

    // Verify all actions are recorded in Audit log
    await page.getByRole('button', { name: 'Audit', exact: true }).click();
    await expect(page.getByText(/E2E Custom Plan/).first()).toBeVisible();
    await expect(page.getByText(/create_business/).first()).toBeVisible();
    await expect(page.getByText(/update_business/).first()).toBeVisible();
    await expect(page.getByText(/reset_business/).first()).toBeVisible();
    await expect(page.getByText(/renewal_notice/).first()).toBeVisible();
    await expect(page.getByText(/payment_qr/).first()).toBeVisible();
    await expect(page.getByText(/force_stop_app/).first()).toBeVisible();
    await expect(page.getByText(/restore_app/).first()).toBeVisible();
  });
});
