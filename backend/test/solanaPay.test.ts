import { describe, expect, it } from "vitest";
import { solanaPayUrl } from "../src/solanaPay";

describe("solanaPayUrl", () => {
  const pda = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
  it("matches the FR-22 expression exactly", () => {
    expect(solanaPayUrl("https://api.example.com", pda)).toBe(
      "solana:" + encodeURIComponent(`https://api.example.com/pay/${pda}`),
    );
    expect(solanaPayUrl("https://api.example.com", pda)).toBe(`solana:https%3A%2F%2Fapi.example.com%2Fpay%2F${pda}`);
  });
  it("strips trailing slashes from the base", () => {
    expect(solanaPayUrl("https://api.example.com//", pda)).toBe(solanaPayUrl("https://api.example.com", pda));
  });
});
