import { compile, parseDiagnostics } from "./src/index.js";

self.onmessage = async ({ data }) => {
  try {
    const { js, diagnostics } = await compile(data);
    postMessage({ js, errors: parseDiagnostics(diagnostics) });
  } catch (error) {
    postMessage({ failure: String(error) });
  }
};
