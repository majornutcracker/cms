import { describe, expect, it } from "vitest";
import { guard } from "./api.ts";
import { rejectCrossOrigin } from "./origin.ts";

const EDITOR_URL = "https://cms.test/api/documentos/general/publicar";
const request = (
  method: string,
  headers: Record<string, string>,
  url = EDITOR_URL,
) => new Request(url, { method, headers });
const JSON_ = { "Content-Type": "application/json" };
const status = (r: Response | null) => r?.status ?? null;

describe("origin of the requests that write", () => {
  it("reading requires nothing", () => {
    expect(rejectCrossOrigin(request("GET", {}))).toBeNull();
    expect(
      rejectCrossOrigin(request("GET", { "Sec-Fetch-Site": "cross-site" })),
    ).toBeNull();
  });

  it("the editor itself can write", () => {
    expect(
      rejectCrossOrigin(
        request("POST", { "Sec-Fetch-Site": "same-origin", ...JSON_ }),
      ),
    ).toBeNull();
    expect(
      rejectCrossOrigin(request("DELETE", { "Sec-Fetch-Site": "same-origin" })),
    ).toBeNull();
  });

  it.each(["cross-site", "same-site", "none"])(
    "with Sec-Fetch-Site: %s, 403 whatever Origin says",
    (site) => {
      for (const method of ["POST", "PUT", "DELETE"])
        expect(
          status(
            rejectCrossOrigin(
              request(method, {
                "Sec-Fetch-Site": site,
                Origin: "https://cms.test",
                ...JSON_,
              }),
            ),
          ),
        ).toBe(403);
    },
  );

  it("without Sec-Fetch-Site Origin decides, and without either it does not pass", () => {
    expect(
      rejectCrossOrigin(
        request("POST", { Origin: "https://cms.test", ...JSON_ }),
      ),
    ).toBeNull();
    for (const origin of ["https://example.com", "null", "http://cms.test"])
      expect(
        status(
          rejectCrossOrigin(request("POST", { Origin: origin, ...JSON_ })),
        ),
      ).toBe(403);
    expect(status(rejectCrossOrigin(request("POST", JSON_)))).toBe(403);
  });

  it("the body has to be JSON", () => {
    const own = { "Sec-Fetch-Site": "same-origin" };
    for (const type of [
      "text/plain",
      "application/x-www-form-urlencoded",
      "application/json-patch",
      "text/plain; application/json",
    ])
      expect(
        status(
          rejectCrossOrigin(request("POST", { ...own, "Content-Type": type })),
        ),
      ).toBe(415);
    expect(status(rejectCrossOrigin(request("PUT", own)))).toBe(415);
    expect(
      rejectCrossOrigin(
        request("POST", {
          ...own,
          "Content-Type": "application/json; charset=utf-8",
        }),
      ),
    ).toBeNull();
  });
});

describe("guard", () => {
  const identity = (email: string | null) => ({ whoIs: async () => email });

  it("without a user, 401 before looking at the origin", async () => {
    const r = await guard(
      request("POST", { "Sec-Fetch-Site": "cross-site", ...JSON_ }),
      identity(null),
    );
    expect(status(r as Response)).toBe(401);
  });

  it("with a user, the origin decides", async () => {
    const own = { "Sec-Fetch-Site": "same-origin", ...JSON_ };
    expect(await guard(request("POST", own), identity("ana@test"))).toBe(
      "ana@test",
    );
    const r = await guard(
      request("POST", { "Sec-Fetch-Site": "cross-site", ...JSON_ }),
      identity("ana@test"),
    );
    expect(status(r as Response)).toBe(403);
  });
});
