import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("./node_modules/@live-codes/pascal-wasm/", import.meta.url);
const origin = "https://pascal.test";
const browser = await chromium.launch({ channel: "chrome", chromiumSandbox: true });
try {
  const page = await browser.newPage();
  let program;
  // Virtual origin: the test needs neither an HTTP server nor external requests.
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const path = url.pathname;
    if (path === "/") return route.fulfill({ contentType: "text/html", body: "<title>Pascal</title>" });
    if (path === "/run.js") return route.fulfill({
      contentType: "text/javascript",
      headers: { "Content-Security-Policy": "default-src 'none'" },
      body: `
        let output = "";
        console.log = (...args) => {
          output += args.join(" ") + "\\n";
          if (output.length > 65536) throw Error("Limite de saída");
        };
        ${program}
        rtl.run();
        postMessage(output);
      `,
    });
    const file = path === "/compiler.js" ? new URL("./compiler.js", import.meta.url)
      : new URL(path.slice(1), root);
    if (path !== "/compiler.js" && !file.href.startsWith(root.href)) return route.abort();
    return route.fulfill({ path: fileURLToPath(file) });
  });
  await page.goto(origin);
  function worker(path, input, timeout) {
    return page.evaluate(({ path, input, timeout }) => new Promise((resolve, reject) => {
      const w = new Worker(path, { type: path === "/compiler.js" ? "module" : "classic" });
      const timer = setTimeout(() => { w.terminate(); reject(Error("Tempo esgotado")); }, timeout);
      function stop() { clearTimeout(timer); w.terminate(); }
      w.onerror = e => { stop(); reject(Error(e.message)); };
      w.onmessage = e => { stop(); resolve(e.data); };
      if (input) w.postMessage(input);
    }), { path, input, timeout });
  }
  async function compile(source) {
    const result = await worker("/compiler.js", source, 15000);
    if (result.failure) throw Error(result.failure);
    return result;
  }
  async function run(source) {
    const result = await compile(source);
    assert.ok(result.js, JSON.stringify(result.errors));
    program = result.js;
    return worker("/run.js", null, 1500);
  }
  const template = await readFile(new URL("../../web/templates/pages/nitro_pascal.html", import.meta.url), "utf8");
  const example = template.match(/<textarea[^>]*>([^]*?)<\/textarea>/)[1];
  assert.match(await run(example), /Olá, Nitro Pascal!/);
  const primes = await run(await readFile(new URL("./primos.pas", import.meta.url), "utf8"));
  assert.match(primes, /Total de primos: 25\nSoma dos primos: 1060\n/);
  console.log(primes);
  const table = await run(`program Tabuada;
    var i: Integer;
    begin
      for i := 1 to 10 do WriteLn('7 x ', i, ' = ', 7*i);
    end.`);
  assert.equal(table, Array.from({ length: 10 }, (_, i) => "7 x " + (i+1) + " = " + 7*(i+1) + "\n").join(""));
  const bad = await compile("program Erro;\nbegin\n  WriteLn(1 + );\nend.");
  assert.equal(bad.js, null);
  assert.ok(bad.errors.some(e => e.line === 3 && e.column > 0));
  await assert.rejects(run("program Loop; begin while true do begin end; end."), /Tempo esgotado/);
  console.log("Pas2JS no Chrome: exemplo da IDE, tabuada, diagnóstico e interrupção OK.");
} finally {
  await browser.close();
}
