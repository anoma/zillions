import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Connect, type Plugin } from "vite";
import {
  handleOneClick,
  ONE_CLICK_PATH,
  type OneClickSecrets,
} from "./netlify/one-click-proxy";
import { version } from "./package.json";
import {
  firstChunkFrom,
  lastChunk,
  maxHeight,
  treeSize,
} from "./src/lib/wallet/chain/chunks";

/** A year of 75 s blocks. */
const YEAR = (365 * 24 * 60 * 60) / 75;

/**
 * Each pool's first chunk from a year before the indexer's tip: where setup
 * ends. Looked up once per build so no user has to.
 * ponytail: frozen at build time, so an old build reaches further back; it's
 * rebuilt often enough for that not to matter.
 */
async function setupChunks(indexer: string) {
  const pools = ["ironwood", "orchard", "sapling"];
  const last = await Promise.all(
    pools.map(async (pool) => lastChunk(await treeSize(indexer, pool))),
  );
  const tip = Math.max(
    ...(await Promise.all(
      pools.map((pool, i) =>
        last[i] < 0 ? 0 : maxHeight(indexer, pool, last[i]),
      ),
    )),
  );
  const chunks = await Promise.all(
    pools.map((pool, i) => firstChunkFrom(indexer, pool, tip - YEAR, last[i])),
  );
  return Object.fromEntries(pools.map((pool, i) => [pool, chunks[i]]));
}

/**
 * The dev and preview servers' `/api/1click`: the same proxy the Netlify
 * function serves once deployed (`netlify/one-click-proxy.ts`), with the
 * secrets from `.env`.
 */
function oneClickProxy(secrets: OneClickSecrets): Plugin {
  const serve: Connect.NextHandleFunction = (req, res, next) => {
    const pathname = new URL(req.url ?? "/", "http://dev").pathname;
    if (
      pathname !== ONE_CLICK_PATH &&
      !pathname.startsWith(`${ONE_CLICK_PATH}/`)
    ) {
      return next();
    }
    void (async () => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const headers = new Headers();
      for (const [name, value] of Object.entries(req.headers)) {
        for (const each of [value ?? []].flat()) headers.append(name, each);
      }
      const method = req.method ?? "GET";
      const response = await handleOneClick(
        new Request(new URL(req.url ?? "/", "http://dev"), {
          method,
          headers,
          body:
            method === "GET" || method === "HEAD"
              ? undefined
              : Buffer.concat(chunks),
        }),
        secrets,
      );
      res.statusCode = response.status;
      response.headers.forEach((value, name) => res.setHeader(name, value));
      res.end(Buffer.from(await response.arrayBuffer()));
    })().catch(next);
  };
  return {
    name: "one-click-proxy",
    configureServer: (server) => void server.middlewares.use(serve),
    configurePreviewServer: (server) => void server.middlewares.use(serve),
  };
}

/**
 * Netlify reads `_headers` from the publish directory. Written at build time
 * so the CSP's `connect-src` follows the deployment's indexer and lightwalletd.
 * 1Click needs no entry: the app reaches it through this site.
 */
function netlifyHeaders(env: Record<string, string>): Plugin {
  return {
    name: "netlify-headers",
    apply: "build",
    generateBundle() {
      const servers = new Set(
        [env.VITE_INDEXER_URL, env.VITE_GRPC_URL].map(
          (url) => new URL(url).origin,
        ),
      );
      const csp = [
        "default-src 'self'",
        // zcore and the prover worker instantiate WebAssembly.
        "script-src 'self' 'wasm-unsafe-eval'",
        // React styles through the CSSOM, which no CSP blocks; this covers
        // libraries that write `style` attributes instead.
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:",
        `connect-src 'self' ${[...servers].join(" ")}`,
        "worker-src 'self'",
        "frame-ancestors 'none'",
        "base-uri 'none'",
        "form-action 'none'",
        "object-src 'none'",
      ].join("; ");
      const headers = [
        "/*",
        `  Content-Security-Policy: ${csp}`,
        "  X-Frame-Options: DENY",
        "  X-Content-Type-Options: nosniff",
        "  Referrer-Policy: no-referrer",
        "  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), hid=()",
        "  Cross-Origin-Opener-Policy: same-origin",
        "  Strict-Transport-Security: max-age=31536000; includeSubDomains",
        "",
        "# Vite names every build asset by its content hash, so a URL never changes meaning.",
        "/assets/*",
        "  Cache-Control: public, max-age=31536000, immutable",
        "",
      ].join("\n");
      this.emitFile({ type: "asset", fileName: "_headers", source: headers });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(async ({ command, mode }) => {
  const env = loadEnv(mode, process.cwd());
  // Not `VITE_`: the secrets stay in this config and never reach the bundle.
  const { ONE_CLICK_JWT, ONE_CLICK_DEPOSIT_ADDRESS_SECRET } = loadEnv(
    mode,
    process.cwd(),
    "ONE_CLICK_",
  );
  if (command === "serve" && mode !== "test") {
    if (!ONE_CLICK_JWT) {
      console.warn("[1click] ONE_CLICK_JWT is not set: swaps will fail");
    }
    if (!ONE_CLICK_DEPOSIT_ADDRESS_SECRET) {
      console.warn(
        "[1click] ONE_CLICK_DEPOSIT_ADDRESS_SECRET is not set: swaps will fail",
      );
    }
  }
  return {
    define: {
      __APP_VERSION__: JSON.stringify(version),
      // Tests run offline.
      __SETUP_CHUNKS__: JSON.stringify(
        mode === "test"
          ? { ironwood: 0, orchard: 0, sapling: 0 }
          : await setupChunks(env.VITE_INDEXER_URL),
      ),
    },
    plugins: [
      tanstackRouter({
        target: "react",
        autoCodeSplitting: true,
      }),
      tailwindcss(),
      react(),
      netlifyHeaders(env),
      oneClickProxy({
        jwt: ONE_CLICK_JWT,
        depositAddressSecret: ONE_CLICK_DEPOSIT_ADDRESS_SECRET,
      }),
    ],
  };
});
