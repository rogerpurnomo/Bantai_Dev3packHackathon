import * as fs from "fs";
import * as path from "path";
import { describe, expect, it } from "vitest";
import { mapProgramError } from "../src/chain/anchorErrors";
import { programs, MOCK_SWAP_ID, PAYMENT_ID } from "./fakes";

const FIXTURES = path.join(__dirname, "fixtures");
type Fixture = { case: string; expected: { code: string; programId: string }; logs: string[] };
const fixtures: Fixture[] = fs
  .readdirSync(FIXTURES)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(fs.readFileSync(path.join(FIXTURES, f), "utf8")));

describe("mapProgramError on real captured logs", () => {
  it("has the required fixtures", () => {
    const names = fixtures.map((f) => f.case);
    expect(names).toContain("max-input-exceeded");
    expect(names).toContain("invoice-expired");
  });

  it.each(fixtures.map((f) => [f.case, f] as const))("%s", (_name, f) => {
    const m = mapProgramError(f.logs, programs.errorTables);
    expect(m).toMatchObject({ code: f.expected.code, programId: f.expected.programId });
    expect(m!.message.length).toBeGreaterThan(0);
  });

  it("MaxInputExceeded inside the CPI is attributed to mock-swap", () => {
    const f = fixtures.find((x) => x.case === "max-input-exceeded")!;
    expect(mapProgramError(f.logs, programs.errorTables)).toMatchObject({
      code: "MaxInputExceeded",
      programId: MOCK_SWAP_ID.toBase58(),
    });
  });

  it("InvoiceExpired at depth 1 is attributed to payment-program", () => {
    const f = fixtures.find((x) => x.case === "invoice-expired")!;
    expect(mapProgramError(f.logs, programs.errorTables)).toMatchObject({
      code: "InvoiceExpired",
      programId: PAYMENT_ID.toBase58(),
    });
  });
});

describe("hex fallback", () => {
  it("0x1775 resolves in the innermost (mock-swap) table", () => {
    const p = PAYMENT_ID.toBase58();
    const s = MOCK_SWAP_ID.toBase58();
    const logs = [
      `Program ${p} invoke [1]`,
      `Program ${s} invoke [2]`,
      `Program ${s} failed: custom program error: 0x1775`,
      `Program ${p} failed: custom program error: 0x1775`,
    ];
    expect(mapProgramError(logs, programs.errorTables)).toMatchObject({ code: "MaxInputExceeded", programId: s });
  });

  it("Anchor built-in constraint codes resolve", () => {
    const p = PAYMENT_ID.toBase58();
    const logs = [`Program ${p} invoke [1]`, `Program ${p} failed: custom program error: 0x7d1`];
    expect(mapProgramError(logs, programs.errorTables)?.code).toBe("ConstraintHasOne");
  });

  it("no program failure -> null", () => {
    expect(mapProgramError([`Program ${PAYMENT_ID.toBase58()} invoke [1]`, `Program ${PAYMENT_ID.toBase58()} success`], programs.errorTables)).toBeNull();
    expect(mapProgramError([], programs.errorTables)).toBeNull();
  });
});
