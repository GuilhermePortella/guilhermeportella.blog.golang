const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");

function setup(home = true) {
  const source = readFileSync("web/static/js/site.js", "utf8");
  const start = source.indexOf("  function setupHomeKeys(");
  const end = source.indexOf("  function setupNotFoundPath(", start);
  const urls = [];
  let keydown;
  const document = {
    querySelector: selector => home && selector === ".home-page",
    addEventListener: (_, fn) => { keydown = fn; },
  };
  vm.runInNewContext(source.slice(start, end) + "setupHomeKeys();", {
    document, siteBasePath: "/repo", window: { location: { assign: url => urls.push(url) } },
  });
  let timeStamp = 0;
  function type(keys, options = {}, delay = 100) {
    for (const key of keys) {
      timeStamp += delay;
      keydown?.({ key, timeStamp, target: { closest: () => null }, ...options });
    }
  }
  return { urls, type };
}

test("atalho na home aceita caixa mista e preserva o caminho do projeto", () => {
  const { type, urls } = setup();
  type("xTuRbO");
  assert.deepEqual(urls, ["/repo/turbo/"]);
});

test("ignora outras páginas, campos, modificadores e digitação interrompida", () => {
  const other = setup(false);
  other.type("turbo");
  assert.deepEqual(other.urls, []);
  const { type, urls } = setup();
  type("turbo", { target: { closest: () => true } });
  type("turbo", { ctrlKey: true });
  type("turbo", {}, 2000);
  type("turxbo");
  assert.deepEqual(urls, []);
});
