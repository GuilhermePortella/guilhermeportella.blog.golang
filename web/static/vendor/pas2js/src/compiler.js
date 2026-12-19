// Runs the pas2js compiler — the Free Pascal transpiler built by the FPC team as
// a wasm32-wasi binary — against an in-memory filesystem.

import {
  WASI,
  File,
  Directory,
  PreopenDirectory,
  OpenFile,
  ConsoleStdout,
  WASIProcExit,
} from './vendor/browser_wasi_shim/index.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// The guest layout the compiler expects. This mirrors the official FPC browser
// compiler demo: the compiler resolves argv[0] to find its own directory, and
// looks for units on the -Fu paths.
const COMPILER_PATH = '/pas2js';
const RTL_DIR = '/p2js/units';
const USER_DIR = '/p2js/userunits';
const BUILD_DIR = '/tmp';
const MAIN_FILE = 'main.pp';
const OUTPUT_FILE = 'main.js';

// Source maps need an explicit base directory: the RTL sources live outside the
// build directory, and every name has to be expressible relative to that base.
const SOURCE_MAP_FLAGS = ['-Jminclude', '-Jmbasedir=/', '-Jmxssiheader-'];

/**
 * Compile Pascal source to JavaScript.
 *
 * @param {object} options
 * @param {string} options.source              Pascal program to compile.
 * @param {WebAssembly.Module} options.wasm    The compiled pas2js compiler.
 * @param {Map<string, Uint8Array>} options.rtl  RTL sources from `loadAssets`.
 * @param {Record<string, string|Uint8Array>|Map<string, string|Uint8Array>} [options.units]
 *        Extra units, by filename; they land on the compiler's search path.
 * @param {string[]} [options.flags]           Extra pas2js command-line options.
 * @param {boolean} [options.sourceMap]        Emit `main.js.map`.
 * @returns {Promise<{exitCode: number, js: string|null, sourceMap: string|null, diagnostics: string}>}
 */
export async function runCompiler({
  source = '',
  wasm,
  rtl,
  units,
  flags = [],
  sourceMap = false,
}) {
  const stdout = [];
  const stderr = [];
  const collect = (sink) => (chunk) => sink.push(decoder.decode(chunk));
  const file = (name, data) => [name, new File(data)];

  const root = new PreopenDirectory('/', [
    // The compiler stats argv[0], so both the path and a file at /bin/pas2js
    // have to exist.
    ['bin', new Directory([file('pas2js', encoder.encode('stub'))])],
    ['pas2js', new Directory([])],
    [
      'p2js',
      new Directory([
        ['units', new Directory([...rtl].map(([name, data]) => file(name, data)))],
        ['userunits', new Directory(toEntries(units))],
      ]),
    ],
    ['tmp', new Directory([file(MAIN_FILE, encoder.encode(source))])],
  ]);

  const args = [
    COMPILER_PATH,
    '-n', // do not read a pas2js.cfg
    '-TBrowser',
    '-Jc', // emit JavaScript
    '-Jirtl.js', // inline the RTL so the output is self-contained
    `-Fu${RTL_DIR}`,
    `-Fu${USER_DIR}`,
    `-Fi${USER_DIR}`,
    ...(sourceMap ? SOURCE_MAP_FLAGS : []),
    ...flags,
    `${BUILD_DIR}/${MAIN_FILE}`,
    `-o${BUILD_DIR}/${OUTPUT_FILE}`,
  ];

  // fds 0-2 are the standard streams; fd 3 is the preopened root.
  const fds = [
    new OpenFile(new File([])),
    ConsoleStdout.lineBuffered((line) => collect(stdout)(encoder.encode(`${line}\n`))),
    ConsoleStdout.lineBuffered((line) => collect(stderr)(encoder.encode(`${line}\n`))),
    root,
  ];

  // `debug: false` matters: the shim turns syscall tracing on when its options
  // argument is omitted.
  const wasi = new WASI(args, [], fds, { debug: false });

  // Instantiation has to be asynchronous: Chrome rejects a synchronous
  // `new WebAssembly.Instance` for buffers over 8 MB, and this one is ~9 MB.
  const instance = await WebAssembly.instantiate(wasm, {
    wasi_snapshot_preview1: wasi.wasiImport,
  });

  let exitCode = 0;
  try {
    exitCode = wasi.start(instance);
  } catch (error) {
    if (error instanceof WASIProcExit) exitCode = error.code;
    else throw error;
  }

  const js = locate(root.dir, OUTPUT_FILE);
  const map = locate(root.dir, `${OUTPUT_FILE}.map`);

  return {
    exitCode,
    js: js ? decoder.decode(js.data) : null,
    sourceMap: map ? decoder.decode(map.data) : null,
    diagnostics: stdout.join('') + stderr.join(''),
  };
}

function toEntries(units) {
  if (!units) return [];
  const entries = units instanceof Map ? [...units] : Object.entries(units);
  return entries.map(([name, content]) => [
    name,
    new File(typeof content === 'string' ? encoder.encode(content) : content),
  ]);
}

function locate(dir, name) {
  for (const [entryName, inode] of dir.contents) {
    if (inode instanceof File && entryName === name) return inode;
    if (inode instanceof Directory) {
      const nested = locate(inode, name);
      if (nested) return nested;
    }
  }
  return null;
}
