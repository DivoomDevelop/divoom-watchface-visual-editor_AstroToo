import {moduleNames} from "../i18n/moduleNames.js";

export function serverLocale(locale) {
  const [language, country] = locale.split("-");
  return {Language:language==="zh" ? (country==="TW"?"zh-hant":"zh-hans") : language, CountryISOCode:country};
}

export function pacedApi(request) {
  let next = 0;
  const api = async (command, args) => {
    for(let n=0;;n++) {
      const now = Date.now();
      const when = Math.max(now,next);
      next = when+650;
      await new Promise(resolve=>setTimeout(resolve,when-now));
      try { return await request(command,args); }
      catch (e) {
        if (n>=5 || !/429|network|timeout|HTTP 5/i.test(e.message)) throw e;
        next = Math.max(next,Date.now()+15000*2**n);
      }
    }
  };
  return api;
}

// Transparent subclocks may have zero Width/Height and no device background.
// Keep the offset from the window origin, since layers are drawn in local coordinates.
export function layerWindow(layers) {
  let w = 0, h = 0;
  for (const layer of layers || []) {
    if (!layer) continue;
    const { x, y, w: width, h: height } = layer;
    if (![x, y, width, height].every(Number.isInteger) || width <= 0 || height <= 0) continue;
    if (x + width <= 0 || y + height <= 0) continue;
    w = Math.max(w, x + width);
    h = Math.max(h, y + height);
  }
  return w && h ? { w, h } : null;
}

export function moduleClasses(groups,locale) {
  const index = new Map();
  for (const {ID,Name} of groups) {
    const id=Number(ID);
    if (!Number.isInteger(id) || id<1000 || id>1200 || id===1100) continue;
    const label=moduleNames[locale]?.[id] || Name || String(id);
    index.set(id,{ClassifyId:id,label});
  }
  return [...index.values()];
}

export const offlineGroups = Object.entries(moduleNames["zh-CN"]).map(([ID,Name])=>({ID:Number(ID),Name}));

export async function fetchGroups(api) {
  const {GroupList} = await api("Channel/GetAppModuleListForDevice",{});
  if (!Array.isArray(GroupList) || !moduleClasses(GroupList,"zh-CN").length) throw Error("Invalid GroupList");
  return GroupList;
}
