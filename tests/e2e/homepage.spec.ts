import { test, expect } from "@playwright/test";

test.describe("Homepage", () => {
  test("renders hero section and generate form", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByLabel("Article address")).toBeVisible();
    await expect(page.getByRole("button", { name: "Generate Quiz" })).toBeVisible();
  });

  test("shows validation when generating without URL", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("button", { name: "Generate Quiz" }).click();
    await expect(page.getByText("Please enter a WordPress URL", { exact: true })).toBeVisible();
  });

  test("navigates to login page", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/auth\/login/);
  });

  test("links to the privacy page", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("link", { name: "Privacy" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
  });
});

test.describe("Auth Pages", () => {
  test("login page renders form", async ({ page }) => {
    await page.goto("/auth/login");

    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
  });

  test("signup page renders form", async ({ page }) => {
    await page.goto("/auth/signup");

    await expect(page.getByLabel("Email")).toBeVisible();
  });

  test("recover page asks for the recovery code", async ({ page }) => {
    await page.goto("/auth/recover");

    await expect(page.getByLabel("Recovery code")).toBeVisible();
  });
});

test.describe("404 Page", () => {
  test("shows not found for invalid routes", async ({ page }) => {
    await page.goto("/this-does-not-exist");

    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  });
});
