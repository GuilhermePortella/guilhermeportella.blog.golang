const test = require("node:test");
const assert = require("node:assert/strict");
const { compilePascal } = require("../../web/static/js/nitro-pascal.js");

test("combina Write e WriteLn com comentários e apóstrofos", () => {
  assert.equal(compilePascal("PROGRAM Demo; begin {teste} Write('Olá, '); writeln('D''Ávila!') end."), "Olá, D'Ávila!\n");
});

test("informa a linha inválida e rejeita comandos após o fim", () => {
  assert.throws(() => compilePascal("program P;\nbegin\n ReadLn; end."), /Linha 3/);
  assert.throws(() => compilePascal("program P; begin end. alert(1)"), /após end/);
});
