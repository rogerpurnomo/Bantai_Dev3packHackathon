import { describe, expect, it } from "vitest";
import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";
import { ConfigError, loadConfig, SECRET_INVALID_KEYPAIR_REASON } from "../src/config";

const base = {
  RPC_URL: "https://api.devnet.solana.com",
  PUBLIC_BASE_URL: "https://api.example.com",
  CORS_ORIGIN: "https://bantai.vercel.app,http://localhost:3000",
} as NodeJS.ProcessEnv;

function errorOf(env: NodeJS.ProcessEnv): string {
  try {
    loadConfig(env);
  } catch (e) {
    expect(e).toBeInstanceOf(ConfigError);
    return (e as Error).message;
  }
  throw new Error("expected ConfigError");
}

describe("loadConfig", () => {
  it("loads defaults", () => {
    const c = loadConfig({ ...base });
    expect(c.port).toBe(4000);
    expect(c.cluster).toBe("devnet");
    expect(c.deploymentsFile.endsWith("src/generated/devnet.json")).toBe(true);
    expect(c.rateMicro).toBe(4_400_000n);
    expect(c.corsOrigins).toEqual(["https://bantai.vercel.app", "http://localhost:3000"]);
    expect(c.payIconUrl).toBe("https://api.example.com/static/icon.svg");
    expect(c.priceSource).toBe("coingecko");
    expect(c.oracleAuthority).toBeNull();
    expect(c.adminToken).toBeNull();
  });

  it("CLUSTER=localnet selects src/generated/localnet.json; DEPLOYMENTS_FILE overrides", () => {
    expect(loadConfig({ ...base, CLUSTER: "localnet" }).deploymentsFile.endsWith("src/generated/localnet.json")).toBe(true);
    expect(loadConfig({ ...base, DEPLOYMENTS_FILE: "/tmp/x.json" }).deploymentsFile).toBe("/tmp/x.json");
    expect(errorOf({ ...base, CLUSTER: "mainnet" })).toContain("Config error: CLUSTER:");
  });

  it("missing RPC_URL -> ConfigError", () => {
    const env = { ...base };
    delete env.RPC_URL;
    expect(errorOf(env)).toContain("Config error: RPC_URL: is required");
  });

  it("both PUBLIC_BASE_URL and RENDER_EXTERNAL_URL missing -> ConfigError (AC 27)", () => {
    const env = { ...base };
    delete env.PUBLIC_BASE_URL;
    delete env.RENDER_EXTERNAL_URL;
    expect(errorOf(env)).toContain("Config error: PUBLIC_BASE_URL:");
  });

  it("RENDER_EXTERNAL_URL alone is used", () => {
    const env: NodeJS.ProcessEnv = { ...base, RENDER_EXTERNAL_URL: "https://svc.onrender.com/" };
    delete env.PUBLIC_BASE_URL;
    expect(loadConfig(env).publicBaseUrl).toBe("https://svc.onrender.com");
  });

  it("http is allowed only for localhost", () => {
    expect(loadConfig({ ...base, PUBLIC_BASE_URL: "http://localhost:4000" }).publicBaseUrl).toBe("http://localhost:4000");
    expect(errorOf({ ...base, PUBLIC_BASE_URL: "http://example.com" })).toContain("PUBLIC_BASE_URL");
  });

  it("rejects CORS origins with a path", () => {
    expect(errorOf({ ...base, CORS_ORIGIN: "https://a.example/path" })).toContain("CORS_ORIGIN");
  });

  it("accepts a JSON-array and a base58 oracle secret", () => {
    const kp = Keypair.generate();
    const a = loadConfig({ ...base, ORACLE_AUTHORITY_SECRET: JSON.stringify(Array.from(kp.secretKey)) });
    expect(a.oracleAuthority?.publicKey.equals(kp.publicKey)).toBe(true);
    const b = loadConfig({ ...base, ORACLE_AUTHORITY_SECRET: bs58.encode(kp.secretKey) });
    expect(b.oracleAuthority?.publicKey.equals(kp.publicKey)).toBe(true);
  });

  it("never echoes a malformed secret", () => {
    for (const v of ['[1,2,"SECRETMARKER"]', "SECRETMARKER0OIl"]) {
      const msg = errorOf({ ...base, ORACLE_AUTHORITY_SECRET: v });
      expect(msg).toContain("must be a JSON array of 64 integers 0–255 or a base58 string decoding to 64 bytes");
      expect(msg).not.toContain("SECRETMARKER");
      expect(msg).not.toContain("0OIl");
    }
  });

  it("63-byte array -> decoded length reason", () => {
    const msg = errorOf({ ...base, ORACLE_AUTHORITY_SECRET: JSON.stringify(new Array(63).fill(7)) });
    expect(msg).toContain("ORACLE_AUTHORITY_SECRET: decoded length is 63 bytes, expected 64");
  });

  it("DR-7: 64 bytes whose public half does not match -> fixed reason, no input bytes", () => {
    const kp = Keypair.generate();
    const bytes = Array.from(kp.secretKey);
    const other = Keypair.generate().publicKey.toBytes();
    for (let i = 0; i < 32; i++) bytes[32 + i] = other[i];
    const msg = errorOf({ ...base, ORACLE_AUTHORITY_SECRET: JSON.stringify(bytes) });
    expect(msg).toBe(`Config error: ORACLE_AUTHORITY_SECRET: ${SECRET_INVALID_KEYPAIR_REASON}`);
    expect(msg).toContain("secret key bytes are not a valid ed25519 keypair");
    expect(msg).not.toMatch(/\d{2,},/); // no comma-separated byte values
    expect(msg).not.toContain(bs58.encode(Uint8Array.from(bytes)).slice(0, 8));
  });

  it("short ADMIN_TOKEN -> fixed reason, value not echoed", () => {
    const msg = errorOf({ ...base, ADMIN_TOKEN: "SECRETMARK" });
    expect(msg).toContain("ADMIN_TOKEN: must be at least 16 characters");
    expect(msg).not.toContain("SECRETMARK");
  });

  it("range-checks numeric vars and the rate", () => {
    expect(errorOf({ ...base, PRICE_SYNC_INTERVAL_SECS: "10" })).toContain("PRICE_SYNC_INTERVAL_SECS");
    expect(errorOf({ ...base, PORT: "70000" })).toContain("PORT");
    expect(errorOf({ ...base, USD_MYR_RATE: "0" })).toContain("USD_MYR_RATE");
    expect(loadConfig({ ...base, USD_MYR_RATE: "4.725" }).rateMicro).toBe(4_725_000n);
  });
});
