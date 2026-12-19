// Loading of the bundled compiler artifacts — `pas2js.wasm` and the Pascal RTL
// sources — resolved against `baseUrl`, or against this module's own location
// when it is loaded as an ES module.
//
// Works in browsers, in Web Workers, and in Node (where the assets are read from
// disk instead of fetched). The classic-script (IIFE) build has no module URL,
// so it requires `baseUrl` to be passed in.

import { getConfig } from './config.js';

/** Accept a path or URL and resolve it against `base`. */
export function toUrl(value, base) {
  return value instanceof URL ? value : new URL(value, base);
}

/**
 * The asset location used when none is given explicitly: this module's own
 * directory, when that is knowable.
 *
 * @returns {URL}
 */
export function defaultBaseUrl() {
  const { baseUrl } = getConfig();
  if (baseUrl) return toUrl(baseUrl, here());

  const location = moduleLocation();
  if (location) return new URL('../assets/', location);

  throw new Error(
    '@live-codes/pascal-wasm: cannot locate the compiler assets. Pass a location, ' +
      'e.g. createCompiler({ baseUrl: "…/assets/" }) or configure({ baseUrl: "…" }).',
  );
}

/**
 * Load the RTL sources and compile the compiler binary.
 *
 * @param {object} [options]
 * @param {string|URL} [options.baseUrl]  Directory holding `pas2js.wasm` and `rtl/`.
 * @param {string|URL} [options.wasmUrl]  Override the compiler binary location.
 * @param {string|URL} [options.rtlUrl]   Override the RTL directory location.
 * @returns {Promise<{baseUrl: URL, wasm: WebAssembly.Module, rtl: Map<string, Uint8Array>}>}
 */
export async function loadAssets({ baseUrl, wasmUrl, rtlUrl } = {}) {
  const base = baseUrl ? toUrl(baseUrl, here()) : defaultBaseUrl();
  const rtlDir = rtlUrl ? toUrl(rtlUrl, base) : new URL('rtl/', base);
  const wasmLocation = wasmUrl ? toUrl(wasmUrl, base) : new URL('pas2js.wasm', base);

  const manifestLocation = new URL('manifest.json', rtlDir);
  const manifest = JSON.parse(await readText(manifestLocation));
  if (!Array.isArray(manifest.units)) {
    throw new Error(`Invalid RTL manifest at ${manifestLocation}`);
  }

  const [wasm, ...files] = await Promise.all([
    compileWasm(wasmLocation),
    ...manifest.units.map(async ({ filename }) => [
      filename,
      await readBinary(new URL(filename, rtlDir)),
    ]),
  ]);

  return { baseUrl: base, wasm, rtl: new Map(files) };
}

/** Used to resolve a relative `baseUrl`, in a page or a worker. */
function here() {
  return globalThis.location?.href;
}

/**
 * The URL of this module, when it is an ES module. A classic script cannot
 * contain `import.meta`, so the bundled build has no equivalent — which is why
 * it needs `baseUrl`.
 */
function moduleLocation() {
  try {
    return import.meta.url || null;
  } catch {
    return null;
  }
}

async function readText(location) {
  if (location.protocol === 'file:') {
    const { readFile } = await import('node:fs/promises');
    return readFile(location, 'utf8');
  }
  const response = await fetch(location);
  if (!response.ok) {
    throw new Error(`Failed to load ${location}: HTTP ${response.status}`);
  }
  return response.text();
}

async function readBinary(location) {
  if (location.protocol === 'file:') {
    const { readFile } = await import('node:fs/promises');
    return new Uint8Array(await readFile(location));
  }
  const response = await fetch(location);
  if (!response.ok) {
    throw new Error(`Failed to load ${location}: HTTP ${response.status}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

async function compileWasm(location) {
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    try {
      // Streaming lets the engine compile while the ~9 MB download is in flight.
      return await WebAssembly.compileStreaming(fetch(location));
    } catch {
      // Some hosts do not serve .wasm as application/wasm, which
      // compileStreaming requires. Fall back to downloading the bytes.
    }
  }
  return WebAssembly.compile(await readBinary(location));
}
