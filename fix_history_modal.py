import re

f = 'C:/Users/USER/Desktop/accounting-app-clean/frontend/src/pages/inventory/InventoryItems.tsx'
with open(f, 'r', encoding='utf-8') as fh:
    c = fh.read()

# 1. Add historyShowSummary state
old_state = "  const [historyErr,  setHistoryErr]  = useState<string>('');"
new_state = old_state + "\n  const [historyShowSummary, setHistoryShowSummary] = useState(true);"
if old_state in c:
    c = c.replace(old_state, new_state, 1)
    print("State added")
else:
    print("State not found")

# 2. Change modal size a4 -> xl
c = c.replace(
    'title={`\u{1F4CB} ${historyItem.name} — Stock History`} size="a4">',
    'title={`\u{1F4CB} ${historyItem.name} — Stock History`} size="xl">'
)

old_size = 'Stock History`} size="a4">'
new_size = 'Stock History`} size="xl">'
if old_size in c:
    c = c.replace(old_size, new_size, 1)
    print("Size changed")
else:
    print("Size tag not found")

# 3. Add toggle to summary
old_summary_start = '              {/* Summary cards */}\n              <div className="grid grid-cols-4 gap-3">'
new_summary_start = '              {/* Summary cards - toggle */}\n              <div>\n                <button onClick={() => setHistoryShowSummary(p => !p)}\n                  className="flex items-center gap-2 text-xs font-semibold text-gray-500 hover:text-gray-700 mb-2">\n                  <span>{historyShowSummary ? "▲" : "▼"}</span>\n                  {historyShowSummary ? "Summary লুকান" : "Summary দেখুন"}\n                </button>\n                {historyShowSummary && <div className="grid grid-cols-4 gap-3">'

if old_summary_start in c:
    c = c.replace(old_summary_start, new_summary_start, 1)
    print("Summary start replaced")
else:
    print("Summary start not found")

# Close the extra div for the grid (after the 4th card)
old_grid_close = '              </div>\n\n              {/* Transaction table */'
new_grid_close = '                </div>}\n              </div>\n\n              {/* Transaction table */'
if old_grid_close in c:
    c = c.replace(old_grid_close, new_grid_close, 1)
    print("Grid close fixed")
else:
    print("Grid close not found")

# 4. Reverse rows and add CFT/Qty badge
old_map = 'historyData.rows.map((row: any, i: number) => ('
new_map = '[...historyData.rows].reverse().map((row: any, i: number) => ('
c = c.replace(old_map, new_map, 1)
print("Rows reversed")

# 5. Add CFT/Qty badge - replace the type cell
old_td = '''                        <td className="px-3 py-2">
                          <span className={`px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${
                            row.type === 'opening'  ? 'bg-gray-100 text-gray-600' :
                            row.type === 'purchase' ? 'bg-green-100 text-green-700' :
                            row.type === 'wip'      ? 'bg-orange-100 text-orange-700' :
                            row.type === 'transfer' ? 'bg-blue-100 text-blue-700' :
                            'bg-gray-100 text-gray-600'
                          }`}>
                            {row.type === 'opening'  ? '\U0001f3c1 Opening' :
                             row.type === 'purchase' ? '\U0001f4e6 Purchase' :
                             row.type === 'wip'      ? `\U0001fab5 WIP${row.description ? ` (${row.description})` : ''}${row.customer ? ` — ${row.customer}` : ''}` :
                             row.type === 'transfer' ? '\U0001f504 Transfer' : row.label}
                          </span>
                        </td>'''

new_td = '''                        <td className="px-3 py-2 max-w-xs">
                          <div className="flex items-center gap-1 flex-wrap">
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap ${
                              row.type === 'opening'  ? 'bg-gray-100 text-gray-600' :
                              row.type === 'purchase' ? 'bg-green-100 text-green-700' :
                              row.type === 'wip'      ? 'bg-orange-100 text-orange-700' :
                              row.type === 'transfer' ? 'bg-blue-100 text-blue-700' :
                              'bg-gray-100 text-gray-600'
                            }`}>
                              {row.type === 'opening'  ? '\U0001f3c1 Opening' :
                               row.type === 'purchase' ? '\U0001f4e6 Purchase' :
                               row.type === 'wip'
                                 ? `\U0001fab5 WIP${row.description ? ` (${row.description})` : ''}${row.customer ? ` — ${row.customer}` : ''}`
                               : row.type === 'transfer' ? '\U0001f504 Transfer' : row.label}
                            </span>
                            {row.type === 'wip' && (
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                row.subtype === 'cft' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'
                              }`}>
                                {row.subtype === 'cft' ? 'CFT' : 'Qty'}
                              </span>
                            )}
                          </div>
                        </td>'''

if old_td in c:
    c = c.replace(old_td, new_td, 1)
    print("Type cell updated with CFT/Qty badge")
else:
    print("Type cell not found")

# 6. Add legend before closing div
old_end = '            </div>\n          ) : (\n            <p className="text-center text-gray-400 py-6">Data load করা যায়নি।</p>'
new_end = '''              {/* Legend */}
              <div className="flex items-center gap-2 text-[11px] text-gray-400 pt-1 flex-wrap">
                <span className="bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-bold">CFT</span>
                <span>= Door frame/shutter size থেকে calculated</span>
                <span className="bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded font-bold ml-2">Qty</span>
                <span>= সরাসরি quantity দিয়ে deduction (direct price)</span>
              </div>
            </div>
          ) : (
            <p className="text-center text-gray-400 py-6">Data load করা যায়নি।</p>'''

if old_end in c:
    c = c.replace(old_end, new_end, 1)
    print("Legend added")
else:
    print("Legend end not found - trying alternate")
    # Try finding just the closing div
    idx = c.rfind("</div>\n          ) : (\n            <p")
    if idx >= 0:
        print(f"Found at index {idx}")
    else:
        print("Still not found")

with open(f, 'w', encoding='utf-8') as fh:
    fh.write(c)
print("File written!")
