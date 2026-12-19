// Runs in a sandboxed frame with an opaque origin, separate from the blog.
window.addEventListener("message", event => {
  if (event.source !== parent || typeof event.data !== "string") return;
  const port = event.ports[0];
  const code = `
    let output = "";
    console.log = (...args) => {
      output += args.join(" ") + "\\n";
      if (output.length > 65536) throw Error("Limite de saída excedido.");
    };
    ${event.data}
    rtl.run();
    postMessage(output);
  `;
  const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
  const worker = new Worker(url);
  function finish(result) {
    worker.terminate();
    URL.revokeObjectURL(url);
    clearTimeout(timer);
    port.postMessage(result);
  }
  const timer = setTimeout(() => finish({ failure: "Tempo de execução esgotado." }), 2000);
  worker.onmessage = ({ data }) => finish(typeof data === "string" && data.length <= 65536
    ? { output: data } : { failure: "Saída inválida ou muito longa." });
  worker.onerror = e => finish({ failure: e.message || "Erro de execução." });
}, { once: true });
