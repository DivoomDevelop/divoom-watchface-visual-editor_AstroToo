import { requestHelpCopy } from "../i18n/request-help.js";

export function getRequestHelpCopy(locale) {
  return requestHelpCopy[locale] ?? requestHelpCopy["en-US"];
}

function renderInlineCode(node, text) {
  const parts = text.split(/`([^`]+)`/);
  node.replaceChildren(...parts.map((part, index) => {
    if (index % 2 === 0) return part;
    const code = document.createElement("code");
    code.textContent = part;
    return code;
  }));
}

function renderMapping(body, copy, dispNames) {
  const dispByName = new Map(Object.entries(dispNames).map(([disp, name]) => [name, disp]));
  body.replaceChildren();
  const addRow = (field, element, purpose) => {
    const row = body.insertRow();
    renderInlineCode(row.insertCell(), `\`${field}\``);
    renderInlineCode(row.insertCell(), `\`${element}\``);
    row.insertCell().textContent = dispByName.get(element);
    row.insertCell().textContent = purpose;
  };

  addRow("AppName", "APP_TITLE", copy.appName);
  addRow("DispData[0/1].AppData", "APP_CON_DATA", copy.cycleMapping);
  for (let index = 0; index < 40; index++) {
    const slot = index + 1;
    if (slot <= 3) {
      addRow(`DispData[${index}].AppTitle`, `APP_ITEM_NAME${slot}`, copy.titleSlot.replace("{n}", slot));
    }
    addRow(`DispData[${index}].AppData`, `APP_ITEM_DATA${slot}`, copy.dataSlot.replace("{n}", slot));
  }
}

export function renderRequestHelp(dialog, locale, dispNames) {
  const copy = getRequestHelpCopy(locale);
  for (const node of dialog.querySelectorAll("[data-help]")) {
    renderInlineCode(node, copy[node.dataset.help]);
  }

  const { environment, temperature, humidity, city, shenzhen, myData } = copy.sample;
  const readings = [
    { AppTitle: temperature, AppData: "23°C" },
    { AppTitle: humidity, AppData: "62%" }
  ];
  const examples = {
    lan: {
      Command: "Device/UpdatePCParaInfo",
      ReturnCode: 0,
      DeviceId: 123456789,
      ClockId: 12345,
      AppName: environment,
      DispData: readings
    },
    url: {
      AppName: myData,
      DispData: [...readings, { AppTitle: city, AppData: shenzhen }]
    },
    cycle: {
      AppName: environment,
      DispData: readings.map(({ AppTitle, AppData }) => ({ AppTitle, AppData: `${AppTitle} ${AppData}` }))
    }
  };
  for (const [example, payload] of Object.entries(examples)) {
    dialog.querySelector(`#request-help-${example}-json`).textContent = JSON.stringify(payload, null, 2);
  }
  renderMapping(dialog.querySelector("#request-help-mapping"), copy, dispNames);
}
