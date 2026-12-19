// Package-wide defaults, settable with `configure()`. Useful where options
// cannot be passed per call — most notably in a classic worker, where the bundle
// is loaded with `importScripts()` and only a global API is available.

const config = {
  baseUrl: null,
  flags: [],
};

/**
 * Set defaults for every subsequent compile.
 *
 * @param {object} [options]
 * @param {string|URL} [options.baseUrl]  Where `pas2js.wasm` and `rtl/` live.
 * @param {string[]} [options.flags]      Extra compiler options to always pass.
 */
export function configure(options = {}) {
  if (options.baseUrl !== undefined) config.baseUrl = options.baseUrl;
  if (options.flags !== undefined) config.flags = [...options.flags];
}

export function getConfig() {
  return config;
}
