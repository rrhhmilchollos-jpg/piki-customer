import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

// Syntax/transpile diagnostics only; this does not certify full-app type safety.
const files = [
  "client/src/components/CheckoutBreakdown.tsx",
  "client/src/components/CodCardGuarantee.tsx",
  "client/src/lib/checkoutSafety.ts",
  "client/src/lib/orderVisibility.ts",
  "client/src/pages/Home.tsx",
];
let errors = 0;
for (const fileName of files) {
  const source = fs.readFileSync(fileName, "utf8");
  const result = ts.transpileModule(source, {
    fileName,
    reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  });
  const diagnostics = (result.diagnostics ?? []).filter((item) => item.category === ts.DiagnosticCategory.Error);
  if (diagnostics.length) {
    errors += diagnostics.length;
    console.error(ts.formatDiagnosticsWithColorAndContext(diagnostics, {
      getCanonicalFileName: (file) => file,
      getCurrentDirectory: () => path.resolve("."),
      getNewLine: () => "\n",
    }));
  } else {
    console.log(`Syntax OK: ${fileName}`);
  }
}
process.exitCode = errors ? 1 : 0;
