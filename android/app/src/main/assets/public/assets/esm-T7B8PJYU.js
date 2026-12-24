const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/web-DJFqhdH6.js","assets/index-CNfuEWhr.js","assets/index-BMRlUpEy.css"])))=>i.map(i=>d[i]);
import { r as registerPlugin, t as __vitePreloadThunk } from "./index-CNfuEWhr.js";
// node_modules/@capacitor/network/dist/esm/index.js
var Network = registerPlugin("Network", { web: () => __vitePreloadThunk(() => import("./web-DJFqhdH6.js").then((m) => () => new m.NetworkWeb()), __vite__mapDeps([0,1,2])) });
export { Network };
