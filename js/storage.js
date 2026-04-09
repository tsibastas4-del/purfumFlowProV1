// ==========================================
//  STORAGE — localStorage utilities & data load/save
// ==========================================

function saveToLocalStorage(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
}

function getFromLocalStorage(key, defaultVal) {
    try {
        const data = localStorage.getItem(key);
        return data ? JSON.parse(data) : defaultVal;
    } catch (e) { return defaultVal; }
}

function showToast(message, type = 'primary') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<i class="fa-solid fa-info-circle"></i> ${message}`;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

// --- DATA LOAD ---
function loadPerfumePrices() { PERFUME_PRICES = getFromLocalStorage(CONFIG_KEYS.PRICES, {}); }
function savePerfumePrices() { saveToLocalStorage(CONFIG_KEYS.PRICES, PERFUME_PRICES); }
function loadFlaconData() {
    FLACON_COSTS = getFromLocalStorage(CONFIG_KEYS.FLACONS, FLACON_COSTS);
    FLACON_VOLUMES = getFromLocalStorage(CONFIG_KEYS.VOLUMES, FLACON_VOLUMES);
}
function loadMarkupPresets() { MARKUP_PRESETS = getFromLocalStorage(CONFIG_KEYS.MARKUPS, MARKUP_PRESETS); }
function loadSalesSources() { SALES_SOURCES = getFromLocalStorage(CONFIG_KEYS.SOURCES, SALES_SOURCES); }
function loadInventory() {
    PERFUME_STOCK = JSON.parse(localStorage.getItem(CONFIG_KEYS.INVENTORY) || '{}');
    Object.keys(PERFUME_PRICES).forEach(name => { if (PERFUME_STOCK[name] === undefined) PERFUME_STOCK[name] = 0; });
    Object.keys(PERFUME_STOCK).forEach(name => { if (PERFUME_PRICES[name] === undefined) delete PERFUME_STOCK[name]; });
    saveInventory();
}

function loadBottleStock() {
    BOTTLE_STOCK = getFromLocalStorage(CONFIG_KEYS.BOTTLE_STOCK, {});
}

function saveInventory() { saveToLocalStorage(CONFIG_KEYS.INVENTORY, PERFUME_STOCK); }
function saveBottleStock() { saveToLocalStorage(CONFIG_KEYS.BOTTLE_STOCK, BOTTLE_STOCK); }

function findBottleForPerfume(perfumeName) {
    let result = [];
    for (const bottleName in BOTTLE_STOCK) {
        const bottleData = BOTTLE_STOCK[bottleName];
        if (bottleData.linkedPerfume === perfumeName && bottleData.qty > 0) {
            result.push({ name: bottleName, ...bottleData });
        }
    }
    return result;
}

function getTransactions() { return getFromLocalStorage(CONFIG_KEYS.TRANSACTIONS, []); }
function saveTransactions(txs) { saveToLocalStorage(CONFIG_KEYS.TRANSACTIONS, txs); }
function getExpenses() { return getFromLocalStorage(CONFIG_KEYS.EXPENSES, []); }
function saveExpenses(exps) { saveToLocalStorage(CONFIG_KEYS.EXPENSES, exps); }
function loadPromoCodes() { PROMO_CODES = getFromLocalStorage(CONFIG_KEYS.PROMO_CODES, {}); }
function savePromoCodes() { saveToLocalStorage(CONFIG_KEYS.PROMO_CODES, PROMO_CODES); }

// --- USERS & LOGS ---
function loadUsers() {
    USERS_DB = getFromLocalStorage(CONFIG_KEYS.USERS, {});
    if (Object.keys(USERS_DB).length === 0) {
        // Fallback default admin if no users exist
        USERS_DB['Власник'] = { pin: '0000', role: 'admin', created: Date.now() };
        saveToLocalStorage(CONFIG_KEYS.USERS, USERS_DB);
    }
}
function saveUsers(usersData) {
    if (usersData) USERS_DB = usersData;
    saveToLocalStorage(CONFIG_KEYS.USERS, USERS_DB); 
}

function getLogs() { return getFromLocalStorage(CONFIG_KEYS.LOGS, []); }
function saveLogs(logs) { 
    // Зберігати тільки останні 3 дні, щоб не засмічувати пам'ять
    const now = Date.now();
    const THREE_DAYS = 3 * 24 * 60 * 60 * 1000;
    
    let filteredLogs = logs.filter(log => (now - log.timestamp) <= THREE_DAYS);
    
    // Safety limit
    if (filteredLogs.length > 3000) filteredLogs = filteredLogs.slice(-3000);
    
    saveToLocalStorage(CONFIG_KEYS.LOGS, filteredLogs); 
}

// --- CLIENTS DB ---
function getClients() { return getFromLocalStorage(CONFIG_KEYS.CLIENTS, {}); }
function saveClients(clientsDb) { saveToLocalStorage(CONFIG_KEYS.CLIENTS, clientsDb); }

function migrateClientsFromTransactions() {
    let clientsDb = getClients();
    let migratedCount = 0;
    const txs = getTransactions();
    
    // Group transactions by orderId to avoid double counting same order in totalSpend
    const orders = {};
    txs.forEach(t => {
        if (!t.orderId) return; // Ignore single fast-sales without order
        if (!orders[t.orderId]) orders[t.orderId] = { phone: t.phone || '', name: t.clientName || t.fullName || '', revenue: 0, time: t.timestamp, city: t.city || '', postOffice: t.postOffice || '', type: t.deliveryType || 'np' };
        orders[t.orderId].revenue += (t.revenue || 0);
        // keep most recent client info if missing
        if (!orders[t.orderId].phone && t.phone) orders[t.orderId].phone = t.phone;
    });
    Object.values(orders).forEach(o => {
        let phoneKey = '';
        if (o.phone && o.phone.trim().length >= 9) {
            let digits = o.phone.replace(/\D/g, '');
            if (digits.length === 10 && digits.startsWith('0')) digits = '38' + digits;
            else if (digits.length === 9) digits = '380' + digits;
            phoneKey = '+' + digits;
        } else if (o.name && o.name.trim().length > 1) {
            // Fallback to name if phone is missing
            phoneKey = 'name:' + o.name.trim().toLowerCase();
        }
        
        if (!phoneKey) return; // Ignore if neither is present
        
        if (!clientsDb[phoneKey]) {
            clientsDb[phoneKey] = {
                phone: phoneKey,
                name: o.name || 'Невідомий',
                totalOrders: 0,
                totalSpend: 0,
                lastOrder: 0,
                notes: '',
                socialLink: '',
                city: o.city,
                postOffice: o.postOffice,
                deliveryType: o.type,
                registeredAt: o.time || Date.now()
            };
            migratedCount++;
        }
    });
    
    // Full recalculate to be safe
    for (let key in clientsDb) {
        clientsDb[key].totalOrders = 0;
        clientsDb[key].totalSpend = 0;
        clientsDb[key].lastOrder = 0;
    }
    
    Object.values(orders).forEach(o => {
        let phoneKey = '';
        if (o.phone && o.phone.trim().length >= 9) {
            let digits = o.phone.replace(/\D/g, '');
            if (digits.length === 10 && digits.startsWith('0')) digits = '38' + digits;
            else if (digits.length === 9) digits = '380' + digits;
            phoneKey = '+' + digits;
        } else if (o.name && o.name.trim().length > 1) {
            phoneKey = 'name:' + o.name.trim().toLowerCase();
        }
        
        if (!phoneKey) return;

        if (clientsDb[phoneKey]) {
            clientsDb[phoneKey].totalOrders += 1;
            clientsDb[phoneKey].totalSpend += o.revenue;
            if (o.time > clientsDb[phoneKey].lastOrder) {
                clientsDb[phoneKey].lastOrder = o.time;
                clientsDb[phoneKey].city = o.city || clientsDb[phoneKey].city;
                clientsDb[phoneKey].postOffice = o.postOffice || clientsDb[phoneKey].postOffice;
                clientsDb[phoneKey].deliveryType = o.type || clientsDb[phoneKey].deliveryType;
            }
        }
    });

    saveClients(clientsDb);
    if (migratedCount > 0) {
        showToast(`📊 Знайдено та додано ${migratedCount} нових клієнтів!`, "success");
    }
}

// Call on load and on CRM tab opening
document.addEventListener('DOMContentLoaded', () => { 
    setTimeout(() => {
        migrateClientsFromTransactions();
    }, 1500); 
});

// --- PROMO CODE VALIDATION ---
window.APPLIED_PROMO_CODE = null;

window.applyPromoCode = function (code) {
    const codeUpper = (code || '').trim().toUpperCase();
    if (!codeUpper) { 
        window.APPLIED_PROMO_CODE = null;
        showToast('⚠️ Введіть промокод!', 'warning'); 
        renderOrderList();
        return; 
    }
    
    let promoData = PROMO_CODES[codeUpper];
    
    if (promoData !== undefined) {
        // Handle old numerical format automatically
        if (typeof promoData !== 'object') {
            promoData = { discount: promoData, minAmount: 0, targetPerfumes: [] };
        }
        
        window.APPLIED_PROMO_CODE = { code: codeUpper, ...promoData };
        renderOrderList();
        showToast(`✅ Промокод застосовано!`, 'success');
    } else {
        window.APPLIED_PROMO_CODE = null;
        const msgEl = document.getElementById('promoCodeApplied');
        if (msgEl) {
            msgEl.textContent = `❌ Невірний промокод`;
            msgEl.style.color = 'var(--danger)';
            msgEl.style.display = 'block';
        }
        showToast('❌ Промокод невірний!', 'error');
        renderOrderList();
    }
};


// --- CALC LOGIC ---
function calculateCost(perfumeName, volume, markupTier) {
    const pData = PERFUME_PRICES[perfumeName];
    const flaconCost = FLACON_COSTS[volume] || 0;
    const markup = MARKUP_PRESETS[markupTier] || MARKUP_PRESETS['Стандарт'];
    if (!pData) return null;

    // Selling price is based on the basePrice
    const baseSellingCostPerML = pData.basePrice;

    // Purchasing cost applies discount if volume is high enough
    let purchasePricePerML = pData.basePrice;
    if (pData.discountPrice && volume >= (pData.discountVolume || 5)) {
        purchasePricePerML = pData.discountPrice;
    }

    // Calculate total cost
    const perfumeCostTotal = volume * purchasePricePerML;
    const costTotal = perfumeCostTotal + flaconCost;

    // Revenue logic to match price list generation: 
    // Selling price per ML is rounded. Flacon is sold at cost.
    const pricePerML = Math.round(baseSellingCostPerML * (1 + markup));
    const revenuePerfume = volume * pricePerML;
    const revenue = revenuePerfume + flaconCost;

    // Profit is simply revenue minus total cost
    const profit = revenue - costTotal;

    return { costTotal, profit, revenue, flaconCost, perfumeCostTotal };
}

// --- LOYALTY LOGIC ---
function getClientStats(clientName) {
    if (!clientName) return { totalSpend: 0, level: 'Новачок', discount: 0 };
    const txs = getTransactions().filter(t => t.clientName.toLowerCase() === clientName.toLowerCase());
    const totalSpend = txs.reduce((acc, t) => acc + t.revenue, 0);

    let level = 'Новачок';
    let discount = 0;

    if (totalSpend >= 20000) { level = '💎 VIP Platinum'; discount = 0.10; }
    else if (totalSpend >= 10000) { level = '🥇 Gold'; discount = 0.05; }
    else if (totalSpend >= 5000) { level = '🥈 Silver'; discount = 0.03; }

    return { totalSpend, level, discount };
}

window.checkClientLoyalty = function (input) {
    const name = input.value.trim();
    if (!name) return;
    const stats = getClientStats(name);
    if (stats.discount > 0) {
        showToast(`🌟 Клієнт: ${stats.level} (Витрати: ${stats.totalSpend} ₴)`, 'success');
        const discountSelect = document.getElementById('discountSelectOrder');
        if (discountSelect) {
            discountSelect.style.borderColor = 'var(--secondary)';
            discountSelect.style.boxShadow = '0 0 10px rgba(16, 185, 129, 0.4)';
        }
    }
}
