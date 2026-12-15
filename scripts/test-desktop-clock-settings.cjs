const assert = require("node:assert/strict");
const test = require("node:test");
const logic = import("../src/editor/clockSettings.js");
const item = (disp=49) => ({disp,x:0,y:0,w:160,h:120,item_id:disp===261?"SubClockId_1":"row"});
test("slot 20 fits, slot 21 refused, deletion leaves stable keys", async()=>{
  const {assignSlot,problems,syncSettings}=await logic;
  const cfg={ItemList:[]};
  function insert(){
    const row=item(261);
    assignSlot(cfg.ItemList,row);
    cfg.ItemList.push(row);
    syncSettings(cfg,{ItemId:row.item_id,ItemName:"a.webp",ItemType:1000,ItemValue:"123",ItemValueName:"A",ItemValueS:["0"]});
  }
  for(let i=0;i<20;i++)insert();
  assert.equal(cfg.AppNum,1);
  assert.deepEqual(problems(cfg),[]);
  assert.throws(insert,/20/);
  cfg.ItemList.shift();
  insert();
  assert.equal(cfg.ItemList[0].item_id,"SubClockId_2");
  assert.equal(cfg.ItemList.at(-1).item_id,"SubClockId_1");
  assert.equal(cfg.AppList[0].ItemList.length,20);
});
test("text channels, album separation, encoding, changes and clearing",async()=>{
  const {definition,syncSettings,appFields}=await logic;
  for(const [d,key] of [[49,"UserMessage"],[291,"UserMessage1"],[410,"UserMessage"],[419,"UserMessage10"],[453,"UserMessage16"],[394,"PhotoAlbumId3"],[447,"PhotoAlbumId2"],[444,"PhotoAlbumId21"]])
    assert.equal(definition(d).key,key);
  const c={ItemList:[item(),item(410)],NameCn:"test"};
  const row={ItemId:"UserMessage",ItemName:"Text",ItemType:0,ItemValue:"中文&50%=\n"};
  syncSettings(c,row);
  const saved=structuredClone(c);
  saved.AppList[0].AppID=99;
  assert.equal(new URLSearchParams(c.AppList[0].Config).get("UserMessage"),row.ItemValue);
  assert.deepEqual(appFields(c,saved),{});
  syncSettings(c,{...row,ItemValue:"changed"});
  assert.equal(appFields(c,saved).AppList[0].AppID,99);
  assert.equal(appFields(c).AppList[0].AppID,0);
  c.ItemList.pop();syncSettings(c);assert.equal(c.AppNum,1);
  c.ItemList=[];assert.deepEqual(appFields(c,saved),{AppList:[],AppNum:0});
});
test("bounds across four edges, rotation, invalid size, suggested correction",async()=>{
  const {problems}=await logic;
  for(const d of [4,49,234,261,131]){
    const check=patch=>problems({ItemList:[{...item(d),...patch}]}).filter(x=>!x.message.includes("请完成"));
    assert.deepEqual(check({x:320,y:360}),[]);
    for(const patch of [{x:-1},{x:321},{y:-1},{y:361},{angle:90}]) {
      const bad=check(patch);
      assert.equal(bad.length,1);
      assert.deepEqual(check({...patch,...bad[0].fix}),[]);
    }
    assert.equal(check({w:481}).length,1);
    assert.equal(check({h:0}).length,1);
  }
});

test("dedicated templates and extra APP entries survive ordinary edits",async()=>{
  const {syncSettings,appFields}=await logic;
  for (const AppList of [
    [{DivoomAppType:9,ItemList:[{ItemId:"Special"}]}],
    [{DivoomAppType:0,ItemList:[{ItemId:"Other"}]}],
    [{AppID:12, ItemList:[{ItemId:"UserMessage"}]}, {AppID:13}]
  ]) {
    const config={AppList,ItemList:[item(4)]}, original=structuredClone(config);
    syncSettings(config);
    assert.deepEqual(appFields(config),{});
    assert.throws(()=>syncSettings(config,{ItemId:"UserMessage",ItemType:0,ItemValue:"x"}));
    assert.deepEqual(config,original);
  }
});

test("style settings preserve the device item ID, and removing them restores the URL",async()=>{
  const {syncSettings,appFields}=await logic;
  const config={ItemList:[{...item(236),item_id:"TimeStyle_1"}],RequestUrlAddr:"https://example.org",RequestTime:30,
    AppList:[{DivoomAppType:33,AppID:1}]};
  syncSettings(config,{ItemId:"TimeStyle_1",ItemType:43,ItemValue:"4"});
  assert.equal(appFields(config).AppList[0].Config,"&TimeStyle_1=4");
  config.ItemList=[];
  syncSettings(config);
  assert.equal(config.AppList[0].DivoomAppType,33);
  assert.equal(config.AppList[0].UrlInfo,config.RequestUrlAddr);
});

test("transparent subclocks use layer extents from the window origin when sizes are missing",async()=>{
  const {layerWindow}=await import("../src/editor/componentCatalog.js");
  assert.deepEqual(layerWindow([
    {x:7,y:0,w:80,h:22}, {x:284,y:3,w:90,h:22}, {x:380,y:11,w:12,h:8}
  ]),{w:392,h:25});
  assert.deepEqual(layerWindow([{x:-3,y:5,w:120,h:22}]),{w:117,h:27});
  assert.equal(layerWindow([null,{x:10,y:30,w:0,h:12},{x:-30,y:0,w:20,h:10}]),null);
  assert.equal(layerWindow([]),null);
});

test("all 18 editor locales cover all 118 module names",async()=>{
  const {moduleNames}=await import("../src/i18n/moduleNames.js");
  const {moduleClasses,offlineGroups}=await import("../src/editor/componentCatalog.js");
  assert.equal(Object.keys(moduleNames).length,18);
  assert.equal(offlineGroups.length,118);
  for (const [locale,names] of Object.entries(moduleNames)) {
    const classes=moduleClasses(offlineGroups,locale);
    assert.equal(classes.length,118);
    for(const c of classes)assert.ok(names[c.ClassifyId]?.trim() && c.label===names[c.ClassifyId]);
  }
});

test("device sync restores settings once without replacing a user's local design",async()=>{
  const {syncDeviceWatchfaces}=await import("../src/editor/deviceWatchfaceSync.js");
  const rows=[], apps=[{AppID:44,ItemList:[{ItemId:"SubClockId_1",ItemType:1009,ItemValue:"352"}]}];
  const options={deviceId:123456,storeJson:async()=>({ClockList:[{ClockId:61234,ItemList:[item(261)]}]}),
    list:()=>rows,save:async r=>rows.push(r),loadSettings:async()=>apps};
  assert.equal((await syncDeviceWatchfaces(options)).imported,1);
  assert.deepEqual(rows[0].config.AppList,apps);
  rows[0].config.ItemList[0].x=71;
  assert.equal((await syncDeviceWatchfaces(options)).imported,0);
  assert.equal(rows[0].config.ItemList[0].x,71);
});
