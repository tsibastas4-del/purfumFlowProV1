// ==========================================
//  ORDERS — Order management, parser, cart
// ==========================================

// --- DELIVERY TYPE ---
window.setDeliveryType = function (type) {
    document.getElementById('deliveryTypeOrder').value = type;

    // Update button active states
    ['np', 'ukr', 'self'].forEach(t => {
        const btn = document.getElementById(`dtBtn-${t}`);
        if (btn) btn.classList.toggle('active', t === type);
    });

    // Show/hide delivery fields
    const wrap = document.getElementById('delivery-fields-wrap');
    if (wrap) wrap.style.display = type === 'self' ? 'none' : 'block';

    // Update post office label
    const label = document.getElementById('postOfficeLabel');
    if (label) label.textContent = type === 'ukr' ? 'Відділення / Адреса' : 'Відділення НП';
}

// --- PHONE FORMATTING ---
window.formatPhoneInput = function (el) {
    let val = el.value.trim();
    if (!val) return;

    // Remove all non-digits except +
    let digits = val.replace(/[^\d+]/g, '');

    // If user starts with 0, convert to +380
    if (digits.startsWith('0') && digits.length <= 10) {
        digits = '+38' + digits;
    }
    // If user starts with 3, check if it's 380...
    else if (digits.startsWith('380') && !digits.startsWith('+')) {
        digits = '+' + digits;
    }
    // If it's just 9 digits (99...), add +380
    else if (digits.length === 9 && !digits.startsWith('0') && !digits.startsWith('+')) {
        digits = '+380' + digits;
    }

    if (el.value !== digits) {
        el.value = digits;
    }
}

// --- CLIENT AUTOFILL ---
window.autoFillClientByPhone = function (phoneInput) {
    let digits = phoneInput.replace(/\D/g, '');

    // Standardize to 380... (12 digits)
    if (digits.length === 10 && digits.startsWith('0')) digits = '38' + digits;
    else if (digits.length === 9) digits = '380' + digits;

    const phoneKey = '+' + digits;

    if (digits.length < 12) return; // Not a full UA number

    const clientsDb = getClients();
    const client = clientsDb[phoneKey];
    if (client) {
        showToast("🌟 Знайдено клієнта!", "success");
        const nameOrder = document.getElementById('fullNameOrder');
        const clientName = document.getElementById('clientNameOrder');
        if (client.name && (!nameOrder.value || nameOrder.value === 'Клієнт')) {
            nameOrder.value = client.name;
            clientName.value = client.name;
        }
        if (client.city && !document.getElementById('cityOrder').value) document.getElementById('cityOrder').value = client.city;
        if (client.postOffice && !document.getElementById('postOfficeOrder').value) document.getElementById('postOfficeOrder').value = client.postOffice;

        if (client.deliveryType && document.getElementById('deliveryTypeOrder').value !== client.deliveryType) {
            setDeliveryType(client.deliveryType);
        }
    }
}

// --- PARSER LOGIC ---
window.parseOrderText = function () {
    const text = document.getElementById('pasteArea').value;
    if (!text) return;

    const cleanPhoneText = text.replace(/[\s\-\(\)]/g, '');
    const phoneMatch = cleanPhoneText.match(/(?:\+38)?(0\d{9})/);
    if (phoneMatch) {
        document.getElementById('phoneSingle').value = phoneMatch[1] || phoneMatch[0];
    }

    let foundVolume = null;
    for (let v of FLACON_VOLUMES) {
        if (text.toLowerCase().includes(v + 'ml') || text.toLowerCase().includes(v + ' мл')) {
            foundVolume = v;
            break;
        }
    }
    if (!foundVolume) {
        for (let v of FLACON_VOLUMES) {
            const regex = new RegExp(`(^|\\s)${v}($|\\s)`);
            if (regex.test(text)) {
                foundVolume = v;
                break;
            }
        }
    }
    if (foundVolume) {
        document.getElementById('flaconVolume').value = foundVolume;
    }

    const textLower = text.toLowerCase();
    let foundPerfume = "";
    const dbNames = Object.keys(PERFUME_PRICES).sort((a, b) => b.length - a.length);
    for (let name of dbNames) {
        if (textLower.includes(name.toLowerCase())) {
            foundPerfume = name;
            break;
        }
    }
    if (foundPerfume) {
        document.getElementById('perfumeName').value = foundPerfume;
    }

    const officeMatch = text.match(/(?:№|відділення|від)\.?\s*(\d+)/i);
    if (officeMatch) {
        document.getElementById('postOfficeSingle').value = officeMatch[1];
    }

    // Extract 5-digit index (postcode)
    const indexMatch = text.match(/(^|\s)(\d{5})($|\s)/);
    if (indexMatch) {
        // If it's a 5-digit number and we haven't found a warehouse number yet, or even if we have,
        // it's likely the postcode.
        const postcode = indexMatch[2];
        const officeInput = document.getElementById('postOfficeSingle');
        if (!officeInput.value) officeInput.value = postcode;
    }

    const commonCities = ["Київ", "Львів", "Одеса", "Дніпро", "Харків", "Запоріжжя"];
    for (let city of commonCities) {
        if (text.includes(city)) {
            document.getElementById('citySingle').value = city;
            break;
        }
    }

    showToast("🔍 Текст проаналізовано!", "success");
}

// --- ORDER ACTIONS ---
window.addItemToOrder = function () {
    const name = document.getElementById('orderPerfumeName').value.trim();
    const volume = parseFloat(document.getElementById('orderFlaconVolume').value);
    const markup = document.getElementById('saleMarkupTierOrder').value;
    if (!name || !volume) return;
    const calc = calculateCost(name, volume, markup);
    if (!calc) return;
    CURRENT_ORDER_LIST.push({ ...calc, name: name, vol: volume, markup: markup });
    renderOrderList(); document.getElementById('orderPerfumeName').value = '';
}

// Add listener to discount and payment change
document.addEventListener('DOMContentLoaded', () => {
    const ds = document.getElementById('discountSelectOrder');
    if (ds) ds.addEventListener('change', renderOrderList);
    const cod = document.getElementById('isCodOrder');
    if (cod) cod.addEventListener('change', renderOrderList);
    const adv = document.getElementById('advancePaymentOrder');
    if (adv) adv.addEventListener('input', renderOrderList);
});

window.removeItemFromOrder = function (index) { CURRENT_ORDER_LIST.splice(index, 1); renderOrderList(); }

// --- PERFUME SELECTOR MODAL ---
let SELECTOR_FILTER_CATEGORY = 'all';

window.openPerfumeSelector = function () {
    const modal = document.getElementById('perfumeSelectorModal');
    if (!modal) return;
    modal.style.display = 'block';
    document.getElementById('perfumeSelectorSearch').value = '';
    SELECTOR_FILTER_CATEGORY = 'all';

    const chips = modal.querySelectorAll('.filter-chip');
    if (chips.length > 0) {
        chips.forEach(c => c.classList.remove('active'));
        chips[0].classList.add('active');
    }

    renderPerfumeSelector();

    setTimeout(() => {
        const searchInput = document.getElementById('perfumeSelectorSearch');
        if (searchInput) searchInput.focus();
    }, 100);
}

window.closePerfumeSelector = function () {
    const modal = document.getElementById('perfumeSelectorModal');
    if (modal) modal.style.display = 'none';
}

window.filterPerfumeSelectorCategory = function (category, el) {
    SELECTOR_FILTER_CATEGORY = category;
    const container = el.parentElement;
    container.querySelectorAll('.filter-chip').forEach(btn => btn.classList.remove('active'));
    el.classList.add('active');
    renderPerfumeSelector();
}

window.renderPerfumeSelector = function () {
    const table = document.getElementById('perfume-selector-table');
    if (!table) return;
    const tbody = table.getElementsByTagName('tbody')[0];
    if (!tbody) return;

    tbody.innerHTML = '';
    const searchInput = document.getElementById('perfumeSelectorSearch');
    const search = searchInput ? searchInput.value.toLowerCase().trim() : '';

    let entries = Object.keys(PERFUME_PRICES).sort();

    entries.forEach(name => {
        const pData = PERFUME_PRICES[name];

        if (SELECTOR_FILTER_CATEGORY !== 'all' && pData.gender !== SELECTOR_FILTER_CATEGORY) return;

        if (search) {
            const matchesName = name.toLowerCase().includes(search);
            const matchesBarcode = pData.barcode && pData.barcode.toLowerCase().includes(search);
            const matchesTag = pData.tags && pData.tags.some(t => t.toLowerCase().includes(search));
            if (!matchesName && !matchesBarcode && !matchesTag) return;
        }

        const stock = PERFUME_STOCK[name] || 0;

        const genderClass = pData.gender === 'Чоловічий' ? 'gender-male' : (pData.gender === 'Жіночий' ? 'gender-female' : 'gender-unisex');
        const genderBadge = pData.gender ? `<span class="badge-gender ${genderClass}" style="font-size:0.6rem; padding: 1px 4px;">${pData.gender[0]}</span>` : '';
        const stockStyle = stock <= 15 ? 'color: var(--danger); font-weight: bold; font-size: 0.8rem;' : 'color: var(--text-muted); font-size: 0.8rem;';

        const tr = document.createElement('tr');
        tr.style.cursor = 'pointer';
        tr.onclick = function () {
            const input = document.getElementById('orderPerfumeName');
            if (input) input.value = name;
            closePerfumeSelector();
        };

        tr.innerHTML = `
            <td>
                <div style="display: flex; align-items: center; gap: 5px;">
                    ${genderBadge}
                    <span class="text-bold" style="font-size: 0.95rem;">${name}</span>
                </div>
                <div style="${stockStyle} margin-top: 4px;">📦 Залишок: ${stock} мл</div>
            </td>
            <td class="text-right" style="vertical-align: middle;">
                <span style="font-weight: 700; color: var(--primary);">${pData.basePrice.toFixed(2)}</span>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

window.calculateOrderTotals = function () {
    let totalRev = 0;
    let totalDiscount = 0;

    // First calculate raw total to check minAmount
    CURRENT_ORDER_LIST.forEach(item => totalRev += item.revenue);

    const promo = window.APPLIED_PROMO_CODE;
    const manualDiscount = parseInt(document.getElementById('discountSelectOrder')?.value) || 0;

    let promoValid = false;
    let promoErrorMsg = '';

    if (promo) {
        if (promo.minAmount > 0 && totalRev < promo.minAmount) {
            promoErrorMsg = `Не вистачає ${(promo.minAmount - totalRev).toFixed(0)} ₴ для активації промокоду "${promo.code}".`;
        } else {
            promoValid = true;
        }
    }

    CURRENT_ORDER_LIST.forEach((item) => {
        item.finalRevenue = item.revenue;
        item.discountStr = '';

        let itemDiscPercent = 0;

        if (promoValid) {
            const targets = promo.targetPerfumes;
            let applies = false;
            if (!targets || targets.length === 0) {
                applies = true;
            } else {
                applies = targets.some(tp => tp.name === item.name && (!tp.vol || String(tp.vol) === String(item.vol)));
            }
            if (applies) {
                itemDiscPercent = promo.discount;
            }
        }

        const effectiveDisc = Math.max(itemDiscPercent, manualDiscount);

        if (effectiveDisc > 0) {
            const itemDiscAmount = item.revenue * (effectiveDisc / 100);
            item.finalRevenue = item.revenue - itemDiscAmount;
            totalDiscount += itemDiscAmount;
            if (itemDiscPercent > 0 && itemDiscPercent >= manualDiscount) {
                item.discountStr = `(-${itemDiscPercent}% 🎟️)`;
                item.appliedDiscountPercent = itemDiscPercent;
            } else {
                item.discountStr = `(-${manualDiscount}%)`;
                item.appliedDiscountPercent = manualDiscount;
            }
        } else {
            item.appliedDiscountPercent = 0;
        }
    });

    const finalTotal = totalRev - totalDiscount;
    return { totalRev, totalDiscount, finalTotal, promoErrorMsg, promoValid, manualDiscount };
};


window.renderOrderList = function () {
    const tbody = document.getElementById('order-list-table').getElementsByTagName('tbody')[0];
    const totalDiv = document.getElementById('orderTotalSection');
    const summaryText = document.getElementById('orderSummaryOutput');

    tbody.innerHTML = '';

    const totals = calculateOrderTotals();

    CURRENT_ORDER_LIST.forEach((item, index) => {
        tbody.innerHTML += `<tr>
            <td>${item.name} <span style="font-size:0.8rem; color:var(--secondary);">${item.discountStr}</span></td>
            <td class="text-right">${item.vol} мл</td>
            <td class="text-right">
                ${item.finalRevenue < item.revenue ? `<span style="text-decoration:line-through;color:var(--text-muted);font-size:0.8rem;">${item.revenue.toFixed(0)}</span> ` : ''}
                ${item.finalRevenue.toFixed(2)}
            </td>
            <td class="text-right"><button class="btn-sm btn-danger" onclick="removeItemFromOrder(${index})"><i class="fa-solid fa-times"></i></button></td>
        </tr>`;
    });

    // Handle Promo code UI message
    const promoMsgEl = document.getElementById('promoCodeApplied');
    if (window.APPLIED_PROMO_CODE) {
        if (totals.promoErrorMsg) {
            promoMsgEl.innerHTML = `⚠️ ${totals.promoErrorMsg}`;
            promoMsgEl.style.color = '#b45309';
            promoMsgEl.style.borderColor = '#f59e0b';
            promoMsgEl.style.background = 'rgba(245, 158, 11, 0.1)';
            promoMsgEl.style.display = 'block';
        } else {
            promoMsgEl.innerHTML = `✅ Промокод "${window.APPLIED_PROMO_CODE.code}" діє!`;
            promoMsgEl.style.color = 'var(--success)';
            promoMsgEl.style.borderColor = 'var(--success)';
            promoMsgEl.style.background = 'rgba(16, 185, 129, 0.1)';
            promoMsgEl.style.display = 'block';
        }
    } else if (promoMsgEl && promoMsgEl.textContent.includes('✅')) {
        promoMsgEl.style.display = 'none';
    }

    // Stock Warnings
    const warningsDiv = document.getElementById('order-stock-warnings');
    warningsDiv.innerHTML = '';

    let requiredVolumes = {};
    CURRENT_ORDER_LIST.forEach(item => {
        requiredVolumes[item.name] = (requiredVolumes[item.name] || 0) + item.vol;
    });

    for (const perfumeName in requiredVolumes) {
        const required = requiredVolumes[perfumeName];
        const currentStock = PERFUME_STOCK[perfumeName] || 0;

        if (required > currentStock) {
            const matchingBottles = findBottleForPerfume(perfumeName);

            const alertBox = document.createElement('div');
            alertBox.style.padding = '10px';
            alertBox.style.borderRadius = '8px';
            alertBox.style.marginTop = '10px';
            alertBox.style.fontSize = '0.9rem';

            if (matchingBottles.length > 0) {
                const bottleNames = matchingBottles.map(b => b.name).join(' або ');
                alertBox.style.backgroundColor = 'rgba(245, 158, 11, 0.1)';
                alertBox.style.border = '1px solid var(--warning)';
                alertBox.style.color = '#b45309';
                alertBox.innerHTML = `<strong>⚠️ Увага:</strong> Не вистачає розливного парфуму <em>${perfumeName}</em>.<br>✅ <strong>Є цілий флакон</strong> → «Відкрийте флакон: ${bottleNames}»`;
            } else {
                alertBox.style.backgroundColor = 'rgba(239, 68, 68, 0.1)';
                alertBox.style.border = '1px solid var(--danger)';
                alertBox.style.color = '#b91c1c';
                alertBox.innerHTML = `<strong>❌ Помилка:</strong> Недостатньо парфуму <em>${perfumeName}</em> і цілих флаконів немає!`;
            }
            warningsDiv.appendChild(alertBox);
        }
    }

    // CLEAN ORDER TEXT
    if (CURRENT_ORDER_LIST.length > 0) {
        let text = "Ваше замовлення:\n\n";
        CURRENT_ORDER_LIST.forEach((item, i) => {
            text += `${i + 1}. ${item.name} (${item.vol} мл) — ${item.finalRevenue.toFixed(0)} грн ${item.discountStr}\n`;
        });

        if (totals.totalDiscount > 0) {
            text += `\nВсього знижок: -${totals.totalDiscount.toFixed(0)} грн\n`;
        }

        text += `\n${MY_DELIVERY_INFO}\n\n`;
        text += `${MY_PAYMENT_INFO}\n\n`;
        
        const isCod = document.getElementById('isCodOrder')?.checked || false;
        const advance = parseFloat(document.getElementById('advancePaymentOrder')?.value) || 0;
        
        text += `Загальна сума: ${totals.finalTotal.toFixed(0)} грн`;
        
        if (isCod) {
            if (advance > 0) text += `\nАванс: ${advance.toFixed(0)} грн`;
            let remaining = totals.finalTotal - advance;
            if (remaining > 0) text += `\nДоплата при отриманні (Накладений платіж): ${remaining.toFixed(0)} грн`;
        } else if (advance > 0) {
            text += `\nОплачено: ${advance.toFixed(0)} грн`;
            let remaining = totals.finalTotal - advance;
            if (remaining > 0) text += `\nЗалишок до оплати: ${remaining.toFixed(0)} грн`;
            else text += `\nПовністю оплачено ✅`;
        } else {
            text += `\nДо сплати: ${totals.finalTotal.toFixed(0)} грн`;
        }

        summaryText.value = text;
        totalDiv.innerHTML = `Сума: ${totals.totalRev.toFixed(0)} ₴ <br> ${totals.totalDiscount > 0 ? `<span style='color:var(--secondary)'>Знижка: -${totals.totalDiscount.toFixed(0)} ₴</span> <br>` : ''} Разом: ${totals.finalTotal.toFixed(0)} ₴`;
    } else { summaryText.value = ''; totalDiv.textContent = ''; }
}

window.clearOrder = function () {
    CURRENT_ORDER_LIST = [];
    renderOrderList();
    IS_EDITING_ORDER = null;
    // Reset promo code UI
    const promoInput = document.getElementById('promoCodeInput');
    if (promoInput) promoInput.value = '';
    window.APPLIED_PROMO_CODE = null;
    const promoApplied = document.getElementById('promoCodeApplied');
    if (promoApplied) { promoApplied.textContent = ''; promoApplied.style.display = 'none'; }
    const btn = document.getElementById('processOrderBtn');
    btn.innerHTML = '<i class="fa-solid fa-cash-register"></i> Оформити';
    btn.classList.remove('btn-warning');
    btn.classList.add('btn-success');
    setDeliveryType('np');
    if (document.getElementById('isCodOrder')) document.getElementById('isCodOrder').checked = false;
    if (document.getElementById('advancePaymentOrder')) document.getElementById('advancePaymentOrder').value = '';
    if (document.getElementById('aiSommelierResult')) {
        document.getElementById('aiSommelierResult').style.display = 'none';
        document.getElementById('aiSommelierResult').innerHTML = '';
        document.getElementById('aiSommelierInput').value = '';
    }
}

window.revertOrderStock = function (orderId) {
    const txsToRevert = getTransactions().filter(t => t.orderId === orderId);
    let totalVolume = {};
    txsToRevert.forEach(item => { totalVolume[item.perfumeName] = (totalVolume[item.perfumeName] || 0) + item.quantityML; });
    for (const name in totalVolume) { PERFUME_STOCK[name] = (PERFUME_STOCK[name] || 0) + totalVolume[name]; }
    saveInventory();
}

window.deleteOrder = function (orderId, showToastMessage = true) {
    if (showToastMessage && !confirm(`Видалити замовлення?`)) return;
    const txs = getTransactions().filter(t => t.orderId === orderId);
    const client = txs[0]?.clientName || '?';
    const items = txs.map(t => `${t.perfumeName} ${t.quantityML}мл`).join(', ');
    logAction('order_deleted', `Клієнт: ${client} | ${items}`);
    revertOrderStock(orderId);
    saveTransactions(getTransactions().filter(t => t.orderId !== orderId));
    if (showToastMessage) showToast(`Замовлення видалено.`, "error");
    renderTransactionHistory(); updateDashboard();
}

window.startEditOrder = function (orderId) {
    const txs = getTransactions().filter(t => t.orderId === orderId);
    if (txs.length === 0) return;
    IS_EDITING_ORDER = orderId; CURRENT_ORDER_LIST.length = 0;
    txs.forEach(t => { const calc = calculateCost(t.perfumeName, t.quantityML, t.markupTier); if (calc) CURRENT_ORDER_LIST.push({ ...calc, name: t.perfumeName, vol: t.quantityML, markup: t.markupTier }); });
    const first = txs[0];
    document.getElementById('clientNameOrder').value = first.clientName || '';
    document.getElementById('saleSourceOrder').value = first.source || '';
    document.getElementById('ttnNumberOrder').value = first.ttnNumber || '';
    const firstTx = txs[0];
    if (firstTx.discountPercent) {
        document.getElementById('discountSelectOrder').value = firstTx.discountPercent;
    } else {
        document.getElementById('discountSelectOrder').value = 0;
    }
    // Restore promo code if was used
    const promoInput = document.getElementById('promoCodeInput');
    if (promoInput) promoInput.value = firstTx.promoCode || '';

    if (firstTx.promoCode) {
        // Will also call renderOrderList internally
        applyPromoCode(firstTx.promoCode);
    } else {
        window.APPLIED_PROMO_CODE = null;
        const promoApplied = document.getElementById('promoCodeApplied');
        if (promoApplied) { promoApplied.textContent = ''; promoApplied.style.display = 'none'; }
    }

    // Restore delivery type & payment
    setDeliveryType(firstTx.deliveryType || 'np');
    if (document.getElementById('isCodOrder')) document.getElementById('isCodOrder').checked = firstTx.isCod || false;
    if (document.getElementById('advancePaymentOrder')) document.getElementById('advancePaymentOrder').value = firstTx.advancePayment || '';
    
    if (!firstTx.promoCode) {
        renderOrderList();
    }

    const btn = document.getElementById('processOrderBtn');
    btn.innerHTML = '<i class="fa-solid fa-save"></i> Зберегти';
    btn.classList.remove('btn-success'); btn.classList.add('btn-warning');
    showSection('multi-calculator', document.querySelector('.navbar-links .nav-btn:nth-child(3)'));
}

window.processOrder = function () {
    if (CURRENT_ORDER_LIST.length === 0) return;
    const client = document.getElementById('clientNameOrder').value.trim() || 'Клієнт';
    const markup = document.getElementById('saleMarkupTierOrder').value;
    const source = document.getElementById('saleSourceOrder').value;
    const ttn = document.getElementById('ttnNumberOrder').value.trim() || null;
    const phone = document.getElementById('phoneOrder').value.trim();
    const fullName = document.getElementById('fullNameOrder').value.trim();
    const city = document.getElementById('cityOrder').value.trim();
    const postOffice = document.getElementById('postOfficeOrder').value.trim();
    const comments = document.getElementById('commentsOrder').value.trim();
    const promoCode = document.getElementById('promoCodeInput')?.value?.trim().toUpperCase() || null;
    if (!source) { showToast("Оберіть джерело!", "error"); return; }
    const deliveryType = document.getElementById('deliveryTypeOrder')?.value || 'np';

    const orderId = IS_EDITING_ORDER || Date.now();

    // --- If editing: revert old stock and remove old transactions directly (no side-effect calls) ---
    if (IS_EDITING_ORDER) {
        const oldTxs = getTransactions().filter(t => t.orderId === IS_EDITING_ORDER);
        oldTxs.forEach(t => {
            PERFUME_STOCK[t.perfumeName] = (PERFUME_STOCK[t.perfumeName] || 0) + t.quantityML;
        });
        saveTransactions(getTransactions().filter(t => t.orderId !== IS_EDITING_ORDER));
        IS_EDITING_ORDER = null;
        const btn = document.getElementById('processOrderBtn');
        btn.innerHTML = '<i class="fa-solid fa-cash-register"></i> Оформити';
        btn.classList.remove('btn-warning');
        btn.classList.add('btn-success');
    }

    const txs = getTransactions();
    const totals = calculateOrderTotals();

    const isCod = document.getElementById('isCodOrder')?.checked || false;
    const advancePayment = parseFloat(document.getElementById('advancePaymentOrder')?.value) || 0;

    const newTransactions = CURRENT_ORDER_LIST.map(item => {
        const finalRevenue = item.finalRevenue;
        const finalProfit = finalRevenue - item.costTotal;

        return {
            id: Date.now() + Math.random(), timestamp: Date.now(), clientName: client, source: source, markupTier: markup,
            perfumeName: item.name, quantityML: item.vol,
            revenue: finalRevenue, profit: finalProfit, costTotal: item.costTotal,
            ttnNumber: ttn, orderId: orderId, discountPercent: item.appliedDiscountPercent,
            promoCode: promoCode,
            phone: phone, fullName: fullName, city: city, postOffice: postOffice, comments: comments,
            deliveryType: deliveryType,
            isCod: isCod, advancePayment: advancePayment
        };
    });
    txs.push(...newTransactions);
    saveTransactions(txs);

    // --- Sync Client Db ---
    let phoneKey = '';
    if (phone && phone.trim().length >= 9) {
        let digits = phone.replace(/\D/g, '');
        if (digits.length === 10 && digits.startsWith('0')) digits = '38' + digits;
        else if (digits.length === 9) digits = '380' + digits;
        phoneKey = '+' + digits;
    } else if (client && client.trim().length > 1 && client !== 'Клієнт') {
        phoneKey = 'name:' + client.trim().toLowerCase();
    }

    if (phoneKey) {
        const clientsDb = getClients();
        if (!clientsDb[phoneKey]) {
            clientsDb[phoneKey] = { phone: phoneKey, name: fullName || client, totalOrders: 0, totalSpend: 0, lastOrder: 0, notes: '', socialLink: '', city: city, postOffice: postOffice, deliveryType: deliveryType, registeredAt: Date.now() };
        }
        clientsDb[phoneKey].totalOrders += 1;
        clientsDb[phoneKey].totalSpend += totals.totalRev;
        clientsDb[phoneKey].lastOrder = Date.now();
        clientsDb[phoneKey].name = fullName || client;
        if (city) clientsDb[phoneKey].city = city;
        if (postOffice) clientsDb[phoneKey].postOffice = postOffice;
        if (deliveryType) clientsDb[phoneKey].deliveryType = deliveryType;
        saveClients(clientsDb);
        if (typeof renderClientList === 'function') renderClientList();
    }
    // --- End Sync ---

    // Admin Alert
    const itemsText = CURRENT_ORDER_LIST.map(i => i.name).join(', ');
    const alertMsg = `🆕 <b>Нове замовлення #${orderId}</b>\n👤 Клієнт: ${fullName || client}\n📞 Тел: ${phone}\n📦 Товари: ${itemsText.substring(0, 50)}...`;
    window.sendAdminAlert(alertMsg);

    // Log action
    const logActionType = IS_EDITING_ORDER ? 'order_edited' : 'order_created';
    const logItemsText = CURRENT_ORDER_LIST.map(i => `${i.name} ${i.vol}мл`).join(', ');
    logAction(logActionType, `Клієнт: ${fullName || client} | ${logItemsText} | ${totals.finalTotal.toFixed(0)} ₴`);

    renderTasksOrders();
    let totalVolume = {};
    CURRENT_ORDER_LIST.forEach(item => { totalVolume[item.name] = (totalVolume[item.name] || 0) + item.vol; });
    for (const name in totalVolume) { PERFUME_STOCK[name] = (PERFUME_STOCK[name] || 0) - totalVolume[name]; }
    saveInventory();
    saveInventory();
    showToast(`✅ Замовлення збережено!`, "success");
    showModalReceipt(CURRENT_ORDER_LIST, totals.totalRev, client, ttn, 0, isCod, advancePayment);
    clearOrder(); updateDashboard();
}

window.generateAIOrderMessage = async function () {
    if (CURRENT_ORDER_LIST.length === 0) {
        showToast("📦 Спочатку додайте товари у кошик!", "warning");
        return;
    }

    const btn = document.querySelector('button[onclick="generateAIOrderMessage()"]');
    const originalContent = btn.innerHTML;
    const outputArea = document.getElementById('orderSummaryOutput');
    const clientName = document.getElementById('clientNameOrder').value.trim() || 'Клієнт';

    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Генерую...';
    btn.disabled = true;

    try {
        const stats = getClientStats(clientName);
        const totals = calculateOrderTotals();

        const itemsText = CURRENT_ORDER_LIST.map(i => `- ${i.name} (${i.vol} мл) — ${i.finalRevenue.toFixed(0)} ₴ ${i.discountStr}`).join('\n');

        const prompt = `
            Ти — менеджер магазину парфумерії. Склади ввічливе повідомлення для клієнта на основі замовлення.
            
            КЛІЄНТ: ${clientName}
            СТАТУС ЛОЯЛЬНОСТІ: ${stats.level}
            ТОВАРИ:
            ${itemsText}
            СУМА ДО ОПЛАТИ: ${totals.finalTotal.toFixed(0)} ₴
            ${totals.totalDiscount > 0 ? `ЗАГАЛЬНА ЗНИЖКА: ${totals.totalDiscount.toFixed(0)} ₴` : ''}
            
            ВАШІ РЕКВІЗИТИ ТА УМОВИ:
            ${MY_PAYMENT_INFO}
            ${MY_DELIVERY_INFO}
            
            ВИМОГИ ДО ПОВІДОМЛЕННЯ:
            1. Тон: Професійний, дружній, українською мовою. 
            2. Подякуй за замовлення.
            3. Якщо клієнт має статус вище за "Новачок" (наприклад, Silver, Gold, VIP), обов'язково подякуй за лояльність та згадай це в тексті.
            4. Використовуй емодзі для привабливості.
            5. Структуровано виклади товари, суму та реквізити.
            
            Надай ТІЛЬКИ текст повідомлення для месенджера.
        `;

        const responseText = await callGemini(prompt);
        outputArea.value = responseText;
        showToast("🤖 ШІ сформував повідомлення!", "success");

    } catch (err) {
        console.error(err);
        showToast("❌ Не вдалося згенерувати повідомлення", "error");
    } finally {
        btn.innerHTML = originalContent;
        btn.disabled = false;
    }
}

window.copyOrderSummary = function () { document.getElementById("orderSummaryOutput").select(); document.execCommand("copy"); showToast("Скопійовано!", "success"); }

window.runAiSommelier = async function() {
    const input = document.getElementById('aiSommelierInput').value.trim();
    if (!input) {
        showToast("Впишіть побажання клієнта!", "warning");
        return;
    }

    const btn = event.currentTarget || document.activeElement;
    btn.disabled = true;
    
    // Get inventory that has enough stock (e.g., more than 5ml)
    const availablePerfumes = Object.keys(PERFUME_STOCK).filter(p => PERFUME_STOCK[p] >= 5);
    
    if (availablePerfumes.length === 0) {
        showToast("Немає доступних парфумів у наявності!", "error");
        btn.disabled = false;
        return;
    }

    const prompt = `Ти професійний парфумерний сомельє. Клієнт просить: "${input}". 
Ось список парфумів, які зараз Є В НАЯВНОСТІ: ${availablePerfumes.join(', ')}.
Твоє завдання - вибрати ДО 3 найкращих варіантів СУВОРО З ЦЬОГО ТВОГО СПИСКУ.
Згенеруй відповідь СУВОРО у форматі JSON-масиву, без жодних маркдаун-блоків, у такому вигляді:
[
  { "name": "Точна-назва-зі-списку", "description": "1 речення смачного опису чому це підійде" }
]`;

    const resultDiv = document.getElementById('aiSommelierResult');
    resultDiv.style.display = 'block';
    resultDiv.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Магія вже працює, AI вибирає...';

    try {
        const text = await callGemini(prompt);
        const cleanText = text.replace(/```json|```/g, '').trim();
        const suggestions = JSON.parse(cleanText);
        
        let html = '<div style="display:flex; flex-direction:column; gap:8px;">';
        suggestions.forEach(item => {
            html += `
                <div style="padding: 10px; background: rgba(var(--primary-rgb), 0.08); border-left: 3px solid var(--primary); border-radius: 4px;">
                    <div style="display:flex; justify-content: space-between; align-items: flex-start; gap: 10px;">
                        <div>
                            <strong>${item.name}</strong><br>
                            <span style="font-size:0.85rem; color:var(--text-muted);">${item.description}</span>
                        </div>
                        <button class="btn-sm btn-primary" style="white-space:nowrap; margin:0;" onclick="document.getElementById('orderPerfumeName').value='${item.name}'; document.getElementById('orderVolume').focus(); document.getElementById('aiSommelierResult').style.display='none';">
                            <i class="fa-solid fa-check"></i> Обрати
                        </button>
                    </div>
                </div>
            `;
        });
        html += '</div>';
        resultDiv.innerHTML = html;
        
    } catch (e) {
        // callGemini will handle showing error toast if key is missing etc.
        resultDiv.innerHTML = '<span style="color:var(--danger)">Не вдалося підібрати парфуми. Спробуйте змінити запит.</span>';
        console.error(e);
    }
    btn.disabled = false;
}
