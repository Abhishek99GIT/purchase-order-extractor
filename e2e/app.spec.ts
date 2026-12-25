import { expect, type Page, test } from "@playwright/test";
import { SEED, SEED_LABEL } from "./global-setup";

/** PO numbers in the list, top to bottom (AG Grid places rows by row-index, not DOM order). */
async function listedPoNumbers(page: Page): Promise<string[]> {
  return page.locator(".ag-cell[col-id=poNumber]").evaluateAll((cells) =>
    cells
      .map((c) => [Number(c.closest(".ag-row")?.getAttribute("row-index")), (c as HTMLElement).innerText] as const)
      .sort((a, b) => a[0] - b[0])
      .map(([, text]) => text),
  );
}

const seedList = `/?q=${SEED_LABEL}`;

test("going Back from a PO shows the list again, not an endless 'Loading'", async ({ page }) => {
  await page.goto(seedList);
  await expect.poll(() => listedPoNumbers(page)).toHaveLength(3);
  for (let i = 0; i < 3; i++) {
    await page.getByRole("gridcell", { name: "E2E-A100" }).click();
    await expect(page).toHaveURL(/\/pos\//);
    await expect(page.getByText("PO E2E-A100")).toBeVisible();
    await page.goBack();
    await expect.poll(() => listedPoNumbers(page)).toHaveLength(3);
    await expect(page.locator(".ag-overlay-loading-wrapper")).toHaveCount(0);
  }
});

test("sorting a column sorts every PO on the server", async ({ page }) => {
  await page.goto(seedList);
  await expect.poll(() => listedPoNumbers(page)).toHaveLength(3);
  const total = page.getByRole("columnheader", { name: "Total" });

  await total.click();
  await expect(page).toHaveURL(/sort=total&dir=asc/);
  await expect.poll(() => listedPoNumbers(page)).toEqual(["E2E-A100", "E2E-B200", "E2E-C300"]);

  await total.click();
  await expect(page).toHaveURL(/sort=total&dir=desc/);
  await expect.poll(() => listedPoNumbers(page)).toEqual(["E2E-B200", "E2E-A100", "E2E-C300"]);
});

test("adding a PO: upload photos, delete a page, discard the PO", async ({ page, request }) => {
  await page.goto("/pos/new");
  await page.getByLabel("Label (optional)").fill("E2E-draft");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/pos\/[0-9a-f-]{36}$/);
  const poId = page.url().split("/").pop()!;

  await page.locator("input[type=file]:not([capture])").setInputFiles(["e2e/fixtures/page-1.jpg", "e2e/fixtures/page-2.jpg"]);
  await expect(page.getByText("Pages (2)")).toBeVisible();

  await page.getByRole("button", { name: "delete page" }).last().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Delete page 2?");
  await dialog.getByRole("button", { name: "Delete page" }).click();
  await expect(page.getByText("Pages (1)")).toBeVisible();

  await page.getByRole("button", { name: "Discard" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard PO" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect((await request.get(`/api/pos/${poId}`)).status()).toBe(404);
});

test("a link to a PO that does not exist opens the list", async ({ page }) => {
  await page.goto("/pos/00000000-0000-4000-8000-000000000000");
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/pos/not-a-real-id");
  await expect(page).toHaveURL(/\/$/);
});

test("an amount with a typo is refused, and leaving asks about unsaved changes", async ({ page, request }) => {
  await page.goto(`/pos/${SEED.a}`);
  const subTotal = page.getByLabel("Sub-total", { exact: true });
  await subTotal.fill("2O000");
  await expect(page.getByText("Enter a number, e.g. 20000.00")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save & approve" })).toBeDisabled();

  await page.getByRole("button", { name: "All POs" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard changes" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect((await (await request.get(`/api/pos/${SEED.a}`)).json()).subTotal).toBe("500");
});

test("a lost connection shows a message that clears by itself", async ({ page }) => {
  await page.goto(seedList);
  await expect.poll(() => listedPoNumbers(page)).toHaveLength(3);
  await page.route("**/api/**", (route) => route.abort());
  await page.reload();
  const banner = page.getByText("Can't connect to the app. On a phone");
  await expect(banner).toBeVisible({ timeout: 20_000 });
  await page.unroute("**/api/**");
  await expect(banner).toBeHidden({ timeout: 20_000 });
  await expect.poll(() => listedPoNumbers(page), { timeout: 20_000 }).toHaveLength(3);
});
