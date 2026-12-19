import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "chrome", chromiumSandbox: true });
try {
  const page = await browser.newPage();
  page.on("console", msg => console.log(msg.text()));
  page.on("pageerror", err => console.error(err.message));
  page.on("requestfailed", req => console.error(req.url(), req.failure()));
  await page.goto(process.env.NITRO_URL || "http://127.0.0.1:18082/turbo/");
  const editor = page.locator("#editor");
  async function run(code) {
    await editor.fill(code);
    await editor.press("Control+F9");
    await page.waitForFunction(() => !/Compilando|Executando/.test(document.querySelector("#message").textContent));
    return page.locator("#message").textContent();
  }
  const primes = await readFile(new URL("./primos.pas", import.meta.url), "utf8");
  assert.equal(await run(primes), "Execução concluída.");
  assert.match(await page.locator("#screen").textContent(), /Total de primos: 25\nSoma dos primos: 1060/);
  await page.keyboard.press("Escape");
  assert.match(await run("program P;\nbegin\nWriteLn(1 + ); end."), /Linha 3, coluna/);
  assert.match(await run("program P; begin while true do begin end; end."), /Tempo de execução/);
  console.log("IDE OK");
} finally {
  await browser.close();
}
