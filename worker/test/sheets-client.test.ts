import { describe, expect, it } from "vitest";
import { GoogleSheetsClient } from "../src/sheets.ts";

describe("GoogleSheetsClient", () => {
  it("never calls fetch with the client as `this` (Workers throws Illegal invocation)", async () => {
    const realFetch = globalThis.fetch;
    const calls: string[] = [];
    // Mimic the Workers runtime: fetch must not be called with a foreign receiver.
    globalThis.fetch = function (this: unknown, input: RequestInfo | URL) {
      if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation");
      calls.push(String(input));
      return Promise.resolve(new Response(JSON.stringify({ sheets: [{ properties: { sheetId: 1, title: "Inventory" } }] }), { status: 200 }));
    } as typeof fetch;
    try {
      const client = new GoogleSheetsClient("sheet-id", async () => "token");
      const sheets = await client.listSheets();
      expect(sheets.map((s) => s.title)).toEqual(["Inventory"]);
      expect(calls[0]).toContain("/spreadsheets/sheet-id");
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("writes values with RAW input", async () => {
    let url = "";
    let body = "";
    const client = new GoogleSheetsClient("sheet-id", async () => "token", async (input, init) => {
      url = String(input);
      body = String(init?.body);
      return new Response("{}", { status: 200 });
    });
    await client.append("'Activity'!A1", [["=1+1"]]);
    expect(url).toContain("valueInputOption=RAW");
    expect(body).toContain("=1+1");
  });
});
