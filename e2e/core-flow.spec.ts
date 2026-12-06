import { expect, test } from '@playwright/test';

test.describe('Connectly two-user core workflow', () => {
  test('registers two users, connects them as contacts, initiates a call, receives incoming prompt, and records history', async ({
    browser,
  }) => {
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    const suffix = Date.now();
    const emailA = `alice.${suffix}@example.com`;
    const emailB = `bob.${suffix}@example.com`;
    const password = 'Password123';

    // 1. Register User A
    await pageA.goto('/register');
    await pageA.getByLabel('Display name').fill('Alice Playwright');
    await pageA.getByLabel('Email address').fill(emailA);
    await pageA.getByLabel('Password', { exact: true }).fill(password);
    await pageA.getByLabel('Confirm password').fill(password);
    await pageA.getByRole('button', { name: 'Create account' }).click();
    await expect(pageA.getByRole('heading', { name: /Welcome back, Alice Playwright/i })).toBeVisible();

    // 2. Register User B
    await pageB.goto('/register');
    await pageB.getByLabel('Display name').fill('Bob Playwright');
    await pageB.getByLabel('Email address').fill(emailB);
    await pageB.getByLabel('Password', { exact: true }).fill(password);
    await pageB.getByLabel('Confirm password').fill(password);
    await pageB.getByRole('button', { name: 'Create account' }).click();
    await expect(pageB.getByRole('heading', { name: /Welcome back, Bob Playwright/i })).toBeVisible();

    // 3. User A searches for User B and sends contact request
    await pageA.getByRole('link', { name: /Contacts/i }).first().click();
    await pageA.getByPlaceholder(/Search by display name/i).fill('Bob Playwright');
    await expect(pageA.getByText('Bob Playwright', { exact: true }).first()).toBeVisible();
    await pageA.getByRole('button', { name: /Add contact/i }).click();
    await expect(pageA.getByText(/Request sent/i)).toBeVisible();

    // 4. User B accepts the incoming request
    await pageB.getByRole('link', { name: /Contacts/i }).first().click();
    await pageB.getByRole('tab', { name: /Requests/i }).click();
    await expect(pageB.getByText('Alice Playwright', { exact: true }).first()).toBeVisible();
    await pageB.getByRole('button', { name: /^Accept$/i }).click();

    // 5. Verify both see each other in Contacts and User A initiates an audio call
    await pageA.getByRole('tab', { name: /Contacts/i }).click();
    await expect(pageA.getByText('Bob Playwright', { exact: true }).first()).toBeVisible();
    await pageA.getByRole('button', { name: /Audio call Bob Playwright/i }).click();

    // 6. User B sees Incoming Call modal and accepts
    await expect(pageB.getByRole('dialog')).toBeVisible();
    await expect(pageB.getByText(/Incoming audio call/i)).toBeVisible();
    await pageB.getByRole('button', { name: /Accept/i }).click();

    // 7. Both navigate to call room (honest LiveKit unconfigured view when no credentials)
    await expect(pageA).toHaveURL(/\/call\//);
    await expect(pageB).toHaveURL(/\/call\//);
    await expect(pageB.getByRole('button', { name: /Leave call/i })).toBeVisible();

    await pageB.getByRole('button', { name: /Leave call/i }).click();
    await expect(pageB).toHaveURL('/');

    // 8. Verify call history records the call
    await pageB.getByRole('link', { name: /Calls/i }).first().click();
    await expect(pageB.getByText('Alice Playwright', { exact: true }).first()).toBeVisible();

    await contextA.close();
    await contextB.close();
  });
});
