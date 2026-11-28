const SAMPLE = `date,product,customer,quantity,price
2026-08-03,Biscuits Classic,Market A,120,2.5
2026-08-14,Wafer Choco,Market B,80,3.1
2026-09-02,Biscuits Classic,Market B,150,2.5
2026-09-19,Chips Spicy,Market A,60,1.8
2026-10-05,Wafer Choco,Market C,200,3.1
2026-10-21,Chips Spicy,Market C,90,1.8
2026-11-07,Biscuits Classic,Market A,40,2.5
2026-11-18,Wafer Choco,Market A,30,3.1`;

const $ = id => document.getElementById(id);
let stats = null;

// Parse CSV (supports quoted fields) into row objects.
function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  const split = l => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || [])
    .map(c => c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"').trim());
  const head = split(lines[0]).map(h => h.toLowerCase());
  return lines.slice(1).map(l => {
    const v = split(l), o = {};
    head.forEach((h, i) => o[h] = v[i]);
    return o;
  });
}

function compute(rows) {
  const sum = (map, k, v) => map[k] = (map[k] || 0) + v;
  const byP = {}, byC = {}, byM = {};
  let revenue = 0, units = 0;
  for (const r of rows) {
    const q = parseFloat(r.quantity), p = parseFloat(r.price);
    if (isNaN(q) || isNaN(p)) continue;
    const rev = q * p;
    revenue += rev; units += q;
    sum(byP, r.product || "?", rev);
    sum(byC, r.customer || "?", rev);
    sum(byM, (r.date || "").slice(0, 7) || "?", rev);
  }
  const top = m => Object.entries(m).sort((a, b) => b[1] - a[1]);
  return { orders: rows.length, revenue, units, products: top(byP), customers: top(byC),
           months: Object.entries(byM).sort() };
}

const money = n => n.toLocaleString(undefined, { maximumFractionDigits: 0 });

function bars(el, entries) {
  const max = Math.max(...entries.map(e => e[1]), 1);
  el.innerHTML = "";
  entries.slice(0, 8).forEach(([k, v]) => {
    const row = document.createElement("div");
    row.className = "row";
    const name = document.createElement("span"); name.textContent = k;
    const bar = document.createElement("div"); bar.className = "bar"; bar.style.width = (v / max * 100) + "%";
    const val = document.createElement("span"); val.textContent = money(v);
    row.append(name, bar, val);
    el.append(row);
  });
}

function render(s) {
  $("kpis").innerHTML = "";
  [["Revenue", money(s.revenue)], ["Units", money(s.units)], ["Orders", s.orders],
   ["Avg order", money(s.revenue / (s.orders || 1))]].forEach(([l, v]) => {
    const d = document.createElement("div"); d.className = "kpi";
    d.innerHTML = "<span></span><b></b>";
    d.children[0].textContent = l; d.children[1].textContent = v;
    $("kpis").append(d);
  });
  bars($("products"), s.products); bars($("customers"), s.customers); bars($("months"), s.months);
  $("results").classList.remove("hidden");
  $("aiCard").classList.remove("hidden");
}

function analyze() {
  try {
    const rows = parseCSV($("paste").value);
    if (!rows.length) throw new Error("No rows found");
    stats = compute(rows);
    render(stats);
  } catch (e) { alert("Could not read the data: " + e.message); }
}

$("file").addEventListener("change", e => {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => { $("paste").value = r.result; analyze(); };
  r.readAsText(f);
});
$("sample").onclick = () => { $("paste").value = SAMPLE; analyze(); };
$("analyze").onclick = analyze;

$("key").value = localStorage.getItem("sia_key") || "";

$("ask").onclick = async () => {
  const key = $("key").value.trim();
  if (!key || !stats) return alert("Analyze data and enter an API key first.");
  localStorage.setItem("sia_key", key);
  $("ai").textContent = "Thinking...";
  const summary = JSON.stringify({ revenue: stats.revenue, units: stats.units, orders: stats.orders,
    topProducts: stats.products.slice(0, 5), topCustomers: stats.customers.slice(0, 5), monthly: stats.months });
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      body: JSON.stringify({ model: $("model").value, messages: [
        { role: "system", content: "You are a sales analyst. Give a short summary, 3 insights, and 3 concrete actions for a sales manager." },
        { role: "user", content: summary }] })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || res.statusText);
    $("ai").textContent = data.choices[0].message.content;
  } catch (e) { $("ai").textContent = "Error: " + e.message; }
};
