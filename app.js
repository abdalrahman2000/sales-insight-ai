const SAMPLE = `date,product,customer,quantity,price
2026-08-03,بسكويت كلاسيك,ماركت أ,120,2.5
2026-08-14,ويفر شوكولا,ماركت ب,80,3.1
2026-09-02,بسكويت كلاسيك,ماركت ب,150,2.5
2026-09-19,شيبس حار,ماركت أ,60,1.8
2026-10-05,ويفر شوكولا,ماركت ج,200,3.1
2026-10-21,شيبس حار,ماركت ج,90,1.8
2026-11-07,بسكويت كلاسيك,ماركت أ,40,2.5
2026-11-18,ويفر شوكولا,ماركت أ,30,3.1`;

const $ = id => document.getElementById(id);
let stats = null;

const MONTHS_AR = ["كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران",
  "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول"];

// "2026-09" -> "أيلول 2026"
function monthLabel(key) {
  const m = key.match(/^(\d{4})-(\d{2})$/);
  if (!m) return key;
  return `${MONTHS_AR[+m[2] - 1]} ${m[1]}`;
}

// ---------- parsing helpers (shared by Excel, Word and CSV) ----------

// Normalize an Arabic/English header cell so spelling variants match.
function normHeader(h) {
  return String(h == null ? "" : h)
    .replace(/[ً-ْ]/g, "")          // Arabic diacritics
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const HEADER_SYNONYMS = {
  customer: ["customer", "اسم العميل", "العميل", "اسم الزبون", "الزبون", "الاسم"],
  product: ["product", "item", "المادة", "الصنف", "اسم المادة", "اسم الصنف", "المنتج"],
  quantity: ["quantity", "qty", "الكمية"],
  value: ["value", "amount", "total", "revenue", "sales", "القيمة", "المبلغ", "الصافي", "المبيعات", "الإجمالي"],
  price: ["price", "unit price", "السعر", "سعر الوحدة"],
  date: ["date", "التاريخ"],
};

// Map column index -> field for one candidate header row.
function detectColumnMap(headerCells) {
  const map = {};
  let matched = 0;
  const used = new Set();
  headerCells.forEach((h, i) => {
    const n = normHeader(h);
    if (!n) return;
    for (const [field, syns] of Object.entries(HEADER_SYNONYMS)) {
      if (used.has(field)) continue;
      const hit = syns.some(s => {
        const ns = normHeader(s);
        return n === ns || (n.length > 2 && ns.length > 2 && n.includes(ns));
      });
      if (hit) { map[i] = field; used.add(field); matched++; break; }
    }
  });
  return { map, matched };
}

// Parse a number that may be a JS number, "569,143,286.50", or Arabic-Indic digits.
function parseNum(v) {
  if (v == null || v === "") return NaN;
  if (typeof v === "number") return v;
  const s = String(v).trim()
    .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
    .replace(/٫/g, ".")
    .replace(/[,،\s]/g, "");
  const n = parseFloat(s);
  return isNaN(n) ? NaN : n;
}

// Reports like "الزبائن الأكثر حركة" carry a period line
// "اعتباراً من 1-9-2026 ولغاية 30-9-2026": use its end date as the rows' date.
function detectPeriodDate(aoa) {
  const text = aoa.slice(0, 10).flat().filter(c => c != null).join(" ")
    .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
  const dmY = /(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4})/g;
  let m, last = null, afterGhaya = null;
  while ((m = dmY.exec(text))) {
    last = m;
    if (/ولغاية\s*$/.test(text.slice(0, m.index))) afterGhaya = m;
  }
  const pick = afterGhaya || last;
  if (!pick) return "";
  return `${pick[3]}-${pick[2].padStart(2, "0")}-${pick[1].padStart(2, "0")}`;
}

// A cell like "6-مستودع سيارة زينب" names the warehouse; used as product fallback.
function detectWarehouse(aoa) {
  for (const row of aoa.slice(0, 10)) {
    for (const c of row || []) {
      if (typeof c !== "string") continue;
      const m = c.match(/مستودع\s+(.+)/);
      if (m && m[1].trim().length > 1) return m[1].split(" - ")[0].trim();
    }
  }
  return "";
}

// Turn an array-of-arrays (Excel sheet or Word table) into row objects.
// ctx carries document-level fallbacks (period date, warehouse) for Word tables.
function rowsFromAOA(aoa, ctx) {
  let best = { idx: -1, matched: 0, map: {} };
  for (let i = 0; i < Math.min(aoa.length, 20); i++) {
    const { map, matched } = detectColumnMap(aoa[i] || []);
    if (matched > best.matched) best = { idx: i, matched, map };
  }
  if (best.idx < 0 || best.matched < 2) return [];
  const fields = Object.values(best.map);
  if (!fields.includes("customer")) return [];
  if (!fields.includes("value") && !fields.includes("quantity")) return [];

  const defDate = detectPeriodDate(aoa) || (ctx && ctx.defDate) || "";
  const wh = detectWarehouse(aoa) || (ctx && ctx.wh) || "";
  const rows = [];
  for (let i = best.idx + 1; i < aoa.length; i++) {
    const cells = aoa[i] || [];
    const rec = { date: defDate, product: wh, customer: "", quantity: NaN, price: NaN, value: NaN };
    for (const [ci, field] of Object.entries(best.map)) {
      const v = cells[+ci];
      if (v == null || v === "") continue;
      if (field === "quantity" || field === "price" || field === "value") rec[field] = parseNum(v);
      else if (!rec[field]) rec[field] = String(v).trim();
    }
    if (!rec.customer) continue;                                    // skips blank and totals rows
    if (/^(المجموع|الاجمالي|الإجمالي|total)/i.test(rec.customer)) continue;
    if (isNaN(rec.value) && isNaN(rec.quantity)) continue;
    rows.push(rec);
  }
  return rows;
}

// Parse CSV (supports quoted fields) into row objects.
function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  const split = l => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || [])
    .map(c => c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"').trim());
  const aoa = lines.map(split);
  const rows = rowsFromAOA(aoa);
  if (rows.length) return rows;
  // Fallback: fixed English column order
  const head = aoa[0].map(h => h.toLowerCase());
  return aoa.slice(1).map(v => {
    const o = {};
    head.forEach((h, i) => o[h] = v[i]);
    return o;
  });
}

function compute(rows) {
  const sum = (map, k, v) => map[k] = (map[k] || 0) + v;
  const byP = {}, byC = {}, byM = {};
  let revenue = 0, units = 0;
  for (const r of rows) {
    const q = parseFloat(r.quantity), p = parseFloat(r.price), val = parseFloat(r.value);
    let rev;
    if (!isNaN(val)) rev = val;                        // reports carry a ready value column
    else if (!isNaN(q) && !isNaN(p)) rev = q * p;
    else continue;
    revenue += rev;
    if (!isNaN(q)) units += q;
    sum(byP, r.product || "غير محدد", rev);
    sum(byC, r.customer || "غير محدد", rev);
    sum(byM, (r.date || "").slice(0, 7) || "?", rev);
  }
  const top = m => Object.entries(m).sort((a, b) => b[1] - a[1]);
  return { orders: rows.length, revenue, units, products: top(byP), customers: top(byC),
           months: Object.entries(byM).sort() };
}

const money = n => n.toLocaleString("en-US", { maximumFractionDigits: 0 });

function bars(el, entries, labelFn) {
  const max = Math.max(...entries.map(e => e[1]), 1);
  el.innerHTML = "";
  entries.slice(0, 8).forEach(([k, v]) => {
    const row = document.createElement("div");
    row.className = "row";
    const name = document.createElement("span"); name.textContent = labelFn ? labelFn(k) : k;
    const bar = document.createElement("div"); bar.className = "bar"; bar.style.width = (v / max * 100) + "%";
    const val = document.createElement("span"); val.textContent = money(v);
    row.append(name, bar, val);
    el.append(row);
  });
}

function render(s) {
  $("kpis").innerHTML = "";
  [["المبيعات", money(s.revenue)], ["الكمية", money(s.units)], ["السجلات", s.orders],
   ["متوسط السجل", money(s.revenue / (s.orders || 1))]].forEach(([l, v]) => {
    const d = document.createElement("div"); d.className = "kpi";
    d.innerHTML = "<span></span><b></b>";
    d.children[0].textContent = l; d.children[1].textContent = v;
    $("kpis").append(d);
  });
  bars($("products"), s.products);
  bars($("customers"), s.customers);
  bars($("months"), s.months, monthLabel);
  $("results").classList.remove("hidden");
  $("aiCard").classList.remove("hidden");
}

function finishImport(rows, sourceName) {
  stats = compute(rows);
  render(stats);
  $("status").textContent = `تم تحميل ${rows.length} سجل من ${sourceName}`;
}

function analyze() {
  try {
    const rows = parseCSV($("paste").value);
    if (!rows.length) throw new Error("لا توجد سجلات");
    finishImport(rows, "البيانات الملصقة");
  } catch (e) { alert("تعذّرت قراءة البيانات: " + e.message); }
}

$("file").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f) return;
  const ext = (f.name.split(".").pop() || "").toLowerCase();
  try {
    if (ext === "csv" || ext === "txt") {
      $("paste").value = await f.text();
      analyze();
    } else if (ext === "xlsx" || ext === "xls") {
      const wb = XLSX.read(await f.arrayBuffer());
      let all = [];
      for (const name of wb.SheetNames) {
        const aoa = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null });
        all = all.concat(rowsFromAOA(aoa));
      }
      if (!all.length) throw new Error("لم يُعثر على جدول بأعمدة مثل اسم العميل / الكمية / القيمة");
      finishImport(all, f.name);
    } else if (ext === "docx") {
      const { value: html } = await mammoth.convertToHtml({ arrayBuffer: await f.arrayBuffer() });
      const doc = new DOMParser().parseFromString(html, "text/html");
      // Word reports put the period/warehouse line above the table, not inside it
      let headText = "";
      for (const el of doc.body.children) { if (el.tagName === "TABLE") break; headText += " " + el.textContent; }
      const ctx = { defDate: detectPeriodDate([[headText]]), wh: detectWarehouse([[headText]]) };
      let all = [];
      doc.querySelectorAll("table").forEach(t => {
        const aoa = [...t.rows].map(r => [...r.cells].map(c => c.textContent.trim()));
        all = all.concat(rowsFromAOA(aoa, ctx));
      });
      if (!all.length) throw new Error("لم يُعثر على جدول بيانات في ملف الوورد");
      finishImport(all, f.name);
    } else {
      alert("نوع الملف غير مدعوم. استخدم إكسل (.xlsx) أو وورد (.docx) أو CSV.");
    }
  } catch (err) { alert("تعذّرت قراءة الملف: " + err.message); }
});
$("sample").onclick = () => { $("paste").value = SAMPLE; analyze(); };
$("analyze").onclick = analyze;

$("key").value = localStorage.getItem("sia_key") || "";

$("ask").onclick = async () => {
  const key = $("key").value.trim();
  if (!key || !stats) return alert("حلّل البيانات وأدخل مفتاح API أولاً.");
  localStorage.setItem("sia_key", key);
  $("ai").textContent = "جارٍ التفكير...";
  const summary = JSON.stringify({ revenue: stats.revenue, units: stats.units, orders: stats.orders,
    topProducts: stats.products.slice(0, 5), topCustomers: stats.customers.slice(0, 5), monthly: stats.months });
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      body: JSON.stringify({ model: $("model").value, messages: [
        { role: "system", content: "أنت محلل مبيعات. اكتب بالعربية ملخصاً قصيراً، ثم ثلاث ملاحظات مهمة، ثم ثلاث خطوات عملية مقترحة لمدير مبيعات." },
        { role: "user", content: summary }] })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || res.statusText);
    $("ai").textContent = data.choices[0].message.content;
  } catch (e) { $("ai").textContent = "خطأ: " + e.message; }
};
