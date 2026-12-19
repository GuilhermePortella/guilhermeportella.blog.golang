"use strict";

const assets = new URL("../", document.currentScript.src);

function compilePascal(source) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("vendor/pas2js/compiler.js", assets), { type: "module" });
    const timer = setTimeout(() => fail("Tempo de compilação esgotado."), 30000);
    function stop() {
      clearTimeout(timer);
      worker.terminate();
    }
    function fail(reason) {
      stop();
      reject(new Error(reason));
    }
    worker.onerror = () => fail("Não foi possível carregar o compilador.");
    worker.onmessage = ({ data }) => {
      stop();
      if (data.js) return resolve(data.js);
      const error = data.errors?.find(e => ["error", "fatal"].includes(e.severity));
      reject(new Error(error ? `Linha ${error.line}, coluna ${error.column} — ${error.message}`
        : data.failure || "Erro de compilação."));
    };
    worker.postMessage(source);
  });
}

function executePascal(js) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.sandbox = "allow-scripts";
    const channel = new MessageChannel();
    function finish({ output, failure }) {
      clearTimeout(timer);
      channel.port1.close();
      frame.remove();
      if (failure) reject(new Error(failure));
      else resolve(output);
    }
    const timer = setTimeout(() => finish({ failure: "Tempo de execução esgotado." }), 5000);
    channel.port1.onmessage = e => finish(e.data);
    frame.onload = () => frame.contentWindow.postMessage(js, "*", [channel.port2]);
    frame.srcdoc = `<meta http-equiv="Content-Security-Policy"
      content="default-src 'none'; script-src 'self'; worker-src blob:">
      <script src="${new URL("js/nitro-runner.js", assets)}"></script>`;
    document.body.append(frame);
  });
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
  let busy = false;
  async function compile(run) {
    if (busy) return;
    if (new Blob([editor.value]).size > 65536) {
      message.textContent = "O programa excede 64 KiB.";
      return;
    }
    busy = true;
    message.textContent = "Compilando com Pas2JS…";
    editor.focus();
    try {
      const result = await compilePascal(editor.value);
      message.textContent = "Compilação concluída. Nenhum erro.";
      if (run) {
        message.textContent = "Executando…";
        lastOutput = await executePascal(result);
        message.textContent = "Execução concluída.";
        actions.output();
      }
    } catch (error) {
      message.textContent = error.message;
    } finally {
      busy = false;
    }
  }
  const actions = {
    help: () => show("Nitro Pascal · Ajuda",
      "Escreva um programa com program Nome; begin ... end.\n\n" +
      "Pas2JS aceita variáveis, cálculos e laços. Use WriteLn para exibir resultados. Limites de 64 KiB de código e 2 segundos de execução.\n\n" +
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

startNitro();
