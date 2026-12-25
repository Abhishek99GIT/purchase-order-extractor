import { existsSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type Harness, pagePhoto, resetDb, startApp } from "./harness.js";

let h: Harness;
const uploads = () => process.env.UPLOADS_DIR!;

beforeAll(async () => {
  h = await startApp();
});
afterAll(() => h.close());
beforeEach(() => resetDb(h.prisma));

async function createPo(label = "test") {
  const res = await h.http.post("/api/pos").send({ label }).expect(201);
  return res.body.id as string;
}

async function upload(poId: string, file: Buffer, name: string) {
  return h.http.post(`/api/pos/${poId}/pages`).attach("files", file, name).expect(201);
}

describe("pages", () => {
  it("uploads, reorders and deletes pages, keeping files and rows in step", async () => {
    const po = await createPo();
    const a = (await upload(po, await pagePhoto(1), "a.jpg")).body;
    const b = (await upload(po, await pagePhoto(2), "b.jpg")).body;
    expect(a.errors).toEqual([]);
    expect(b.added).toHaveLength(1);

    const pages = await h.prisma.page.findMany({ where: { poId: po }, orderBy: { pageIndex: "asc" } });
    expect(pages.map((p) => p.originalName)).toEqual(["a.jpg", "b.jpg"]);
    for (const p of pages) {
      for (const key of [p.fileKey, p.originalKey, p.thumbKey!]) expect(existsSync(path.join(uploads(), key))).toBe(true);
    }

    // Thumbnails are small JPEGs made at upload.
    const thumb = await h.http.get(`/api/pages/${pages[0]!.id}/image?variant=thumb`).expect(200);
    expect(thumb.headers["content-type"]).toBe("image/jpeg");
    expect(thumb.body.length).toBeLessThan(30_000);

    await h.http.put(`/api/pos/${po}/pages/order`).send({ pageIds: [pages[1]!.id, pages[0]!.id] }).expect(204);
    const reordered = await h.prisma.page.findMany({ where: { poId: po }, orderBy: { pageIndex: "asc" } });
    expect(reordered.map((p) => p.originalName)).toEqual(["b.jpg", "a.jpg"]);

    await h.http.delete(`/api/pages/${pages[1]!.id}`).expect(204);
    const left = await h.prisma.page.findMany({ where: { poId: po } });
    expect(left.map((p) => [p.originalName, p.pageIndex])).toEqual([["a.jpg", 0]]);
    for (const key of [pages[1]!.fileKey, pages[1]!.originalKey, pages[1]!.thumbKey!]) {
      expect(existsSync(path.join(uploads(), key))).toBe(false);
    }
  });

  it("warns about a photo uploaded twice and refuses files that are not images", async () => {
    const po = await createPo();
    const photo = await pagePhoto(3);
    await upload(po, photo, "first.jpg");
    const again = await upload(po, photo, "again.jpg");
    expect(again.body.warnings[0].message).toMatch(/already uploaded/);

    const bad = await upload(po, Buffer.from("not an image"), "notes.jpg");
    expect(bad.body.added).toEqual([]);
    expect(bad.body.errors[0].message).toMatch(/Not a supported image/);
  });

  it("rejects a page order that does not list every page exactly once", async () => {
    const po = await createPo();
    const { added } = (await upload(po, await pagePhoto(4), "a.jpg")).body;
    await h.http.put(`/api/pos/${po}/pages/order`).send({ pageIds: [added[0], added[0]] }).expect(400);
  });
});

describe("purchase orders", () => {
  it("deletes a PO with its rows and files", async () => {
    const po = await createPo();
    await upload(po, await pagePhoto(5), "a.jpg");
    const page = await h.prisma.page.findFirstOrThrow({ where: { poId: po } });
    await h.http.delete(`/api/pos/${po}`).expect(204);
    await h.http.get(`/api/pos/${po}`).expect(404);
    expect(await h.prisma.page.count()).toBe(0);
    expect(existsSync(path.join(uploads(), page.fileKey))).toBe(false);
    expect(existsSync(path.join(uploads(), page.thumbKey!))).toBe(false);
  });

  it("answers 400 for an id that cannot be a PO and 404 for one that does not exist", async () => {
    await h.http.get("/api/pos/not-a-real-id").expect(400);
    await h.http.get("/api/pos/00000000-0000-4000-8000-000000000000").expect(404);
  });

  it("sorts the whole list on the server, empty values last", async () => {
    const rows = [
      { poNumber: "A-1", headerAmount: "500", vendorName: "Zeta" },
      { poNumber: "B-2", headerAmount: "150000", vendorName: "Alpha" },
      { poNumber: "C-3", headerAmount: null, vendorName: null },
    ];
    for (const r of rows) await h.prisma.purchaseOrder.create({ data: { ...r, status: "APPROVED", approvedAt: new Date() } });
    const order = async (q: string) =>
      ((await h.http.get(`/api/pos?status=APPROVED&${q}`).expect(200)).body.items as { poNumber: string }[]).map((p) => p.poNumber);

    expect(await order("sort=total&dir=asc")).toEqual(["A-1", "B-2", "C-3"]);
    expect(await order("sort=total&dir=desc")).toEqual(["B-2", "A-1", "C-3"]);
    expect(await order("sort=vendorName&dir=asc")).toEqual(["B-2", "A-1", "C-3"]);
    expect(await order("sort=poNumber&dir=desc")).toEqual(["C-3", "B-2", "A-1"]);
    expect(await order("sort=total&dir=asc&page=2&pageSize=1")).toEqual(["B-2"]);
    await h.http.get("/api/pos?sort=bogus").expect(400);
  });
});
