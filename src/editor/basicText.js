// Share each display format between the live preview and the width check.
// Measure the alternatives of each field, then measure the composed line as drawn.
const formats = new Map();
function add(ids, ...parts) {
  for (const id of ids) formats.set(id, parts);
}

const range = (first, last, digits = 1) => Array.from({ length: last - first + 1 },
  (_, i) => String(first + i).padStart(digits, "0"));
const field = (values, preview = values[0]) => ({ values, preview });
const hours = range(0, 23, 2);
const minutes = range(0, 59, 2);
const hour = field(hours, d => hours[d.getHours()]);
const minute = field(minutes, d => minutes[d.getMinutes()]);
const second = field(minutes, d => minutes[d.getSeconds()]);
const day = field(range(1, 31, 2), d => String(d.getDate()).padStart(2, "0"));
const month = field(range(1, 12, 2), d => String(d.getMonth() + 1).padStart(2, "0"));
const year = field(range(2000, 2099), d => String(d.getFullYear()));
const dateSep = field(["-", "/", "."]);
const monthName = list => field(list, d => list[d.getMonth()]);
const weekName = (list, offset = 0) => field(list, d => list[(d.getDay() + offset) % 7]);
const weekdays = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" ");
const months = "January February March April May June July August September October November December".split(" ");
const shortDays = weekdays.map(s => s.slice(0, 3));
const week = weekName(shortDays.map(s => s.toUpperCase()));
const weekCN = weekName([..."天一二三四五六"].map(s => "星期" + s));
const mon = monthName(months.map(s => s.slice(0, 3).toUpperCase()));
const monMixed = monthName("Jan Feb Mar Apr May June July Aug Sept Oct Nov Dec".split(" "));

add([1, 201, 371], second);
add([2, 76, 200, 370], minute);
add([3, 199, 369], hour);
add([75], field(hours, d => hours[(d.getHours() + 8) % 24]));
add([4, 242, 533], hour, ":", minute);
add([5, 502], hour, ":", minute, ":", second);
add([500], field(hours, "09"), ":", field(minutes, "00"), "-", field(hours, "10"), ":", field(minutes, "00"));
add([15], field(["am", "pm"], d => d.getHours() < 12 ? "am" : "pm"));
add([526], field(["AM", "PM"], d => d.getHours() < 12 ? "AM" : "PM"));
add([406], field(range(0, 2), d => hour.preview(d)[0]));
add([407], field(range(0, 9), d => hour.preview(d)[1]));
add([408], field(range(0, 5), d => minute.preview(d)[0]));
add([409], field(range(0, 9), d => minute.preview(d)[1]));
add([466], field(range(0, 5), d => second.preview(d)[0]));
add([467], field(range(0, 9), d => second.preview(d)[1]));
add([176, 204], field(hours, "06"), ":", field(minutes, "08"));
add([177], field(hours, "18"), ":", field(minutes, "42"));
add([179, 520], field(hours, "10"), ":", field(minutes, "00"));
add([205], field(hours, "01"), "h:", field(minutes, "25"), "m");
add([311], field(hours, d => hours[23 - d.getHours()]));
add([312], field(minutes, d => minutes[59 - d.getMinutes()]));
add([313], field(range(1, 60, 2), d => String(60 - d.getSeconds()).padStart(2, "0")));
add([427], field(range(1, 60, 2), d => String(60 - d.getMinutes()).padStart(2, "0")));
add([109, 202, 203, 360, 361, 362, 363], field(range(0, 366), "12"));
add([476], "Now");
[477, 478, 479, 485].forEach((id, i) => add([id],
  field(hours, d => hours[(d.getHours() + i + 1) % 24]), ":00", field(["", "AM", "PM"])));

add([6], weekName(shortDays.map(s => s.slice(0, 2).toUpperCase())));
add([7], year);
add([8], day);
add([9], month);
add([12, 377], weekCN);
add([27], mon);
add([31], weekName(weekdays.map(s => s.toUpperCase())));
add([36], month, dateSep, year);
add([37], week);
add([39], mon, field([".", "/", "-"]), day);
add([53], day, dateSep, mon, dateSep, year);
add([153], year, dateSep, month, dateSep, day);
add([156], month, field(["/", "-", "."]), day);
add([158], year, dateSep, mon);
add([159], day, ".", week);
add([169], "Today");
add([170], weekName(shortDays));
add([180], monthName(months.map(s => s.toUpperCase())));
add([193], month, dateSep, day, dateSep, year);
add([194], monMixed);
add([195], weekName(shortDays.map(s => s.slice(0, 2))));
add([196], field(range(0, 99, 2), d => String(d.getFullYear()).slice(-2)));
[213, 214].forEach((id, i) => add([id], weekName(week.values, i + 1)));
[215, 216].forEach((id, i) => add([id], field(day.values, d => {
  const next = new Date(d);
  next.setDate(next.getDate() + i + 1);
  return day.preview(next);
})));
add([244], weekName(weekdays));
add([259], weekName(weekdays), ",", monMixed, " ", day);
add([337], monthName("JA FE MR AP MY JN JL AU SE OC NO DE".split(" ")));
add([341], monthName(months));
add([343], mon, "-", day, "-", week);
add([365], year, ".", month, ".", day);
add([378], month, "月", day, "日");
add([384], month, "月", day, "日 ", weekCN);
add([468], weekName(weekdays), ",", monthName(months), " ", day);
add([535], monthName("一 二 三 四 五 六 七 八 九 十 十一 十二".split(" ").map(s => s + "月")));
[80, 84, 88, 92, 303, 304].forEach((id, i) => add([id], weekName(shortDays, i + 1)));
[379, 380, 381, 382, 383].forEach((id, i) => add([id], weekName([..."日一二三四五六"].map(s => "周" + s), i)));

// AstroToo divoom_disp_clock.c weather_text_map and numeric formats.
// Reserve a sign and two digits or a three-digit Fahrenheit reading.
const celsius = range(-99, 99, 2);
const fahrenheit = range(-99, 199, 2);
const forecast = field([...celsius.map(v => v + "°"), ...fahrenheit.map(v => v + "f")], "23°");
add([19, 33], field(range(0, 99, 2), "45"));
add([166], field(range(0, 99, 2), "45"), "dB");
add([32], field(fahrenheit, "23"));
add([254, 486, 487, 488, 489], field(fahrenheit, "23"), "°");
add([339], field([...celsius.map(v => v + "°C"), ...fahrenheit.map(v => v + "°F")], "23°C"));
add([82, 83, 86, 87, 90, 91, 94, 95, 96, 97, 299, 300, 301, 302], forecast);
add([238], "H:", forecast);
add([239], "L:", forecast);
add([157, 255, 256, 257, 258, 305, 306], field(forecast.values, "15°"), " ~ ", forecast);
add([54], field(["Sunny", "Few clouds", "Scattered clouds", "Cloudy", "Overcast", "Shower",
  "Thunder", "Rainy", "Snow", "Sleet", "Haze", "Fog", "Dust", "Storm", "Clear", "Drizzle", "Heavy Rain", "Light Rain"]));
add([376], field("晴 少云 晴转多云 多云 阴 阵雨 雷雨 雨 雪 雨夹雪 雾霾 大雾 扬尘 暴风 晴朗 毛毛雨 大雨 小雨".split(" ")));
add([147], field(range(0, 399), "5"), field(["m/s", "km/h", "mph", "kt"]));
add([338], field(range(0, 99), "5"));
add([148], field(range(1, 9), "8"), ".", field(range(0, 99, 2), "50"), "KM");
add([149], field(range(0, 100), "50"), "%");
add([342], field(range(0, 100), "50"));
add([340], field(range(800, 1100), "1013"), "hPa");

export function hasBasicText(disp) {
  return formats.has(disp);
}

export function basicText(disp, now) {
  return formats.get(disp)?.map(part => {
    if (typeof part === "string") return part;
    return typeof part.preview === "function" ? part.preview(now) : part.preview;
  }).join("") ?? null;
}

export function widestBasicText(disp, measure) {
  const parts = formats.get(disp);
  if (!parts) return null;
  return parts.map(part => {
    if (typeof part === "string") return part;
    let widest = "", width = -Infinity;
    for (const value of part.values) {
      const size = measure(value);
      // Prefer 23:59 over 00:00 when the font has tabular digits.
      if (size > width || (size === width && (part.values === hours || part.values === minutes))) {
        width = size;
        widest = value;
      }
    }
    return widest;
  }).join("");
}
