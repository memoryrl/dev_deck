// 프롬프트 결과물을 실행하는 격리 화면(public/live/react.html)을 만든다.
// 설치된 React 파일을 그대로 묶으므로 React를 올리면 다음 dev/build 때 함께 바뀐다.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"

const require = createRequire(import.meta.url)
const reactDomRequire = createRequire(require.resolve("react-dom/package.json"))
const file = (req, pkg, name) => readFileSync(join(dirname(req.resolve(`${pkg}/package.json`)), "cjs", name), "utf8")

const modules = {
  react: file(require, "react", "react.production.js"),
  "react/jsx-runtime": file(require, "react", "react-jsx-runtime.production.js"),
  scheduler: file(reactDomRequire, "scheduler", "scheduler.production.js"),
  "react-dom": file(require, "react-dom", "react-dom.production.js"),
  "react-dom/client": file(require, "react-dom", "react-dom-client.production.js"),
}

const defs = Object.entries(modules)
  .map(([name, code]) => `${JSON.stringify(name)}:function(require,module,exports){${code}\n}`)
  .join(",\n")

const script = `(()=>{
const process={env:{NODE_ENV:"production"}},defs={${defs}},loaded={};
function require(name){
  if(loaded[name])return loaded[name].exports;
  if(!defs[name])throw new Error("module not available: "+name);
  const module=loaded[name]={exports:{}};
  defs[name](require,module,module.exports);
  return module.exports;
}
const report=(type)=>parent.postMessage({source:"devdeck-live",type},"*");
let started=false;
addEventListener("message",(event)=>{
  if(event.source!==parent||started||typeof event.data?.code!=="string")return;
  started=true;
  try{
    const module={exports:{}};
    new Function("require","module","exports",event.data.code)(require,module,module.exports);
    const root=require("react-dom/client").createRoot(document.getElementById("root"),{
      onUncaughtError(error){console.error(error);report("error")}
    });
    root.render(require("react").createElement(module.exports.default));
  }catch(error){console.error(error);report("error")}
});
report("ready");
})()`
  // HTML 파서가 스크립트를 중간에 끊지 않게 한다.
  .replace(/<\/script/gi, "<\\/script")
  .replace(/<!--/g, "<\\!--")

const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>실행 화면</title><style>html,body{margin:0}</style></head><body><div id="root"></div><script>${script}</script></body></html>
`

const out = join(dirname(import.meta.dirname), "public", "live")
mkdirSync(out, { recursive: true })
writeFileSync(join(out, "react.html"), html)
console.log(`[live] public/live/react.html (${Math.round(html.length / 1024)}KB)`)
