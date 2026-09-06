
const fs = require('fs');
const f = 'C:/Users/USER/Desktop/accounting-app-clean/frontend/src/pages/inventory/InventoryItems.tsx';
let c = fs.readFileSync(f, 'utf8');

// 1. Add historyShowSummary state
const s1 = "  const [historyErr,  setHistoryErr]  = useState<string>('');";
const s2 = s1 + "
  const [historyShowSummary, setHistoryShowSummary] = useState(true);";
if (c.includes(s1)) { c = c.replace(s1, s2); console.log('State added'); }

// 2. Change size
c = c.replace('Stock History`} size="a4">', 'Stock History`} size="xl">');
console.log('Size changed');

// 3. Reverse rows
c = c.replace('historyData.rows.map((row: any, i: number) => (', '[...historyData.rows].reverse().map((row: any, i: number) => (');
console.log('Rows reversed');

fs.writeFileSync(f, c);
console.log('Done');
