// @live-codes/pascal-wasm — the Free Pascal `pas2js` compiler compiled to
// WebAssembly, for use in browsers and Web Workers. Compilation happens entirely
// on the client; nothing is sent to a server.
//
//   import { compile } from '@live-codes/pascal-wasm';
//
//   const { js, diagnostics } = await compile('begin Writeln(42) end.');

import { defaultBaseUrl, loadAssets } from './assets.js';
import { configure, getConfig } from './config.js';
import { runCompiler } from './compiler.js';

export { configure, defaultBaseUrl };

// One compiler per asset location: loading is expensive (a ~9 MB binary) and the
// result is reusable, so `compile()` shares it across calls.
const compilers = new Map();

/**
 * Create a reusable compiler.
 *
 * @param {import('../types/index.d.ts').CompilerOptions} [options]
 * @returns {Promise<import('../types/index.d.ts').Compiler>}
 */
export async function createCompiler(options = {}) {
  const key = cacheKey(options);
  let pending = compilers.get(key);
  if (!pending) {
    pending = loadAssets(options);
    compilers.set(key, pending);
    // Never cache a failed load.
    pending.catch(() => compilers.delete(key));
  }

  const assets = await pending;

  return {
    baseUrl: assets.baseUrl,
    compile: (source, compileOptions = {}) => {
      const { flags, ...rest } = compileOptions;
      return runCompiler({
        source,
        wasm: assets.wasm,
        rtl: assets.rtl,
        ...rest,
        flags: mergeFlags(flags),
      });
    },
    version: async () => {
      const { diagnostics } = await runCompiler({
        wasm: assets.wasm,
        rtl: assets.rtl,
        flags: ['-iV'], // write the short compiler version and halt
      });
      return diagnostics.trim();
    },
  };
}

/**
 * Compile a single program, reusing a shared compiler.
 *
 * @param {string} source
 * @param {import('../types/index.d.ts').CompileOptions} [options]
 * @returns {Promise<import('../types/index.d.ts').CompileResult>}
 */
export async function compile(source, options = {}) {
  const compiler = await createCompiler(options);
  return compiler.compile(source, options);
}

/**
 * Turn the compiler's text output into structured messages.
 *
 * Lines look like `main.pp(5,11) Error: identifier not found "x"`, alongside
 * informational chatter which is ignored.
 *
 * @param {string} diagnostics
 * @returns {import('../types/index.d.ts').DiagnosticMessage[]}
 */
export function parseDiagnostics(diagnostics) {
  const messages = [];
  for (const raw of String(diagnostics ?? '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;

    const located = /^(.*?)\((\d+),(\d+)\)\s+(Error|Warning|Hint|Note)\s*:\s*(.*)$/.exec(line);
    if (located) {
      messages.push({
        file: located[1],
        line: Number(located[2]),
        column: Number(located[3]),
        severity: located[4].toLowerCase(),
        message: located[5],
      });
      continue;
    }

    const fatal = /^Fatal\s*:\s*(.*)$/.exec(line);
    if (fatal) {
      messages.push({
        file: null,
        line: null,
        column: null,
        severity: 'fatal',
        message: fatal[1],
      });
    }
  }
  return messages;
}

/** Options passed per compile are appended to the configured defaults. */
function mergeFlags(flags) {
  const { flags: configured } = getConfig();
  if (!configured.length) return flags ?? [];
  return [...configured, ...(flags ?? [])];
}

function cacheKey({ baseUrl, wasmUrl, rtlUrl }) {
  let key = baseUrl;
  if (!key) {
    try {
      key = defaultBaseUrl().href;
    } catch {
      key = 'default';
    }
  }
  return [key, wasmUrl ?? '', rtlUrl ?? ''].join('|');
}
