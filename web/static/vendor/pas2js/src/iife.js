// Classic-script entry point, built into `dist/pascal-wasm.iife.min.js`.
//
// Exposes the same API as the ES module on a global named `pascalWasm`, so it
// can be pulled into a non-module worker:
//
//   importScripts('…/pascal-wasm.iife.min.js');
//   pascalWasm.configure({ baseUrl: '…/assets/' });
//   pascalWasm.compile('begin Writeln(42) end.').then(console.log);
//
// This build has no module URL to resolve the assets against, so `baseUrl` is
// required — see `assets.js`.

import {
  compile,
  createCompiler,
  defaultBaseUrl,
  configure,
  parseDiagnostics,
} from './index.js';

globalThis.pascalWasm = {
  compile,
  createCompiler,
  defaultBaseUrl,
  configure,
  parseDiagnostics,
};
