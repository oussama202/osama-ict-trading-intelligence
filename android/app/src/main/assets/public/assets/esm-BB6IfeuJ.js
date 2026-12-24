const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/web-4NRxwF9f.js","assets/index-CNfuEWhr.js","assets/index-BMRlUpEy.css"])))=>i.map(i=>d[i]);
import { r as registerPlugin, t as __vitePreloadThunk } from "./index-CNfuEWhr.js";
// node_modules/@capacitor/splash-screen/dist/esm/index.js
var SplashScreen = registerPlugin("SplashScreen", { web: () => __vitePreloadThunk(() => import("./web-4NRxwF9f.js").then((m) => () => new m.SplashScreenWeb()), __vite__mapDeps([0,1,2])) });
export { SplashScreen };
