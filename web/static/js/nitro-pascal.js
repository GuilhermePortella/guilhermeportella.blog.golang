"use strict";

// Pequeno interpretador de saída textual. O código do editor nunca vira JavaScript.
function compilePascal(source) {
  let offset = 0;
  const instructions = [];
  function take(pattern) {
    pattern.lastIndex = offset;
    const match = pattern.exec(source);
    if (match) offset = pattern.lastIndex;
    return match;
  }
  function skip() {
    take(/(?:\s|\{[^}]*\})*/y);
  }
  function fail(reason) {
    const line = source.slice(0, offset).split("\n").length;
    throw new Error("Linha " + line + " — " + reason);
  }
  skip();
  if (!take(/program\s+[a-z_]\w*\s*;/iy)) fail("Esperado: program Nome;");
  skip();
  if (!take(/begin\b/iy)) fail("Esperado: begin");
  skip();
  while (!take(/end\s*\./iy)) {
    const call = take(/(writeln|write)\s*\(\s*'((?:''|[^'\r\n])*)'\s*\)/iy);
    if (!call) fail("Use Write('texto'), WriteLn('texto') ou end.");
    instructions.push(call[2].replaceAll("''", "'") + (/ln$/i.test(call[1]) ? "\n" : ""));
    skip();
    if (!take(/;/y) && !take(/(?=end\b)/iy)) fail("Falta um ponto e vírgula.");
    skip();
  }
  skip();
  if (offset !== source.length) fail("Texto inesperado após end.");
  return instructions.join("");
}

function startNitro() {
  const editor = document.querySelector("#editor");
  const menu = document.querySelector("details");
  const dialog = document.querySelector("dialog");
  const file = document.querySelector("#file");
  const message = document.querySelector("#message");
  const filename = document.querySelector("#filename");
  let saved = editor.value;
  let lastOutput = "Nenhum programa executado.";
  function position() {
    const prefix = editor.value.slice(0, editor.selectionStart);
    document.querySelector("#position").textContent =
      "Lin " + prefix.split("\n").length + "  Col " + (prefix.length - prefix.lastIndexOf("\n")) +
      (saved === editor.value ? "" : " *");
  }
  function show(title, text) {
    document.querySelector("#title").textContent = title;
    document.querySelector("#screen").textContent = text;
    dialog.showModal();
  }
  function compile(run) {
    editor.focus();
    try {
      const result = compilePascal(editor.value);
      message.textContent = "Compilação concluída. Nenhum erro.";
      if (run) {
        lastOutput = result;
        actions.output();
      }
    } catch (error) {
      message.textContent = error.message;
    }
  }
  const actions = {
    help: () => show("Nitro Pascal · Ajuda",
      "Escreva um programa com program Nome; begin ... end.\n\n" +
      "Esta versão aceita Write('texto') e WriteLn('texto'). WriteLn pula uma linha. Use duas aspas simples para escrever uma apóstrofe.\n\n" +
      "F2 baixa o arquivo .PAS. F3 abre um arquivo local. Alt+F9 verifica o código. Ctrl+F9 executa. Alt+F5 mostra a última saída. Alt+X volta ao blog."),
    output: () => show("Saída do programa", lastOutput),
    compile: () => compile(false),
    run: () => compile(true),
    open: () => file.click(),
    save() {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([editor.value], { type: "text/plain;charset=utf-8" }));
      link.download = filename.textContent.replace(/\.(pas|txt)$/i, "") + ".pas";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      message.textContent = "Download solicitado.";
      editor.focus();
    },
    exit: () => document.querySelector("nav a").click(),
  };
  file.onchange = async () => {
    const selected = file.files[0];
    if (!selected) return;
    file.value = "";
    if (selected.size > 65536) {
      message.textContent = "Abra um arquivo de até 64 KiB.";
      return;
    }
    if (saved !== editor.value && !confirm("Descartar alterações e abrir outro arquivo?")) return;
    try {
      editor.value = await selected.text();
      saved = editor.value;
      filename.textContent = selected.name;
      editor.setSelectionRange(0, 0);
      editor.focus();
      position();
      message.textContent = "Arquivo aberto.";
    } catch {
      message.textContent = "Não foi possível ler o arquivo.";
    }
  };
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-action]");
    if (button || !menu.contains(event.target)) menu.open = false;
    if (button) actions[button.dataset.action]();
  });
  const keys = { F1: "help", F2: "save", F3: "open", "Alt+F9": "compile",
    "Ctrl+F9": "run", "Alt+F5": "output", "Alt+KeyX": "exit" };
  document.addEventListener("keydown", event => {
    if (dialog.open || event.metaKey || event.shiftKey) return;
    if (event.key === "Escape") {
      menu.open = false;
      editor.focus();
    }
    const action = keys[(event.ctrlKey ? "Ctrl+" : "") + (event.altKey ? "Alt+" : "") + event.code];
    if (!action) return;
    event.preventDefault();
    menu.open = false;
    if (!event.repeat) actions[action]();
  });
  dialog.onclose = () => editor.focus();
  editor.addEventListener("input", position);
  document.addEventListener("selectionchange", position);
  position();
}

if (typeof document !== "undefined") startNitro();
if (typeof module !== "undefined") module.exports = { compilePascal };
