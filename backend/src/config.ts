// Environment configuration (design §7.2). Parsed once at startup; any failure
// is a ConfigError listing `<VAR>: <reason>`. For the secret variables the reason
// is always a fixed string: parser errors are discarded and input never echoed.
import * as path from "path";
import bs58 from "bs58";
import { z } from "zod";
import { Keypair } from "@solana/web3.js";

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export type Cluster = "devnet" | "localnet";
export type PriceSource = "coingecko" | "pyth";

export type Config = {
  port: number;
  cluster: Cluster;
  /** Public addresses file for the cluster (mint, oracle, pool, vault). */
  deploymentsFile: string;
  rpcUrl: string;
  publicBaseUrl: string;
  corsOrigins: string[];
  usdMyrRate: string;
  rateMicro: bigint;
  oracleAuthority: Keypair | null;
  adminToken: string | null;
  priceSyncIntervalSecs: number;
  payIconUrl: string;
  priceSource: PriceSource;
  coingeckoUrl: string;
  hermesUrl: string;
  pythApiKey: string | null;
  onDemandRefreshSecs: number;
};

export const SECRET_FORMAT_REASON =
  "must be a JSON array of 64 integers 0–255 or a base58 string decoding to 64 bytes";
export const SECRET_INVALID_KEYPAIR_REASON = "secret key bytes are not a valid ed25519 keypair";
export const ADMIN_TOKEN_REASON = "must be at least 16 characters";

/** backend/src/generated, from both src/ (tsx) and dist/ (node). */
export const GENERATED_DIR = path.join(__dirname, "..", "src", "generated");

const blank = (v: string | undefined) => v === undefined || v.trim() === "";

function isHttpUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

type SecretResult = { ok: true; keypair: Keypair } | { ok: false; reason: string };

/** Never throws, never returns anything derived from the input except a byte count. */
export function parseOracleSecret(raw: string): SecretResult {
  try {
    const v = raw.trim();
    let bytes: Uint8Array;
    if (v.startsWith("[")) {
      let arr: unknown;
      try {
        arr = JSON.parse(v);
      } catch {
        return { ok: false, reason: SECRET_FORMAT_REASON };
      }
      if (!Array.isArray(arr) || !arr.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) {
        return { ok: false, reason: SECRET_FORMAT_REASON };
      }
      bytes = Uint8Array.from(arr as number[]);
    } else {
      if (!/^[1-9A-HJ-NP-Za-km-z]+$/.test(v)) return { ok: false, reason: SECRET_FORMAT_REASON };
      try {
        bytes = bs58.decode(v);
      } catch {
        return { ok: false, reason: SECRET_FORMAT_REASON };
      }
    }
    if (bytes.length !== 64) return { ok: false, reason: `decoded length is ${bytes.length} bytes, expected 64` };
    try {
      return { ok: true, keypair: Keypair.fromSecretKey(bytes) };
    } catch {
      return { ok: false, reason: SECRET_INVALID_KEYPAIR_REASON };
    }
  } catch {
    return { ok: false, reason: SECRET_FORMAT_REASON };
  }
}

const optionalInt = (min: number, max: number, def: number) =>
  z
    .string()
    .optional()
    .superRefine((v, ctx) => {
      if (blank(v)) return;
      if (!/^\d+$/.test(v!.trim()) || Number(v) < min || Number(v) > max) {
        ctx.addIssue({ code: "custom", message: `must be an integer ${min}-${max}` });
      }
    })
    .transform((v) => (blank(v) ? def : Number(v!.trim())));

const optionalUrl = (def: string, httpsOnly = false) =>
  z
    .string()
    .optional()
    .superRefine((v, ctx) => {
      if (blank(v)) return;
      if (!isHttpUrl(v!.trim()) || (httpsOnly && !v!.trim().startsWith("https://"))) {
        ctx.addIssue({ code: "custom", message: httpsOnly ? "must be an https:// URL" : "must be an http(s):// URL" });
      }
    })
    .transform((v) => (blank(v) ? def : v!.trim()).replace(/\/+$/, ""));

function enumVar<T extends string>(values: readonly T[], def: T) {
  return z
    .string()
    .optional()
    .superRefine((v, ctx) => {
      if (!blank(v) && !values.includes(v!.trim() as T)) {
        ctx.addIssue({ code: "custom", message: `must be one of ${values.join(", ")}` });
      }
    })
    .transform((v) => (blank(v) ? def : (v!.trim() as T)));
}

const schema = z.object({
  PORT: optionalInt(1, 65535, 4000),
  CLUSTER: enumVar(["devnet", "localnet"] as const, "devnet"),
  DEPLOYMENTS_FILE: z.string().optional(),
  RPC_URL: z
    .string()
    .optional()
    .superRefine((v, ctx) => {
      if (blank(v)) ctx.addIssue({ code: "custom", message: "is required" });
      else if (!isHttpUrl(v!.trim())) ctx.addIssue({ code: "custom", message: "must be an http(s):// URL" });
    })
    .transform((v) => (v ?? "").trim()),
  PUBLIC_BASE_URL: z.string().optional(),
  RENDER_EXTERNAL_URL: z.string().optional(),
  CORS_ORIGIN: z
    .string()
    .optional()
    .superRefine((v, ctx) => {
      if (blank(v)) {
        ctx.addIssue({ code: "custom", message: "is required (comma-separated origins)" });
        return;
      }
      for (const o of v!.split(",").map((s) => s.trim())) {
        let ok = false;
        try {
          const u = new URL(o);
          ok = (u.protocol === "http:" || u.protocol === "https:") && u.origin === o;
        } catch {
          ok = false;
        }
        if (!ok) {
          ctx.addIssue({ code: "custom", message: "each entry must be an origin like https://app.example.com (no path)" });
          return;
        }
      }
    })
    .transform((v) => (v ?? "").split(",").map((s) => s.trim())),
  USD_MYR_RATE: z
    .string()
    .optional()
    .superRefine((v, ctx) => {
      if (blank(v)) return;
      const m = /^(\d{1,3})(?:\.(\d{1,6}))?$/.exec(v!.trim());
      if (!m || BigInt(m[1]) * 1_000_000n + BigInt((m[2] ?? "").padEnd(6, "0")) <= 0n) {
        ctx.addIssue({ code: "custom", message: "must be a decimal > 0 matching ^\\d{1,3}(\\.\\d{1,6})?$" });
      }
    })
    .transform((v) => (blank(v) ? "4.4" : v!.trim())),
  ORACLE_AUTHORITY_SECRET: z
    .string()
    .optional()
    .superRefine((v, ctx) => {
      if (blank(v)) return;
      const r = parseOracleSecret(v!);
      if (!r.ok) ctx.addIssue({ code: "custom", message: r.reason });
    })
    .transform((v) => {
      if (blank(v)) return null;
      const r = parseOracleSecret(v!);
      return r.ok ? r.keypair : null;
    }),
  ADMIN_TOKEN: z
    .string()
    .optional()
    .superRefine((v, ctx) => {
      if (!blank(v) && v!.trim().length < 16) ctx.addIssue({ code: "custom", message: ADMIN_TOKEN_REASON });
    })
    .transform((v) => (blank(v) ? null : v!.trim())),
  PRICE_SYNC_INTERVAL_SECS: optionalInt(30, 60, 45),
  PAY_ICON_URL: optionalUrl("", true),
  PRICE_SOURCE: enumVar(["coingecko", "pyth"] as const, "coingecko"),
  COINGECKO_URL: optionalUrl("https://api.coingecko.com/api/v3"),
  HERMES_URL: optionalUrl("https://hermes.pyth.network"),
  PYTH_API_KEY: z
    .string()
    .optional()
    .transform((v) => (blank(v) ? null : v!.trim())),
  ON_DEMAND_REFRESH_SECS: optionalInt(30, 600, 60),
});

function resolvePublicBaseUrl(env: NodeJS.ProcessEnv): { value?: string; error?: [string, string] } {
  const name = !blank(env.PUBLIC_BASE_URL) ? "PUBLIC_BASE_URL" : !blank(env.RENDER_EXTERNAL_URL) ? "RENDER_EXTERNAL_URL" : null;
  if (!name) return { error: ["PUBLIC_BASE_URL", "is required (or set RENDER_EXTERNAL_URL)"] };
  const v = env[name]!.trim().replace(/\/+$/, "");
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return { error: [name, "must be an https:// URL (http:// only for localhost or 127.0.0.1)"] };
  }
  const local = u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1");
  if (u.protocol !== "https:" && !local) {
    return { error: [name, "must be an https:// URL (http:// only for localhost or 127.0.0.1)"] };
  }
  return { value: v };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const problems: string[] = [];
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    // Only path and our own message: never issue.input.
    for (const issue of parsed.error.issues) problems.push(`${issue.path.join(".")}: ${issue.message}`);
  }
  const base = resolvePublicBaseUrl(env);
  if (base.error) problems.push(`${base.error[0]}: ${base.error[1]}`);
  if (problems.length > 0 || !parsed.success) {
    throw new ConfigError(problems.map((p) => `Config error: ${p}`).join("\n"));
  }
  const e = parsed.data;
  const m = /^(\d{1,3})(?:\.(\d{1,6}))?$/.exec(e.USD_MYR_RATE)!;
  const publicBaseUrl = base.value!;
  return {
    port: e.PORT,
    cluster: e.CLUSTER,
    deploymentsFile: blank(e.DEPLOYMENTS_FILE)
      ? path.join(GENERATED_DIR, `${e.CLUSTER}.json`)
      : path.resolve(e.DEPLOYMENTS_FILE!.trim()),
    rpcUrl: e.RPC_URL,
    publicBaseUrl,
    corsOrigins: e.CORS_ORIGIN,
    usdMyrRate: e.USD_MYR_RATE,
    rateMicro: BigInt(m[1]) * 1_000_000n + BigInt((m[2] ?? "").padEnd(6, "0")),
    oracleAuthority: e.ORACLE_AUTHORITY_SECRET,
    adminToken: e.ADMIN_TOKEN,
    priceSyncIntervalSecs: e.PRICE_SYNC_INTERVAL_SECS,
    payIconUrl: e.PAY_ICON_URL || `${publicBaseUrl}/static/icon.svg`,
    priceSource: e.PRICE_SOURCE,
    coingeckoUrl: e.COINGECKO_URL,
    hermesUrl: e.HERMES_URL,
    pythApiKey: e.PYTH_API_KEY,
    onDemandRefreshSecs: e.ON_DEMAND_REFRESH_SECS,
  };
}
