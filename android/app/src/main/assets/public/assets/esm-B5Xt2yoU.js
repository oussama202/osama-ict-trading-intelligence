const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/web-BhE5D3Vz.js","assets/index-CNfuEWhr.js","assets/index-BMRlUpEy.css"])))=>i.map(i=>d[i]);
import { r as registerPlugin, t as __vitePreloadThunk } from "./index-CNfuEWhr.js";
// node_modules/@capacitor/local-notifications/dist/esm/definitions.js
/**
* Day of the week. Used for scheduling notifications on a particular weekday.
*/
var Weekday;
(function(Weekday) {
	Weekday[Weekday["Sunday"] = 1] = "Sunday";
	Weekday[Weekday["Monday"] = 2] = "Monday";
	Weekday[Weekday["Tuesday"] = 3] = "Tuesday";
	Weekday[Weekday["Wednesday"] = 4] = "Wednesday";
	Weekday[Weekday["Thursday"] = 5] = "Thursday";
	Weekday[Weekday["Friday"] = 6] = "Friday";
	Weekday[Weekday["Saturday"] = 7] = "Saturday";
})(Weekday || (Weekday = {}));
// node_modules/@capacitor/local-notifications/dist/esm/index.js
var LocalNotifications = registerPlugin("LocalNotifications", { web: () => __vitePreloadThunk(() => import("./web-BhE5D3Vz.js").then((m) => () => new m.LocalNotificationsWeb()), __vite__mapDeps([0,1,2])) });
export { LocalNotifications };
