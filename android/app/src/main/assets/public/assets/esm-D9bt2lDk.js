const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/web-B_gsaNWZ.js","assets/index-CNfuEWhr.js","assets/index-BMRlUpEy.css"])))=>i.map(i=>d[i]);
import { r as registerPlugin, t as __vitePreloadThunk } from "./index-CNfuEWhr.js";
// node_modules/@capacitor/app/dist/esm/index.js
var App = registerPlugin("App", { web: () => __vitePreloadThunk(() => import("./web-B_gsaNWZ.js").then((m) => () => new m.AppWeb()), __vite__mapDeps([0,1,2])) });
export { App };
