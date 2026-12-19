const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const compiler = import("../../web/static/vendor/pas2js/src/index.js");

test("compilador distribuído aceita o analisador de primos", async () => {
  const { compile } = await compiler;
  const source = readFileSync("experiments/pascal/primos.pas", "utf8");
  const result = await compile(source);
  assert.ok(result.js, result.diagnostics);
});

test("Pas2JS informa a linha e a coluna de um erro de sintaxe", async () => {
  const { compile, parseDiagnostics } = await compiler;
  const result = await compile("program P;\nbegin\nWriteLn(1 + ); end.");
  assert.equal(result.js, null);
  assert.ok(parseDiagnostics(result.diagnostics).some(e => e.line === 3 && e.column > 0));
});
