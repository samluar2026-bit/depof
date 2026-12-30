// Solid.js en la vista previa y al publicar: JSX compilado con babel-preset-solid (el compilador oficial)
// y empaquetado con esbuild-wasm. Las librerías del ecosistema (@solidjs/router, solid-icons, @kobalte/core…)
// se cargan de esm.sh compartiendo una sola copia de solid-js.
type SolidFile = { path: string; content: string };

const SOLID_IMPORT = /(?:from|import)\s*\(?\s*["']solid-js(?:\/[^"']*)?["']/;
const SOLID_VERSION = "1.9.21";
const SOLID_PRESET_V1 = "1.9.19";
const SOLID_PRESET_V2 = "2.0.0-rc.2";

export function usesSolid(files: SolidFile[]) {
  return files.some((file) => /\.(?:jsx|tsx)$/.test(file.path) && SOLID_IMPORT.test(file.content));
}

const escScript = (s: string) => s.replace(/<\/script/gi, "<\\/script");

/** cssHtml: etiqueta(s) de estilo ya preparadas (Tailwind 4 incluido). */
export function solidPreview(files: SolidFile[], cssHtml: string, shim: string, extraTags = "") {
  const projectFiles: Record<string, string> = Object.fromEntries(
    files.filter((file) => /\.(tsx?|jsx?|mjs|mts|css|json)$/.test(file.path)).map((file) => [file.path.replace(/^\/+/, ""), file.content]),
  );
  let dependencies: Record<string, string> = {};
  try {
    const manifest = JSON.parse(projectFiles["package.json"] ?? "{}");
    dependencies = { ...(manifest.dependencies ?? {}), ...(manifest.devDependencies ?? {}) };
  } catch { /* sin package.json: versiones por defecto */ }
  const solidVersion = (dependencies["solid-js"] ?? SOLID_VERSION).replace(/^[\^~>= ]+/, "");
  const presetVersion = (dependencies["babel-preset-solid"] ?? (solidVersion.startsWith("2") ? SOLID_PRESET_V2 : SOLID_PRESET_V1)).replace(/^[\^~>= ]+/, "");
  const sources = Object.keys(projectFiles).filter((path) => /\.(tsx|jsx)$/.test(path));
  const html = files.find((file) => file.path === "index.html")?.content ?? "";
  const htmlEntry = Array.from(html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+\.(?:tsx?|jsx?))["']/gi)).map((m) => m[1]!.replace(/^\.?\/+/, "")).find((path) => path in projectFiles);
  let entry = htmlEntry ?? sources.find((path) => /(^|\/)(index|main)\.(tsx|jsx)$/.test(path)) ?? sources.find((path) => /(^|\/)App\.(tsx|jsx)$/.test(path)) ?? sources[0]!;
  // App.tsx sin render(): se monta solo en #root.
  if (!/\brender\s*\(|\bhydrate\s*\(/.test(projectFiles[entry] ?? "") && /export\s+default/.test(projectFiles[entry] ?? "")) {
    projectFiles["__depof_solid__.tsx"] = "import { render } from 'solid-js/web';\nimport App from './" + entry + "';\nconst el = document.getElementById('root');\nif (el) render(() => <App />, el);\n";
    entry = "__depof_solid__.tsx";
  }
  const imports = {
    "solid-js": `https://esm.sh/solid-js@${solidVersion}`,
    "solid-js/": `https://esm.sh/solid-js@${solidVersion}/`,
  };
  const script = [
    "const root = document.getElementById('root');",
    "const files = " + JSON.stringify(projectFiles) + ";",
    "const versions = " + JSON.stringify(dependencies) + ";",
    "const packageUrl = (name) => { const rootName = name.startsWith('@') ? name.split('/').slice(0, 2).join('/') : name.split('/')[0]; const v = (versions[rootName] || '').replace(/^[\\^~>= ]+/, ''); return 'https://esm.sh/' + rootName + (v ? '@' + v : '') + name.slice(rootName.length) + '?external=solid-js'; };",
    "try {",
    "  const [esbuildModule, presetModule] = await Promise.all([import('https://esm.sh/esbuild-wasm@0.25.5?bundle'), import('https://esm.sh/babel-preset-solid@" + presetVersion + "?bundle')]);",
    "  const esbuild = typeof esbuildModule.initialize === 'function' ? esbuildModule : esbuildModule.default;",
    "  const solidPreset = presetModule.default || presetModule;",
    "  await esbuild.initialize({ wasmURL: 'https://unpkg.com/esbuild-wasm@0.25.5/esbuild.wasm' });",
    "  const result = await esbuild.build({",
    "    entryPoints: [" + JSON.stringify(entry) + "], bundle: true, write: false, format: 'esm', platform: 'browser', target: 'es2022', outdir: '/depof-out',",
    "    plugins: [{ name: 'depof-solid', setup(build) {",
    "      build.onResolve({ filter: /.*/ }, args => {",
    "        if (args.kind === 'entry-point') return { path: args.path, namespace: 'depof' };",
    "        if (/^solid-js(\\/|$)/.test(args.path)) return { path: args.path, external: true };",
    "        if (args.path.startsWith('.') || args.path.startsWith('@/') || args.path.startsWith('~/') || args.path.startsWith('/')) {",
    "          const raw = /^[@~]\\//.test(args.path) ? args.path.slice(2) : args.path.startsWith('/') ? args.path.slice(1) : (args.importer.includes('/') ? args.importer.split('/').slice(0, -1).join('/') + '/' : '') + args.path;",
    "          const norm = raw.split('/').reduce((p, s) => { if (s === '..') p.pop(); else if (s && s !== '.') p.push(s); return p; }, []).join('/');",
    "          const roots = /^[@~]\\//.test(args.path) ? ['src/' + norm, norm] : [norm];",
    "          const found = roots.flatMap(r => ['', '.tsx', '.ts', '.jsx', '.js', '.css', '.json', '/index.tsx', '/index.ts', '/index.jsx', '/index.js'].map(e => r + e)).find(c => c in files);",
    "          return found ? { path: found, namespace: 'depof' } : { errors: [{ text: 'No se encontró el archivo local ' + args.path }] };",
    "        }",
    "        if (/\\.css$/.test(args.path)) return { path: 'https://esm.sh/' + args.path, namespace: 'depof-css-url' };",
    "        return { path: packageUrl(args.path), external: true };",
    "      });",
    "      build.onLoad({ filter: /.*/, namespace: 'depof-css-url' }, args => ({ contents: 'const l = document.createElement(\"link\"); l.rel = \"stylesheet\"; l.href = ' + JSON.stringify(args.path) + '; document.head.appendChild(l);', loader: 'js' }));",
    "      build.onLoad({ filter: /.*/, namespace: 'depof' }, args => {",
    "        const code = files[args.path]; const ext = args.path.split('.').pop();",
    "        if (ext === 'tsx' || ext === 'jsx') return { contents: Babel.transform(code, { filename: args.path, presets: [[solidPreset, { generate: 'dom' }], ['typescript', { isTSX: true, allExtensions: true }]] }).code, loader: 'js' };",
    "        return { contents: code, loader: ext === 'ts' || ext === 'mts' ? 'ts' : ext === 'json' ? 'json' : ext === 'css' ? 'css' : 'js' };",
    "      });",
    "    }}]",
    "  });",
    "  for (const out of result.outputFiles) if (out.path.endsWith('.css')) { const s = document.createElement('style'); s.textContent = out.text; document.head.appendChild(s); }",
    "  const js = result.outputFiles.find(f => f.path.endsWith('.js'));",
    "  await import(URL.createObjectURL(new Blob([js.text], { type: 'text/javascript' })));",
    "} catch (error) {",
    "  const pre = document.createElement('pre'); pre.style.cssText = 'color:#b91c1c;padding:12px;white-space:pre-wrap';",
    "  pre.textContent = error?.stack || String(error); if (root) root.replaceChildren(pre); else document.body.appendChild(pre);",
    "}",
  ].join("\n");
  const shell = html
    ? html.replace(/<script\b(?=[^>]*\bsrc\s*=\s*["'][^"']+\.(?:tsx?|jsx?)["'])[^>]*>\s*<\/script>/gi, "")
    : '<div id="root"></div>';
  const withRoot = /id=["']root["']/.test(shell) ? shell : /<\/body>/i.test(shell) ? shell.replace(/<\/body>/i, '<div id="root"></div></body>') : shell + '<div id="root"></div>';
  const runtime = shim + extraTags + cssHtml +
    '<script src="https://unpkg.com/@babel/standalone@7.29.18/babel.min.js"></script>' +
    '<script type="importmap">' + JSON.stringify({ imports }) + "</script>" +
    '<script type="module">' + escScript(script) + "</script>";
  return /<\/body>/i.test(withRoot) ? withRoot.replace(/<\/body>/i, runtime + "</body>") : withRoot + runtime;
}
