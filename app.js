// App State & Simple Router (hash-based)

const ROUTES = {
    '#/pos': renderPOS,
    '#/menu': renderMenu,
    '#/reports': renderReports,
    '#/settings': renderSettings,
};

const appRoot = document.getElementById('app');
const printRoot = document.getElementById('print-root');

window.addEventListener('hashchange', route);
window.addEventListener('load', route);

function route() {
    const hash = location.hash || '#/pos';
    const renderer = ROUTES[hash] || renderNotFound;
    renderer();
}

// Storage Helpers
const STORAGE_KEYS = {
    menu: 'menuItems:v1',
    orders: 'orders:v1',
    settings: 'settings:v1',
};

function readStorage(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        return JSON.parse(raw);
    } catch (e) {
        console.error('Storage read error', key, e);
        return fallback;
    }
}

function writeStorage(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
        console.error('Storage write error', key, e);
    }
}

// Default settings
if (!readStorage(STORAGE_KEYS.settings)) {
    writeStorage(STORAGE_KEYS.settings, { currencySymbol: 'Rs', printerWidthMM: 80 });
}

// Seed default menu on first run
seedMenuIfEmpty();

function seedMenuIfEmpty() {
    const existing = readStorage(STORAGE_KEYS.menu, null);
    if (existing && Array.isArray(existing) && existing.length > 0) return;
    const defaults = [
        { id: cryptoRandomId(), name: 'Idly', price: 80, category: 'Breakfast', active: true },
        { id: cryptoRandomId(), name: 'Puttu', price: 120, category: 'Breakfast', active: true },
        { id: cryptoRandomId(), name: 'Poori', price: 150, category: 'Breakfast', active: true },
        { id: cryptoRandomId(), name: 'Coffee', price: 60, category: 'Beverage', active: true },
        { id: cryptoRandomId(), name: 'Dosai', price: 140, category: 'Breakfast', active: true },
        { id: cryptoRandomId(), name: 'Vada', price: 40, category: 'Snacks', active: true },
        { id: cryptoRandomId(), name: 'Pazham Pori', price: 90, category: 'Snacks', active: true },
    ];
    writeStorage(STORAGE_KEYS.menu, defaults);
}

function cryptoRandomId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

// UI Helpers
function h(tag, props = {}, children = []) {
    const el = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
        if (k === 'class') el.className = v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === 'html') el.innerHTML = v;
        else el.setAttribute(k, v);
    });
    (Array.isArray(children) ? children : [children]).forEach((c) => {
        if (c == null) return;
        if (typeof c === 'string') el.appendChild(document.createTextNode(c));
        else el.appendChild(c);
    });
    return el;
}

function renderNotFound() {
    appRoot.innerHTML = '';
    appRoot.append(
        h('div', { class: 'card' }, [
            h('h2', {}, 'Not Found'),
            h('p', { class: 'muted' }, 'The page you are looking for does not exist.'),
        ])
    );
}

// Placeholder renderers for now (satisfy skeleton). Implementations will follow next tasks.
function renderPOS() {
    const menu = (readStorage(STORAGE_KEYS.menu, []) || []).filter((m) => m.active !== false);
    appRoot.innerHTML = '';

    const grid = h('div', { class: 'grid' });
    menu.forEach((m) => {
        const tile = h('div', { class: 'tile', onClick: () => addToCart(m) }, [
            h('div', { class: 'title' }, m.name),
            h('div', { class: 'price' }, `Rs ${Number(m.price).toFixed(2)}`),
        ]);
        grid.append(tile);
    });

    const menuCard = h('div', { class: 'card col' }, [
        h('h2', {}, 'Menu'),
        grid,
    ]);

    const cartList = h('div', { class: 'col', id: 'cartList' });
    const discountInput = h('input', { class: 'input', id: 'discountInput', type: 'number', min: '0', value: '0', step: '1' });
    const taxInput = h('input', { class: 'input', id: 'taxInput', type: 'number', min: '0', value: '0', step: '1' });
    const totalsBox = h('div', { class: 'col', id: 'totalsBox' });
    const payBtn = h('button', { class: 'btn primary', onClick: checkoutCash }, 'Mark as Paid (Cash)');
    const printBtn = h('button', { class: 'btn accent no-print', onClick: printCurrentCart }, 'Print Bill');
    const clearBtn = h('button', { class: 'btn danger', onClick: clearCartConfirm }, 'Clear Cart');
    const actions = h('div', { class: 'row' }, [payBtn, printBtn, clearBtn]);

    const cartCard = h('div', { class: 'card col' }, [
        h('h2', {}, 'Cart'),
        cartList,
        h('div', { class: 'row' }, [
            h('label', { style: 'min-width:100px' }, 'Discount (Rs)'),
            discountInput,
        ]),
        h('div', { class: 'row' }, [
            h('label', { style: 'min-width:100px' }, 'Tax (Rs)'),
            taxInput,
        ]),
        totalsBox,
        actions,
    ]);

    appRoot.append(
        h('div', { class: 'row' }, [
            h('div', { class: 'col', style: 'flex:2' }, [menuCard]),
            h('div', { class: 'col cart', style: 'flex:1' }, [cartCard]),
        ])
    );

    discountInput.addEventListener('input', renderTotals);
    taxInput.addEventListener('input', renderTotals);
    renderCartFull();
}

function clearCartConfirm() {
    const ids = Object.keys(cartState.lines);
    if (ids.length === 0) return;
    if (!confirm('Clear the entire cart?')) return;
    cartState.lines = {};
    const d = document.getElementById('discountInput');
    const t = document.getElementById('taxInput');
    if (d) d.value = '0';
    if (t) t.value = '0';
    renderCartFull();
}

// Minimal cart state to support grid add/increment (full logic in next task)
const cartState = {
    // { itemId: { id, name, price, qty } }
    lines: {},
};

function addToCart(menuItem) {
    const line = cartState.lines[menuItem.id] || { id: menuItem.id, name: menuItem.name, price: menuItem.price, qty: 0 };
    line.qty += 1;
    cartState.lines[menuItem.id] = line;
    renderCartMinimal();
}

function renderCartFull() {
    const root = document.getElementById('cartList');
    if (!root) return;
    root.innerHTML = '';
    const ids = Object.keys(cartState.lines);
    if (ids.length === 0) {
        root.append(h('p', { class: 'muted' }, 'No items yet. Click a menu item to add.'));
        renderTotals();
        return;
    }
    ids.forEach((id) => {
        const l = cartState.lines[id];
        const minus = h('button', { class: 'btn', onClick: () => changeQty(id, -1) }, '-');
        const plus = h('button', { class: 'btn', onClick: () => changeQty(id, +1) }, '+');
        const remove = h('button', { class: 'btn danger', onClick: () => removeLine(id) }, 'Remove');
        root.append(h('div', { class: 'cart-line' }, [
            h('div', {}, l.name),
            h('div', { class: 'qty' }, [minus, ` ${l.qty} `, plus]),
            h('div', {}, `Rs ${Number(l.price).toFixed(2)}`),
            h('div', {}, `Rs ${(l.price * l.qty).toFixed(2)}`),
        ]));
        root.append(h('div', { class: 'row', style: 'justify-content:flex-end; margin-top:-8px' }, [remove]));
    });
    renderTotals();
}

function changeQty(id, delta) {
    const l = cartState.lines[id];
    if (!l) return;
    l.qty += delta;
    if (l.qty <= 0) delete cartState.lines[id];
    renderCartFull();
}

function removeLine(id) {
    delete cartState.lines[id];
    renderCartFull();
}

function calcTotals() {
    const subtotal = Object.values(cartState.lines).reduce((s, l) => s + l.price * l.qty, 0);
    const discount = Math.max(0, Number(document.getElementById('discountInput')?.value || 0));
    const tax = Math.max(0, Number(document.getElementById('taxInput')?.value || 0));
    const total = Math.max(0, subtotal - discount + tax);
    return { subtotal, discount, tax, total };
}

function renderTotals() {
    const box = document.getElementById('totalsBox');
    if (!box) return;
    const s = readStorage(STORAGE_KEYS.settings, { currencySymbol: 'Rs' });
    const { subtotal, discount, tax, total } = calcTotals();
    box.innerHTML = '';
    box.append(
        h('div', {}, `${s.currencySymbol} Subtotal: ${subtotal.toFixed(2)}`),
        h('div', {}, `${s.currencySymbol} Discount: -${discount.toFixed(2)}`),
        h('div', {}, `${s.currencySymbol} Tax: +${tax.toFixed(2)}`),
        h('hr'),
        h('div', { style: 'font-weight:700' }, `${s.currencySymbol} Total: ${total.toFixed(2)}`),
    );
}

function checkoutCash() {
    const ids = Object.keys(cartState.lines);
    if (ids.length === 0) return alert('Cart is empty');
    const { subtotal, discount, tax, total } = calcTotals();
    const s = readStorage(STORAGE_KEYS.settings, { currencySymbol: 'Rs' });
    const ok = confirm(`Collect ${s.currencySymbol} ${total.toFixed(2)} in cash and mark as PAID?`);
    if (!ok) return;

    const items = ids.map((id) => {
        const l = cartState.lines[id];
        return {
            itemId: id,
            name: l.name,
            qty: l.qty,
            price: l.price,
            lineTotal: l.qty * l.price,
        };
    });

    const order = {
        id: cryptoRandomId(),
        items,
        subtotal,
        discount,
        tax,
        total,
        paid: true,
        paymentMethod: 'cash',
        createdAt: new Date().toISOString(),
    };

    const all = readStorage(STORAGE_KEYS.orders, []);
    all.push(order);
    writeStorage(STORAGE_KEYS.orders, all);

    // Clear cart
    cartState.lines = {};
    document.getElementById('discountInput').value = '0';
    document.getElementById('taxInput').value = '0';
    renderCartFull();

    // Printing will be enhanced later; keep simple for now
    // window.print();
    alert('Order saved as PAID');
}

function printCurrentCart() {
    const ids = Object.keys(cartState.lines);
    if (ids.length === 0) return alert('Cart is empty');
    const { subtotal, discount, tax, total } = calcTotals();
    const items = ids.map((id) => {
        const l = cartState.lines[id];
        return { name: l.name, qty: l.qty, price: l.price, lineTotal: l.qty * l.price };
    });
    const orderLike = {
        id: '(Not Saved)',
        createdAt: new Date().toISOString(),
        items, subtotal, discount, tax, total,
    };
    buildReceipt(orderLike);
    window.print();
}

function buildReceipt(order) {
    const s = readStorage(STORAGE_KEYS.settings, { currencySymbol: 'Rs' });
    printRoot.innerHTML = '';
    const header = h('div', { class: 'col', style: 'align-items:center; text-align:center; margin-bottom:8px' }, [
        h('div', { style: 'font-weight:700; font-size:14px' }, 'Shamil Restaurant'),
        h('div', {}, 'Cash Bill'),
        h('div', { class: 'muted' }, new Date(order.createdAt).toLocaleString()),
        h('div', { class: 'muted' }, `Order: ${order.id}`),
    ]);
    const lines = h('div', { class: 'col' }, [
        h('div', {}, '----------------------------------------'),
        ...order.items.map((it) => h('div', {}, `${it.qty} x ${it.name} @ ${s.currencySymbol} ${it.price.toFixed(2)} = ${s.currencySymbol} ${it.lineTotal.toFixed(2)}`)),
        h('div', {}, '----------------------------------------'),
    ]);
    const totals = h('div', { class: 'col' }, [
        h('div', {}, `Subtotal: ${s.currencySymbol} ${order.subtotal.toFixed(2)}`),
        h('div', {}, `Discount: -${s.currencySymbol} ${order.discount.toFixed(2)}`),
        h('div', {}, `Tax: +${s.currencySymbol} ${order.tax.toFixed(2)}`),
        h('div', {}, '----------------------------------------'),
        h('div', { style: 'font-weight:700' }, `Total: ${s.currencySymbol} ${order.total.toFixed(2)}`),
    ]);
    const footer = h('div', { class: 'col', style: 'align-items:center; text-align:center; margin-top:8px' }, [
        h('div', {}, 'Thank you!'),
    ]);
    const receipt = h('div', { class: 'receipt' }, [header, lines, totals, footer]);
    printRoot.append(receipt);
}

function renderMenu() {
    const items = readStorage(STORAGE_KEYS.menu, []);
    appRoot.innerHTML = '';

    const searchInput = h('input', { class: 'input', placeholder: 'Search items...' });
    const addName = h('input', { class: 'input', placeholder: 'Item name' });
    const addPrice = h('input', { class: 'input', placeholder: 'Price (Rs)', type: 'number', min: '0' });
    const addCategory = h('input', { class: 'input', placeholder: 'Category (optional)' });
    const addBtn = h('button', { class: 'btn primary' , onClick: onAdd }, 'Add Item');

    const header = h('div', { class: 'card col' }, [
        h('h2', {}, 'Manage Menu'),
        h('div', { class: 'row' }, [searchInput]),
        h('div', { class: 'row' }, [addName, addPrice, addCategory, addBtn]),
    ]);

    const table = h('table', { class: 'table card' }, [
        h('thead', {}, [
            h('tr', {}, [
                h('th', {}, 'Name'),
                h('th', {}, 'Price'),
                h('th', {}, 'Category'),
                h('th', {}, 'Active'),
                h('th', {}, ''),
            ]),
        ]),
        h('tbody', { id: 'menuTableBody' }, []),
    ]);

    appRoot.append(header, table);
    renderTable();

    searchInput.addEventListener('input', renderTable);

    function renderTable() {
        const term = (searchInput.value || '').toLowerCase();
        const body = table.querySelector('#menuTableBody');
        body.innerHTML = '';
        const data = readStorage(STORAGE_KEYS.menu, []);
        data
            .filter((m) => !term || m.name.toLowerCase().includes(term) || (m.category || '').toLowerCase().includes(term))
            .forEach((m) => {
                const activeToggle = h('input', { type: 'checkbox' });
                activeToggle.checked = !!m.active;
                activeToggle.addEventListener('change', () => updateItem({ ...m, active: activeToggle.checked }));

                const editBtn = h('button', { class: 'btn' , onClick: () => onEdit(m) }, 'Edit');
                const delBtn = h('button', { class: 'btn danger', onClick: () => onDelete(m) }, 'Delete');

                body.append(
                    h('tr', {}, [
                        h('td', {}, m.name),
                        h('td', {}, `Rs ${Number(m.price).toFixed(2)}`),
                        h('td', {}, m.category || ''),
                        h('td', {}, activeToggle),
                        h('td', {}, h('div', { class: 'row' }, [editBtn, delBtn])),
                    ])
                );
            });
    }

    function onAdd() {
        const name = (addName.value || '').trim();
        const price = Number(addPrice.value || '0');
        const category = (addCategory.value || '').trim();
        if (!name) return alert('Name is required');
        if (!(price > 0)) return alert('Price must be greater than 0');
        const all = readStorage(STORAGE_KEYS.menu, []);
        all.push({ id: cryptoRandomId(), name, price, category, active: true });
        writeStorage(STORAGE_KEYS.menu, all);
        addName.value = '';
        addPrice.value = '';
        addCategory.value = '';
        renderTable();
    }

    function onEdit(item) {
        const name = prompt('Edit name', item.name);
        if (name == null) return;
        const priceStr = prompt('Edit price (Rs)', String(item.price));
        if (priceStr == null) return;
        const price = Number(priceStr);
        if (!(price > 0)) return alert('Price must be greater than 0');
        const category = prompt('Edit category (optional)', item.category || '');
        const updated = { ...item, name: name.trim(), price, category: (category || '').trim() };
        updateItem(updated);
    }

    function onDelete(item) {
        if (!confirm(`Delete ${item.name}? This cannot be undone.`)) return;
        const all = readStorage(STORAGE_KEYS.menu, []);
        writeStorage(
            STORAGE_KEYS.menu,
            all.filter((m) => m.id !== item.id)
        );
        renderTable();
    }

    function updateItem(updated) {
        const all = readStorage(STORAGE_KEYS.menu, []);
        const idx = all.findIndex((x) => x.id === updated.id);
        if (idx >= 0) {
            all[idx] = updated;
            writeStorage(STORAGE_KEYS.menu, all);
            renderTable();
        }
    }
}

function renderReports() {
    appRoot.innerHTML = '';
    const monthInput = h('input', { class: 'input', type: 'month', id: 'monthPicker' });
    const exportBtn = h('button', { class: 'btn', onClick: exportCsv }, 'Export CSV');
    const kpiBox = h('div', { class: 'row' });
    const table = h('table', { class: 'table' }, [
        h('thead', {}, h('tr', {}, [h('th', {}, 'Item'), h('th', {}, 'Qty'), h('th', {}, 'Revenue (Rs)')])),
        h('tbody', { id: 'reportBody' }, []),
    ]);

    const card = h('div', { class: 'card col' }, [
        h('h2', {}, 'Monthly Reports'),
        h('div', { class: 'row' }, [monthInput, exportBtn]),
        h('div', { class: 'col' }, [
            h('h3', {}, 'Summary'),
            kpiBox,
        ]),
        h('div', { class: 'col' }, [
            h('h3', {}, 'Item-wise'),
            table,
        ]),
    ]);

    appRoot.append(card);

    // default to current month
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    monthInput.value = ym;
    monthInput.addEventListener('input', renderReport);
    renderReport();

    function renderReport() {
        const val = monthInput.value; // yyyy-mm
        const [yy, mm] = val.split('-').map(Number);
        const start = new Date(yy, mm - 1, 1);
        const end = new Date(yy, mm, 1);
        const orders = (readStorage(STORAGE_KEYS.orders, []) || []).filter((o) => {
            const t = new Date(o.createdAt);
            return t >= start && t < end;
        });

        // KPIs
        const totalOrders = orders.length;
        const revenue = orders.reduce((s, o) => s + (Number(o.total) || 0), 0);
        const avg = totalOrders ? revenue / totalOrders : 0;
        kpiBox.innerHTML = '';
        kpiBox.append(
            metric('Orders', String(totalOrders)),
            metric('Revenue (Rs)', revenue.toFixed(2)),
            metric('Avg Order (Rs)', avg.toFixed(2)),
        );

        // Item-wise aggregation
        const agg = new Map(); // name -> { qty, revenue }
        orders.forEach((o) => {
            (o.items || []).forEach((it) => {
                const key = it.name;
                if (!agg.has(key)) agg.set(key, { qty: 0, revenue: 0 });
                const a = agg.get(key);
                a.qty += Number(it.qty) || 0;
                a.revenue += Number(it.lineTotal) || 0;
            });
        });

        const body = table.querySelector('#reportBody');
        body.innerHTML = '';
        Array.from(agg.entries())
            .sort((a, b) => b[1].revenue - a[1].revenue)
            .forEach(([name, a]) => {
                body.append(h('tr', {}, [h('td', {}, name), h('td', {}, String(a.qty)), h('td', {}, a.revenue.toFixed(2))]));
            });
    }

    function metric(label, value) {
        return h('div', { class: 'card col', style: 'min-width:160px' }, [
            h('div', { class: 'muted' }, label),
            h('div', { style: 'font-size:20px; font-weight:700' }, value),
        ]);
    }

    function exportCsv() {
        const val = monthInput.value; // yyyy-mm
        const [yy, mm] = val.split('-').map(Number);
        const start = new Date(yy, mm - 1, 1);
        const end = new Date(yy, mm, 1);
        const orders = (readStorage(STORAGE_KEYS.orders, []) || []).filter((o) => {
            const t = new Date(o.createdAt);
            return t >= start && t < end;
        });
        let csv = 'Order ID,Date,Item,Qty,Price,Line Total,Subtotal,Discount,Tax,Total\n';
        orders.forEach((o) => {
            const date = new Date(o.createdAt).toLocaleString().replace(/,/g, '');
            (o.items || []).forEach((it, idx) => {
                const row = [
                    o.id,
                    date,
                    it.name,
                    it.qty,
                    it.price,
                    it.lineTotal,
                    idx === 0 ? o.subtotal : '',
                    idx === 0 ? o.discount : '',
                    idx === 0 ? o.tax : '',
                    idx === 0 ? o.total : '',
                ].map((v) => (v === '' ? '' : JSON.stringify(String(v)))).join(',');
                csv += row + '\n';
            });
        });
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `sales-${val}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
}

function renderSettings() {
    const s = readStorage(STORAGE_KEYS.settings, { currencySymbol: 'Rs', printerWidthMM: 80 });
    appRoot.innerHTML = '';
    appRoot.append(
        h('div', { class: 'card col', style: 'max-width:480px' }, [
            h('h2', {}, 'Settings'),
            h('label', {}, 'Currency Symbol'),
            h('input', { class: 'input', id: 'currencyInput', value: s.currencySymbol || 'Rs' }),
            h('label', {}, 'Printer Width (mm)'),
            h('input', { class: 'input', id: 'printerWidthInput', type: 'number', value: s.printerWidthMM || 80, min: 58, max: 120 }),
            h('div', {}, [
                h('button', { class: 'btn primary', onClick: saveSettings }, 'Save Settings'),
            ]),
        ])
    );

    function saveSettings() {
        const currencySymbol = document.getElementById('currencyInput').value || 'Rs';
        const printerWidthMM = Math.max(40, Number(document.getElementById('printerWidthInput').value) || 80);
        writeStorage(STORAGE_KEYS.settings, { currencySymbol, printerWidthMM });
        alert('Settings saved');
    }
}


