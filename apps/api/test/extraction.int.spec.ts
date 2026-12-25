import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { BadOutputError, ProviderError, QuotaExhaustedError } from "../src/modules/extraction/providers/extraction-provider.interface.js";
import { goodExtraction, type Harness, pagePhoto, resetDb, startApp, waitForStatus } from "./harness.js";

let h: Harness;

beforeAll(async () => {
  h = await startApp();
});
afterAll(() => h.close());
beforeEach(() => resetDb(h.prisma));

/** A PO with one page, sent to be read. */
async function readPo() {
  const id = (await h.http.post("/api/pos").send({}).expect(201)).body.id as string;
  await h.http.post(`/api/pos/${id}/pages`).attach("files", await pagePhoto(Date.now() % 1000), "p.jpg").expect(201);
  await h.http.post(`/api/pos/${id}/extract`).expect(202);
  return id;
}

describe("reading, checking and approving a PO", () => {
  it("reads the PO in the background, then saves and approves the checked data", async () => {
    h.ai.returns(goodExtraction());
    const id = await readPo();
    const po = await waitForStatus(h, id, ["NEEDS_REVIEW"]);
    expect(po.poNumber).toBe("4500011111");
    expect(po.year).toBe(2026);
    expect(po.subTotal).toBe("10000");
    expect(po.reviewReasons).toEqual([]);
    expect(po.lineItems.map((l: { unitPrice: string; lineTotal: string }) => [l.unitPrice, l.lineTotal])).toEqual([["5000", "10000"]]);

    // Not listed until approved.
    expect((await h.http.get("/api/pos?status=APPROVED").expect(200)).body.total).toBe(0);

    const approved = await h.http
      .patch(`/api/pos/${id}`)
      .send({ vendorName: "Sample Supplies Ltd", approve: true })
      .expect(200);
    expect(approved.body.status).toBe("APPROVED");
    expect(approved.body.vendorName).toBe("Sample Supplies Ltd");
    expect((await h.http.get("/api/pos?status=APPROVED").expect(200)).body.total).toBe(1);

    const csv = await h.http.get("/api/export/csv").expect(200);
    expect(csv.text).toContain("4500011111");
    expect(csv.text).toContain("Sample Supplies Ltd");
  });

  it("flags totals that do not add up", async () => {
    h.ai.returns(goodExtraction({ subTotal: "20000.00", subTotalPrinted: "20,000.00" }));
    const po = await waitForStatus(h, await readPo(), ["NEEDS_REVIEW"]);
    expect(po.needsReview).toBe(true);
    expect(po.reviewReasons.join(" ")).toMatch(/Line totals sum to 10000.00, but sub-total is 20000.00/);
  });

  it("refuses an amount with a typo instead of saving a different number", async () => {
    h.ai.returns(goodExtraction());
    const id = await readPo();
    await waitForStatus(h, id, ["NEEDS_REVIEW"]);
    const res = await h.http.patch(`/api/pos/${id}`).send({ subTotal: "2O000", approve: true }).expect(400);
    expect(JSON.stringify(res.body)).toMatch(/Not a number/);
    expect((await h.http.get(`/api/pos/${id}`)).body.subTotal).toBe("10000");
  });

  it("will not edit a PO that is being read", async () => {
    // Hold the reading until the checks are done (there is one worker: it must be let go after).
    let finish!: () => void;
    const held = new Promise<void>((r) => (finish = r));
    h.ai.next = async () => {
      await held;
      return { extraction: goodExtraction(), model: "fake", raw: "{}" };
    };
    const id = await readPo();
    await waitForStatus(h, id, ["PROCESSING"]);
    await h.http.patch(`/api/pos/${id}`).send({ poNumber: "X", approve: true }).expect(409);
    await h.http.delete(`/api/pos/${id}`).expect(409);
    finish();
    await waitForStatus(h, id, ["NEEDS_REVIEW"]);
  });
});

describe("when reading fails", () => {
  it("a refused request fails at once with a setup problem", async () => {
    h.ai.next = () => Promise.reject(new ProviderError("API key not valid", 400));
    const po = await waitForStatus(h, await readPo(), ["FAILED"]);
    expect(po.failureKind).toBe("SERVICE");
  });

  it("output that is not a PO fails as unreadable once the attempts are used up", async () => {
    h.ai.next = () => Promise.reject(new BadOutputError("not JSON"));
    const po = await waitForStatus(h, await readPo(), ["FAILED"]);
    expect(po.failureKind).toBe("UNREADABLE");
  });

  // Last: a quota error pauses the whole worker until the next day.
  it("a used-up daily quota waits instead of failing, and pauses all reading", async () => {
    h.ai.next = () => Promise.reject(new QuotaExhaustedError("per day quota exceeded"));
    const po = await waitForStatus(h, await readPo(), ["WAITING_QUOTA"]);
    expect(po.attempts).toBe(0); // a quota wait does not use up an attempt
    const status = (await h.http.get("/api/status").expect(200)).body;
    expect(status.worker.pauseKind).toBe("quota");
  });
});
