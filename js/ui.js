// ==========================================
//  UI — Navigation, Theme, Modals, FAB, Gestures
// ==========================================

// --- THEME ---
function initTheme() {
    if (localStorage.getItem(CONFIG_KEYS.THEME) === 'dark') {
        document.body.classList.add('dark-mode');
        const icon = document.getElementById('theme-icon');
        if (icon) icon.className = 'fa-solid fa-sun';
    }
}

window.toggleTheme = function () {
    document.body.classList.toggle('dark-mode');
    const isDark = document.body.classList.contains('dark-mode');
    localStorage.setItem(CONFIG_KEYS.THEME, isDark ? 'dark' : 'light');
    const icon = document.getElementById('theme-icon');
    if (icon) icon.className = isDark ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
}

// --- NAVIGATION ---
let SECTION_HISTORY = [];

// ============================================================
//  NOTIFICATION CENTER
// ============================================================

function buildNotifications() {
    const items = [];

    // 1. Pending orders (not completed)
    try {
        const txs = getTransactions().filter(t => t.orderId);
        const uniqueOrderIds = [...new Set(txs.map(t => t.orderId))];
        const completedIds = getFromLocalStorage(CONFIG_KEYS.COMPLETED_ORDERS, []);
        const pendingOrders = uniqueOrderIds.filter(id => !completedIds.includes(id));
        if (pendingOrders.length > 0) {
            items.push({
                icon: 'fa-box', type: 'info',
                title: `${pendingOrders.length} невиконаних замовлень`,
                desc: 'Перейти до вкладки Задачі',
                action: "showSection('tasks', document.querySelectorAll('.nav-btn')[3]); closeNotifPanel();"
            });
        }
        // 2. NP orders without TTN
        const npWithoutTtn = pendingOrders.filter(id => {
            const t = txs.find(tx => tx.orderId === id);
            return t && (t.deliveryType === 'np' || !t.deliveryType) && !t.ttnNumber;
        });
        if (npWithoutTtn.length > 0) {
            items.push({
                icon: 'fa-truck', type: 'warning',
                title: `${npWithoutTtn.length} замовлень без ТТН`,
                desc: 'Нова Пошта — ТТН не створено',
                action: "showSection('tasks', document.querySelectorAll('.nav-btn')[3]); closeNotifPanel();"
            });
        }
    } catch (e) { }

    // 3. Low stock items
    try {
        const critical = Object.entries(PERFUME_STOCK).filter(([, v]) => v <= 15 && v > 0);
        if (critical.length > 0) {
            const names = critical.slice(0, 3).map(([n]) => n).join(', ');
            items.push({
                icon: 'fa-triangle-exclamation', type: 'danger',
                title: `Критичний залишок: ${critical.length} позицій`,
                desc: names + (critical.length > 3 ? ` та ще ${critical.length - 3}...` : ''),
                action: "showSection('admin-panel', document.querySelectorAll('.nav-btn')[6]); closeNotifPanel();"
            });
        }
    } catch (e) { }

    // 4. Pending manual tasks
    try {
        const manualPending = getFromLocalStorage(CONFIG_KEYS.TASKS, [])
            .filter(t => t.type === 'manual' && t.status !== 'completed');
        if (manualPending.length > 0) {
            items.push({
                icon: 'fa-clipboard-list', type: 'info',
                title: `${manualPending.length} ручних задач`,
                desc: 'Є невиконані ручні задачі',
                action: "showSection('tasks', document.querySelectorAll('.nav-btn')[3]); switchTaskTab('manual'); closeNotifPanel();"
            });
        }
    } catch (e) { }

    return items;
}

window.toggleNotifPanel = function () {
    const panel = document.getElementById('notif-panel');
    if (!panel) return;
    const isVisible = panel.style.display !== 'none';
    if (isVisible) {
        panel.style.display = 'none';
    } else {
        // Re-render panel
        const items = buildNotifications();
        const body = document.getElementById('notif-panel-body');
        if (items.length === 0) {
            body.innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:24px 0;font-size:0.88rem;">✅ Все гаразд, сповіщень немає</p>';
        } else {
            body.innerHTML = items.map(item => `
                <div class="notif-item" onclick="${item.action || ''}" style="${item.action ? 'cursor:pointer;' : ''}">
                    <div class="notif-item-icon ${item.type}"><i class="fa-solid ${item.icon}"></i></div>
                    <div class="notif-item-text">
                        <div class="notif-item-title">${item.title}</div>
                        <div class="notif-item-desc">${item.desc}</div>
                    </div>
                </div>
            `).join('');
        }
        // Remove and re-add for animation re-trigger
        panel.style.animation = 'none';
        panel.style.display = 'block';
        requestAnimationFrame(() => {
            panel.style.animation = '';
        });

        // Update bell badge
        const badge = document.getElementById('notif-bell-badge');
        const mobileBadge = document.getElementById('mobile-notif-bell-badge');
        if (badge) {
            badge.textContent = items.length || '';
            badge.style.display = items.length > 0 ? 'flex' : 'none';
        }
        if (mobileBadge) {
            mobileBadge.textContent = items.length || '';
            mobileBadge.style.display = items.length > 0 ? 'flex' : 'none';
        }
    }
};

// ============================================================
//  SIDEBAR LOGIC
// ============================================================
window.toggleSidebar = function () {
    const sidebar = document.getElementById('appSidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (!sidebar || !overlay) return;

    sidebar.classList.toggle('open');
    overlay.classList.toggle('active');
};

window.closeNotifPanel = function () {
    const panel = document.getElementById('notif-panel');
    if (panel) panel.style.display = 'none';
};

// Close panel when clicking outside
document.addEventListener('click', (e) => {
    const panel = document.getElementById('notif-panel');
    const bellBtn = document.getElementById('notifBellBtn');
    const mobileBellBtn = document.getElementById('mobileNotifBellBtn');

    const isClickOnBell = (bellBtn && bellBtn.contains(e.target)) ||
        (mobileBellBtn && mobileBellBtn.contains(e.target)) ||
        e.target === bellBtn || e.target === mobileBellBtn;

    if (panel && panel.style.display !== 'none' && !panel.contains(e.target) && !isClickOnBell) {
        panel.style.display = 'none';
    }
});

// ============================================================
//  ANIMATED COUNT-UP FOR DASHBOARD STATS
// ============================================================
function animateCountUp(element, targetValue, suffix = '', duration = 800) {
    if (!element) return;
    const isFloat = suffix === ' ₴' && targetValue % 1 !== 0;
    const startTime = performance.now();
    const startValue = 0;

    function update(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        // Ease-out cubic
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = startValue + (targetValue - startValue) * eased;
        element.textContent = (isFloat ? current.toFixed(0) : Math.round(current)) + suffix;
        if (progress < 1) requestAnimationFrame(update);
    }
    requestAnimationFrame(update);
}
window.animateCountUp = animateCountUp;


function showSection(sectionId, element, isBackAction = false) {
    const currentActive = document.querySelector('.content-section.active');
    const currentSelectedBtn = document.querySelector('.nav-btn.active');

    if (currentActive && currentActive.id !== sectionId && !isBackAction) {
        SECTION_HISTORY.push({
            id: currentActive.id,
            btn: currentSelectedBtn
        });
    }

    document.querySelectorAll('.content-section').forEach(s => s.classList.remove('active'));

    // Auto-close sidebar on mobile
    if (window.innerWidth <= 900) {
        const sidebar = document.getElementById('appSidebar');
        const overlay = document.getElementById('sidebarOverlay');
        if (sidebar && sidebar.classList.contains('open')) {
            sidebar.classList.remove('open');
            if (overlay) overlay.classList.remove('active');
        }
    }
    const section = document.getElementById(sectionId);
    if (section) section.classList.add('active');
    if (element) {
        document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
        element.classList.add('active');
    }

    // Update back button visibility
    const backBtn = document.getElementById('globalBackButton');
    if (backBtn) {
        if (SECTION_HISTORY.length > 0) {
            backBtn.style.display = 'flex';
        } else {
            backBtn.style.display = 'none';
        }
    }

    if (sectionId === 'multi-calculator') renderOrderList();
    if (sectionId === 'transactions') renderTransactionHistory();
    if (sectionId === 'admin-panel') {
        renderPerfumeList(); renderInventoryList(); renderBottleList();
        if (typeof renderUserManagement === 'function') renderUserManagement();
        if (typeof renderActivityLog === 'function') renderActivityLog();
    }
    if (sectionId === 'expenses') renderExpenseList();
    if (sectionId === 'dashboard') updateDashboard();
    if (sectionId === 'tasks') renderTasks();
    if (sectionId === 'client-crm') renderClientList();
}
window.showSection = showSection;

window.goBack = function () {
    if (SECTION_HISTORY.length === 0) return;
    const prev = SECTION_HISTORY.pop();
    showSection(prev.id, prev.btn, true);
};

// --- MOBILE BOTTOM NAV: active state sync ---
window.setMobNav = function (activeBtn) {
    document.querySelectorAll('.mob-nav-btn').forEach(b => b.classList.remove('active'));
    if (activeBtn) activeBtn.classList.add('active');
};

// --- POPULATE FORM OPTIONS ---
function populateFormOptions() {
    const markupSelects = document.querySelectorAll('#saleMarkupTierSingle, #saleMarkupTierOrder, #calcMarkupTier, #priceListMarkup');
    const sourceSelects = document.querySelectorAll('#saleSourceSingle, #saleSourceOrder, #historyFilterSource');
    const flaconSelects = document.querySelectorAll('#flaconVolume, #orderFlaconVolume, #calcFlaconVolume');

    markupSelects.forEach(s => s.innerHTML = '');
    sourceSelects.forEach(s => s.innerHTML = '<option value="">Всі</option>');
    flaconSelects.forEach(s => s.innerHTML = '');

    const fragMarkup = document.createDocumentFragment();
    Object.keys(MARKUP_PRESETS).forEach(name => {
        const option = document.createElement('option');
        option.value = name; option.textContent = `${name} (+${(MARKUP_PRESETS[name] * 100).toFixed(0)}%)`;
        fragMarkup.appendChild(option);
    });
    markupSelects.forEach(s => s.appendChild(fragMarkup.cloneNode(true)));

    const fragFlacon = document.createDocumentFragment();
    FLACON_VOLUMES.sort((a, b) => a - b).forEach(vol => {
        const option = document.createElement('option');
        option.value = vol; option.textContent = `${vol} мл (${FLACON_COSTS[vol] || 0} грн)`;
        fragFlacon.appendChild(option);
    });
    flaconSelects.forEach(s => s.appendChild(fragFlacon.cloneNode(true)));

    const promoVolSelect = document.getElementById('newPromoPerfumeVol');
    if (promoVolSelect) {
        promoVolSelect.innerHTML = '<option value="">Будь-який</option>';
        promoVolSelect.appendChild(fragFlacon.cloneNode(true));
    }

    const fragSource = document.createDocumentFragment();
    SALES_SOURCES.forEach(source => {
        const option = document.createElement('option'); option.value = source; option.textContent = source;
        fragSource.appendChild(option);
    });
    sourceSelects.forEach(s => s.appendChild(fragSource.cloneNode(true)));

    const perfumeList = document.getElementById('perfumeList');
    if (perfumeList) {
        perfumeList.innerHTML = '';
        const fragPerfume = document.createDocumentFragment();
        Object.keys(PERFUME_PRICES).sort().forEach(name => {
            const option = document.createElement('option'); option.value = name;
            fragPerfume.appendChild(option);
        });
        perfumeList.appendChild(fragPerfume);
    }

    const clientList = document.getElementById('clientList');
    if (clientList) {
        clientList.innerHTML = '';
        const clients = new Set(getTransactions().map(t => t.clientName).filter(Boolean));
        const fragClient = document.createDocumentFragment();
        clients.forEach(name => {
            const option = document.createElement('option'); option.value = name;
            fragClient.appendChild(option);
        });
        clientList.appendChild(fragClient);
    }

    const smmSelect = document.getElementById('smmPerfumeSelect');
    if (smmSelect) {
        smmSelect.innerHTML = '<option value="">-- Оберіть парфум --</option>';
        const fragSMM = document.createDocumentFragment();
        Object.keys(PERFUME_PRICES).sort().forEach(name => {
            const option = document.createElement('option'); option.value = name; option.textContent = name;
            fragSMM.appendChild(option);
        });
        smmSelect.appendChild(fragSMM);
    }

    // Manual SMM Selection
    const manualSmmSelects = document.querySelectorAll('.manual-smm-select');
    if (manualSmmSelects.length > 0) {
        manualSmmSelects.forEach((select, i) => {
            select.innerHTML = `<option value="">-- Оберіть ${i + 1}-й парфум --</option>`;
            const fragManual = document.createDocumentFragment();
            Object.keys(PERFUME_PRICES).sort().forEach(name => {
                const option = document.createElement('option'); option.value = name; option.textContent = name;
                fragManual.appendChild(option);
            });
            select.appendChild(fragManual);
        });
    }
}
window.populateFormOptions = populateFormOptions;

window.toggleManualSmmList = function () {
    const category = document.getElementById('smmListCategory').value;
    const container = document.getElementById('manualSmmListContainer');
    if (container) {
        container.style.display = (category === 'manual') ? 'block' : 'none';
        if (category === 'manual') {
            container.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }
};

// --- MODAL UTILS ---
function closeModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.remove('active');
    modal.style.display = '';
}
window.closeModal = closeModal;

// Click-outside to close modals
window.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal')) {
        closeModal(e.target.id);
    }
});

// --- RECEIPT MODAL ---
function generateReceiptHTML(orderItems, totalOriginal, clientName, ttn = null, discount = 0, isCod = false, advancePayment = 0) {
    const discountAmount = totalOriginal * (discount / 100);
    const finalTotal = totalOriginal - discountAmount;
    const date = new Date().toLocaleDateString('uk-UA');

    const itemsHtml = orderItems.map((item, index) =>
        `<p style="margin: 5px 0; display: flex; justify-content: space-between; font-size: 0.95rem;"><span>${index + 1}. ${item.name} (${item.vol} мл)</span><span class="text-bold">${item.revenue.toFixed(2)} ₴</span></p>`
    ).join('');
    const ttnDisplay = ttn ? `<p style="margin: 10px 0; font-weight: 600;">📦 ТТН: ${ttn}</p>` : '';

    let totalsHtml = `<div class="receipt-total">Разом: ${finalTotal.toFixed(2)} ₴</div>`;
    if (discount > 0) {
        totalsHtml = `
            <div style="border-top: 2px dashed var(--border); margin-top:15px; padding-top:10px; text-align:right;">
                <p>Сума: ${totalOriginal.toFixed(2)} ₴</p>
                <p style="color:var(--secondary);">Знижка (${discount}%): -${discountAmount.toFixed(2)} ₴</p>
                <div style="font-size: 1.5rem; font-weight: 800; color: var(--primary); margin-top:5px;">Разом: ${finalTotal.toFixed(2)} ₴</div>
            </div>`;
    }
    
    let paymentHtml = '';
    if (isCod) {
        let remaining = finalTotal - advancePayment;
        paymentHtml = `<div style="border-top: 1px dashed var(--border); margin-top:5px; padding-top:5px; font-weight: 600;">
            ${advancePayment > 0 ? `<p style="color: #047857; margin:2px 0;">Аванс: ${advancePayment.toFixed(0)} ₴</p>` : ''}
            <p style="color: #b45309; margin:2px 0;">Наклад. платіж: ${remaining.toFixed(0)} ₴</p>
        </div>`;
        totalsHtml += paymentHtml;
    } else if (advancePayment > 0) {
        let remaining = finalTotal - advancePayment;
        paymentHtml = `<div style="border-top: 1px dashed var(--border); margin-top:5px; padding-top:5px; font-weight: 600;">
            <p style="color: #047857; margin:2px 0;">Сплачено: ${advancePayment.toFixed(0)} ₴</p>
            ${remaining > 0 ? `<p style="color: #b45309; margin:2px 0;">Залишок: ${remaining.toFixed(0)} ₴</p>` : ''}
        </div>`;
        totalsHtml += paymentHtml;
    }

    return `<div style="max-width: 300px; margin: 0 auto; padding: 15px; border: 1px dashed var(--border); border-radius: 5px; font-family: monospace; color: var(--text-main);">
        <h3 style="text-align: center; margin-bottom: 5px; color: var(--primary);">PerfumeFlow</h3>
        <p style="text-align: center; margin-bottom: 15px; border-bottom: 1px dashed var(--border); padding-bottom: 5px; font-size: 0.85rem;">Дата: ${date} | Клієнт: ${clientName}</p>
        ${itemsHtml}${ttnDisplay}${totalsHtml}
        <p style="text-align: center; margin-top: 20px; font-size: 0.9rem; color: var(--text-muted);" class="no-print">Дякуємо!</p>
        <div class="no-print admin-buttons-group" style="margin-top: 20px; text-align: center; display: flex; flex-direction: column; gap: 10px;">
            <button onclick="window.generateSocialImageReceipt()" style="background: linear-gradient(135deg, #e1306c, #833ab4); color: white; border: none; border-radius: 8px; padding: 12px; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px;">
                <i class="fa-solid fa-camera-retro"></i> Зберегти для ТГ/Інсти (Картинка)
            </button>
            <div style="display: flex; gap: 10px;">
                <button onclick="window.print()" style="background-color: var(--secondary); flex-grow: 1; color: white; border: none; border-radius: 4px; padding: 8px; cursor: pointer;">🖨️ Друк</button>
                <button onclick="closeReceiptModal()" style="background-color: var(--text-muted); flex-grow: 1; color: white; border: none; border-radius: 4px; padding: 8px; cursor: pointer;">Закрити</button>
            </div>
        </div>
    </div>`;
}

function showModalReceipt(orderItems, totalRounded, clientName, ttn = null, discount = 0, isCod = false, advancePayment = 0) {
    window.currentReceiptData = { orderItems, totalRounded, clientName, ttn, discount, isCod, advancePayment };
    const receiptContent = document.getElementById('receiptContent');
    if (receiptContent) receiptContent.innerHTML = generateReceiptHTML(orderItems, totalRounded, clientName, ttn, discount, isCod, advancePayment);
    const modal = document.getElementById('receiptModal');
    if (modal) modal.classList.add('active');
}
window.showModalReceipt = showModalReceipt;
window.closeReceiptModal = function () { closeModal('receiptModal'); };

// --- BEAUTIFUL RECEIPT GENERATOR (INSTA/TG) ---
window.generateSocialImageReceipt = async function() {
    if (typeof html2canvas === 'undefined') {
        showToast('Бібліотека не завантажена. Зачекайте або оновіть сторінку', 'error');
        return;
    }
    
    // Change button state
    const btn = event.currentTarget || document.activeElement;
    const oldHtml = btn.innerHTML;
    if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Створення...';

    const data = window.currentReceiptData;
    if (!data) return;
    
    const { orderItems, totalRounded, clientName, ttn, discount } = data;
    const discountAmount = totalRounded * (discount / 100);
    const finalTotal = totalRounded - discountAmount;
    
    // Create off-screen container
    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.top = '-9999px';
    container.style.left = '-9999px';
    container.style.width = '800px'; 
    container.style.padding = '60px';
    container.style.background = 'linear-gradient(135deg, #f0e6ff 0%, #fdfbfb 100%)'; 
    container.style.color = '#1f2937';
    container.style.fontFamily = "'Inter', sans-serif";
    container.style.boxSizing = 'border-box';
    
    // Items
    let itemsHtml = orderItems.map((item, index) =>
        `<div style="display:flex; justify-content:space-between; margin-bottom: 25px; font-size: 28px; line-height: 1.4;">
            <span style="font-weight: 600;">${item.name} <span style="color:#6b7280; font-weight: 500;">(${item.vol} мл)</span></span>
            <span style="font-weight: 800; color: #111827;">${item.revenue.toFixed(0)} ₴</span>
        </div>`
    ).join('');
    
    let discountHtml = '';
    if (discount > 0) {
        discountHtml = `
            <div style="display:flex; justify-content:space-between; margin-bottom: 20px; font-size: 26px; color:#ef4444; font-weight: 600;">
                <span>Знижка (${discount}%)</span>
                <span>-${discountAmount.toFixed(0)} ₴</span>
            </div>`;
    }
    
    let paymentSocialHtml = '';
    const isCod = data.isCod || false;
    const advancePayment = data.advancePayment || 0;
    
    if (isCod) {
        let remaining = finalTotal - advancePayment;
        paymentSocialHtml = `
            ${advancePayment > 0 ? `<div style="display:flex; justify-content:space-between; margin-bottom: 12px; font-size: 24px; color:#10b981; font-weight: 600;"><span>Сплачено авансом:</span><span>${advancePayment.toFixed(0)} ₴</span></div>` : ''}
            <div style="display:flex; justify-content:space-between; align-items: flex-end; margin-top: 15px; padding-top: 15px; border-top: 2px dashed #e5e7eb;">
                <span style="font-size: 28px; font-weight: 700; color: #f59e0b;">Оплата на пошті:</span>
                <span style="color: #f59e0b; font-size: 44px; font-weight: 900; line-height: 1;">${remaining.toFixed(0)} ₴</span>
            </div>
        `;
    } else if (advancePayment > 0) {
        let remaining = finalTotal - advancePayment;
        paymentSocialHtml = `
            <div style="display:flex; justify-content:space-between; margin-bottom: 12px; font-size: 24px; color:#10b981; font-weight: 600;"><span>Сплачено:</span><span>${advancePayment.toFixed(0)} ₴</span></div>
            ${remaining > 0 ? `<div style="display:flex; justify-content:space-between; align-items: flex-end; margin-top: 15px; padding-top: 15px; border-top: 2px dashed #e5e7eb;">
                <span style="font-size: 28px; font-weight: 700; color: #f59e0b;">Залишок до оплати:</span>
                <span style="color: #f59e0b; font-size: 44px; font-weight: 900; line-height: 1;">${remaining.toFixed(0)} ₴</span>
            </div>` : ''}
        `;
    }

    container.innerHTML = `
        <div style="background: white; border-radius: 40px; padding: 60px; box-shadow: 0 25px 50px -12px rgba(124,58,237, 0.15); border: 2px solid rgba(124,58,237, 0.1); width: 100%; box-sizing: border-box;">
            <div style="text-align:center; margin-bottom: 50px;">
                <div style="font-size: 64px; font-weight: 900; background: linear-gradient(135deg, #7c3aed, #db2777); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">PerfumeFlow</div>
                <div style="font-size: 24px; color: #6b7280; margin-top: 15px; text-transform: uppercase; letter-spacing: 4px; font-weight: 600;">Ваше замовлення</div>
            </div>
            
            <div style="margin-bottom: 50px; background: #f9fafb; border-radius: 20px; padding: 30px; font-size: 24px; border: 1px dashed #e5e7eb;">
                <div style="display:flex; justify-content:space-between; margin-bottom: 15px;">
                    <span style="color:#6b7280;">Клієнт:</span>
                    <span style="font-weight:700; color: #111827;">${clientName || 'Гість'}</span>
                </div>
                ${ttn ? `
                <div style="display:flex; justify-content:space-between;">
                    <span style="color:#6b7280;">Доставка (ТТН):</span>
                    <span style="font-weight:700; color:#3b82f6;">${ttn}</span>
                </div>` : ''}
            </div>

            <div style="border-top: 3px dashed #e5e7eb; padding-top: 50px; margin-bottom: 50px;">
                ${itemsHtml}
            </div>
            
            <div style="border-top: 4px solid #111827; padding-top: 40px; margin-bottom: 20px;">
                ${discountHtml}
                <div style="display:flex; justify-content:space-between; align-items: flex-end;">
                    <span style="font-size: 32px; font-weight: 700; color: #4b5563;">Загальна сума:</span>
                    <span style="color: #7c3aed; font-size: 52px; font-weight: 900; line-height: 1;">${finalTotal.toFixed(0)} ₴</span>
                </div>
            </div>
            
            ${paymentSocialHtml}
            
            <div style="text-align: center; margin-top: 60px; font-size: 24px; color: #9ca3af; font-weight: 500;">
                Дякуємо, що обираєте нас! 🤍
            </div>
        </div>
    `;
    
    document.body.appendChild(container);

    try {
        const canvas = await html2canvas(container, {
            scale: 2, // 2x for sharp retina display
            useCORS: true,
            backgroundColor: null,
            logging: false
        });
        
        const imgData = canvas.toDataURL('image/jpeg', 0.95);
        const link = document.createElement('a');
        link.download = `Замовлення_${clientName || 'Клієнт'}_${new Date().toLocaleDateString('uk-UA').replace(/\./g, '-')}.jpg`;
        link.href = imgData;
        link.click();
        
        showToast('✅ Картинку успішно збережено!', 'success');
    } catch (e) {
        showToast('❌ Помилка генерації: ' + e.message, 'error');
    } finally {
        document.body.removeChild(container);
        if (btn) btn.innerHTML = oldHtml;
    }
}

// --- SYNC MODAL ---
window.showSyncModal = function () {
    const allData = {};
    Object.values(CONFIG_KEYS).forEach(key => allData[key] = JSON.parse(localStorage.getItem(key) || 'null'));
    const out = document.getElementById('syncDataOutput');
    if (out) out.value = JSON.stringify(allData);
    const modal = document.getElementById('syncModal');
    if (modal) modal.classList.add('active');
};
window.closeSyncModal = function () { closeModal('syncModal'); };
window.copySyncData = function () {
    const el = document.getElementById('syncDataOutput');
    if (el) { el.select(); document.execCommand('copy'); showToast('Скопійовано!', 'success'); }
};
window.importDataFromSync = function () {
    try {
        const data = JSON.parse(document.getElementById('syncDataInput').value);
        if (confirm('Це перезапише дані! Продовжити?')) {
            Object.keys(data).forEach(key => { if (data[key]) localStorage.setItem(key, JSON.stringify(data[key])); });
            location.reload();
        }
    } catch (e) { showToast('Помилка формату', 'error'); }
};

// --- EXPORT / IMPORT ---
window.exportDataToJSON = function () {
    const allData = {};
    Object.values(CONFIG_KEYS).forEach(key => {
        const item = localStorage.getItem(key);
        allData[key] = item ? JSON.parse(item) : null;
    });
    const dataStr = JSON.stringify(allData, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const dl = document.createElement('a');
    dl.setAttribute('href', url);
    dl.setAttribute('download', 'crm_backup_' + new Date().toISOString().slice(0, 10) + '.json');
    document.body.appendChild(dl);
    dl.click();
    document.body.removeChild(dl);
    URL.revokeObjectURL(url);
    showToast('Бек-ап успішно створено!', 'success');
};

window.importDataFromJSON = function () {
    const fileInput = document.getElementById('importFileInput');
    if (!fileInput.files || !fileInput.files.length) {
        showToast('⚠️ Виберіть файл перед відновленням!', 'error');
        return;
    }
    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const data = JSON.parse(e.target.result);
            if (confirm('⚠️ УВАГА: Всі поточні дані будуть замінені даними з файлу. Продовжити?')) {
                Object.keys(data).forEach(key => {
                    if (Object.values(CONFIG_KEYS).includes(key) && data[key] !== null) {
                        localStorage.setItem(key, JSON.stringify(data[key]));
                    }
                });
                showToast('Дані успішно відновлено! Оновлення...', 'success');
                setTimeout(() => location.reload(), 1500);
            }
        } catch (err) {
            showToast(`❌ Помилка читання файлу: ${err.message}`, 'error');
        }
    };
    reader.onerror = function () { showToast('❌ Помилка завантаження файлу', 'error'); };
    reader.readAsText(fileInput.files[0]);
};

// --- SETTINGS MODAL ---
window.openSettingsModal = function () {
    const modal = document.getElementById('settingsModal');
    if (!modal) return;
    modal.classList.add('active');
    modal.style.display = 'block';

    // Load Gemini API settings
    const apiInput = document.getElementById('apiKeyInput');
    if (apiInput) apiInput.value = localStorage.getItem('gemini_api_key') || '';

    // Load Admin PIN
    const pinInput = document.getElementById('adminPinInput');
    if (pinInput) pinInput.value = localStorage.getItem(CONFIG_KEYS.ADMIN_PIN) || '';

    // Load Supabase Settings
    const config = typeof getSupabaseConfig === 'function' ? getSupabaseConfig() : {};
    const urlInput = document.getElementById('supabaseUrlInput');
    const keyInput = document.getElementById('supabaseKeyInput');
    if (urlInput) urlInput.value = config.url || '';
    if (keyInput) keyInput.value = config.key || '';
    if (typeof updateSyncStatus === 'function') updateSyncStatus();
    const savedModel = localStorage.getItem('gemini_model') || 'gemini-2.0-flash';
    const modelSelect = document.getElementById('geminiModelSelect');
    if (modelSelect) modelSelect.value = savedModel;

    const goalInput = document.getElementById('monthlyGoalInput');
    if (goalInput) goalInput.value = localStorage.getItem(CONFIG_KEYS.MONTHLY_GOAL) || '100000';

    // Load Telegram settings
    const botToken = localStorage.getItem('telegram_bot_token') || '';
    const channelId = localStorage.getItem('telegram_channel_id') || '';
    const ownerId = localStorage.getItem('telegram_owner_id') || '';

    const botInput = document.getElementById('telegramBotTokenInput');
    const channelInput = document.getElementById('telegramChannelIdInput');
    const ownerInput = document.getElementById('telegramOwnerIdInput');

    if (botInput) botInput.value = botToken;
    if (channelInput) channelInput.value = channelId;
    if (ownerInput) ownerInput.value = ownerId;

    // Load Nova Poshta settings
    if (typeof loadNpSettings === 'function') loadNpSettings();

    // Load Ukrposhta settings
    if (typeof loadUkrSettings === 'function') loadUkrSettings();

    // Render promo codes list
    TEMP_PROMO_PERFUMES = [];
    if (typeof renderTempPromoPerfumes === 'function') renderTempPromoPerfumes();
    renderPromoCodesList();
};
window.closeSettingsModal = function () { closeModal('settingsModal'); };
window.saveApiKey = function (key) { localStorage.setItem('gemini_api_key', key.trim()); showToast('Ключ збережено', 'success'); };
window.saveGeminiKey = function (key) { window.saveApiKey(key); };

window.saveMonthlyGoal = function (val) {
    if (!val || val < 0) val = 100000;
    localStorage.setItem(CONFIG_KEYS.MONTHLY_GOAL, val);
    showToast(`📝 Ціль на місяць оновлено!`, 'success');
    if (document.getElementById('dashboard').classList.contains('active')) {
        updateDashboard();
    }
};

// --- ADMIN MODE LOGIC ---
window.saveAdminPin = function (pin) {
    localStorage.setItem(CONFIG_KEYS.ADMIN_PIN, pin.trim());
    showToast('PIN-код Адміністратора збережено!', 'success');
};

window.toggleAdminMode = function () {
    const savedPin = localStorage.getItem(CONFIG_KEYS.ADMIN_PIN) || '';
    const isAdmin = localStorage.getItem(CONFIG_KEYS.IS_ADMIN) === 'true';

    if (isAdmin) {
        // Switch to Manager Mode
        localStorage.setItem(CONFIG_KEYS.IS_ADMIN, 'false');
        showToast('🔓 Вихід з режиму Адміністратора', 'info');
        applyAdminRestrictions();
    } else {
        // Switch to Admin Mode
        if (!savedPin) {
            // Free entry if no PIN set
            localStorage.setItem(CONFIG_KEYS.IS_ADMIN, 'true');
            showToast('✅ Режим Адміністратора увімкнено', 'success');
            applyAdminRestrictions();
        } else {
            const modal = document.getElementById('adminPinModal');
            if (modal) {
                const input = document.getElementById('adminPinInputModal');
                if (input) input.value = '';
                modal.classList.add('active');
                modal.style.display = 'block';
                setTimeout(() => { if (input) input.focus(); }, 100);
            }
        }
    }
};

window.closeAdminPinModal = function () {
    closeModal('adminPinModal');
};

window.verifyAdminPinModal = function () {
    const savedPin = localStorage.getItem(CONFIG_KEYS.ADMIN_PIN) || '';
    const entered = document.getElementById('adminPinInputModal')?.value;

    if (entered === savedPin) {
        localStorage.setItem(CONFIG_KEYS.IS_ADMIN, 'true');
        showToast('✅ Режим Адміністратора увімкнено', 'success');
        applyAdminRestrictions();
        closeAdminPinModal();
    } else {
        showToast('❌ Невірний PIN-код', 'error');
        const input = document.getElementById('adminPinInputModal');
        if (input) { input.value = ''; input.focus(); }
    }
};

window.applyAdminRestrictions = function () {
    const isAdmin = localStorage.getItem(CONFIG_KEYS.IS_ADMIN) === 'true';
    const savedPin = localStorage.getItem(CONFIG_KEYS.ADMIN_PIN) || '';

    // Force Admin true if NO pin is set at all (first run / default)
    const effectiveAdmin = isAdmin || !savedPin;

    const lockIcons = document.querySelectorAll('#adminLockIcon, #adminLockIconModal');
    const lockText = document.getElementById('adminLockText');

    lockIcons.forEach(lockIcon => {
        lockIcon.className = effectiveAdmin ? 'fa-solid fa-lock-open' : 'fa-solid fa-lock';
        lockIcon.style.color = effectiveAdmin ? 'var(--success)' : 'var(--text-muted)';
    });
    if (lockText) {
        lockText.textContent = effectiveAdmin ? ' Відкрито' : ' Заблоковано';
    }

    const btnDash = document.getElementById('nav-btn-dashboard');
    const btnAdmin = document.getElementById('nav-btn-admin');

    if (!effectiveAdmin) {
        if (btnDash) btnDash.style.display = 'none';
        if (btnAdmin) btnAdmin.style.display = 'none';

        // Redirect if currently on a restricted page
        const currentActive = document.querySelector('.content-section.active');
        if (currentActive && (currentActive.id === 'dashboard' || currentActive.id === 'admin-panel')) {
            showSection('multi-calculator', document.querySelectorAll('.nav-btn')[1]);
        }
    } else {
        if (btnDash) btnDash.style.display = 'flex';
        if (btnAdmin) btnAdmin.style.display = 'flex';
    }

    // Refresh history if the tab is open (to hide/show profits)
    if (typeof renderTransactionHistory === 'function') {
        renderTransactionHistory();
    }
};

// Listen on load to apply restrictions
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(applyAdminRestrictions, 100);
});

// --- FAB MENU ---
window.toggleFabMenu = function () {
    const menu = document.getElementById('fabMenu');
    const button = document.querySelector('.fab-button');
    if (menu) menu.classList.toggle('active');
    if (button) button.classList.toggle('active');
};

window.fabAction = function (action) {
    toggleFabMenu();
    switch (action) {
        case 'order':
            showSection('multi-calculator', document.querySelectorAll('.nav-btn')[1]);
            setTimeout(() => document.getElementById('orderPerfumeName')?.focus(), 300);
            break;
        case 'scan':
            showSection('admin-panel', document.querySelectorAll('.nav-btn')[6]);
            setTimeout(() => {
                const scanInput = document.getElementById('inventoryBarcodeScan');
                if (scanInput) { scanInput.focus(); scanInput.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
            }, 300);
            break;
        case 'task':
            showSection('tasks', document.querySelectorAll('.nav-btn')[3]);
            if (typeof switchTaskTab === 'function') switchTaskTab('manual');
            setTimeout(() => document.getElementById('manualTaskInput')?.focus(), 300);
            break;
    }
};

// Close FAB when clicking outside
document.addEventListener('click', (e) => {
    const fabContainer = document.querySelector('.fab-container');
    const fabMenu = document.getElementById('fabMenu');
    if (fabMenu && fabContainer && !fabContainer.contains(e.target)) {
        fabMenu.classList.remove('active');
        document.querySelector('.fab-button')?.classList.remove('active');
    }
});

// --- SAVE SETTINGS ---
window.saveSettings = function () {
    const key = document.getElementById('apiKeyInput')?.value?.trim();
    const model = document.getElementById('geminiModelSelect')?.value;
    if (key) localStorage.setItem('gemini_api_key', key);
    if (model) localStorage.setItem('gemini_model', model);
    showToast('Налаштування збережено', 'success');
    closeSettingsModal();
};

// --- PROMO CODES MANAGEMENT ---
let TEMP_PROMO_PERFUMES = [];

window.addTempPromoPerfume = function () {
    const nameInput = document.getElementById('newPromoPerfumeName');
    const volInput = document.getElementById('newPromoPerfumeVol');
    const name = nameInput?.value?.trim();
    const vol = volInput?.value || null;

    if (!name) { showToast('⚠️ Оберіть парфум', 'warning'); return; }

    // Check if duplicate
    const exists = TEMP_PROMO_PERFUMES.some(p => p.name === name && p.vol === vol);
    if (!exists) {
        TEMP_PROMO_PERFUMES.push({ name, vol });
        renderTempPromoPerfumes();
        nameInput.value = '';
        volInput.value = '';
    } else {
        showToast('⚠️ Цей парфум вже додано в умову', 'warning');
    }
};

window.removeTempPromoPerfume = function (index) {
    TEMP_PROMO_PERFUMES.splice(index, 1);
    renderTempPromoPerfumes();
};

window.renderTempPromoPerfumes = function () {
    const container = document.getElementById('tempPromoPerfumesList');
    if (!container) return;

    if (TEMP_PROMO_PERFUMES.length === 0) {
        container.innerHTML = '<div style="font-size:0.8rem; color:var(--text-muted);">Нині діє на ВСЕ замовлення.</div>';
        return;
    }

    container.innerHTML = TEMP_PROMO_PERFUMES.map((p, i) => `
        <div style="display:flex; justify-content:space-between; align-items:center; background:var(--bg-card); padding:4px 8px; border-radius:4px; font-size:0.85rem; border:1px solid var(--border);">
            <span>${p.name} <span style="color:var(--text-muted); font-size:0.8rem;">(${p.vol ? p.vol + 'мл' : 'Будь-який'})</span></span>
            <button class="btn-sm btn-danger" style="padding:2px 6px; min-width:auto; margin:0;" onclick="removeTempPromoPerfume(${i})"><i class="fa-solid fa-times"></i></button>
        </div>
    `).join('');
};

window.addPromoCode = function () {
    const codeInput = document.getElementById('newPromoCode');
    const discountInput = document.getElementById('newPromoDiscount');
    const minAmountInput = document.getElementById('newPromoMinAmount');

    const code = (codeInput?.value || '').trim().toUpperCase();
    const discount = parseInt(discountInput?.value || '0');
    const minAmount = parseInt(minAmountInput?.value) || 0;

    if (!code) { showToast('⚠️ Введіть промокод!', 'warning'); return; }
    if (!discount || discount < 1 || discount > 99) { showToast('⚠️ Введіть знижку від 1 до 99%!', 'warning'); return; }

    PROMO_CODES[code] = {
        discount: discount,
        minAmount: minAmount,
        targetPerfumes: [...TEMP_PROMO_PERFUMES]
    };

    savePromoCodes();
    renderPromoCodesList();

    codeInput.value = '';
    discountInput.value = '';
    if (minAmountInput) minAmountInput.value = '';
    TEMP_PROMO_PERFUMES = [];
    renderTempPromoPerfumes();

    showToast(`✅ Промокод "${code}" збережено!`, 'success');
};

window.deletePromoCode = function (code) {
    if (!confirm(`Видалити промокод "${code}"?`)) return;
    delete PROMO_CODES[code];
    savePromoCodes();
    renderPromoCodesList();
    showToast(`Промокод "${code}" видалено`, 'success');
};

window.renderPromoCodesList = function () {
    const container = document.getElementById('promoCodesList');
    if (!container) return;
    const codes = Object.entries(PROMO_CODES);
    if (codes.length === 0) {
        container.innerHTML = '<p style="color:var(--text-muted); font-size:0.85rem; text-align:center; padding:10px;">Промокодів ще немає</p>';
        return;
    }
    container.innerHTML = codes.map(([code, data]) => {
        let disc = data;
        let minAmt = 0;
        let targets = [];
        if (typeof data === 'object') {
            disc = data.discount;
            minAmt = data.minAmount || 0;
            targets = data.targetPerfumes || [];
        }

        let conditionsHtml = '';
        if (minAmt > 0) conditionsHtml += `<span class="badge-blue" style="font-size:0.7rem; padding:2px 6px; border-radius:4px; background:rgba(59, 130, 246, 0.1); color:#3b82f6;">Від ${minAmt}₴</span> `;
        if (targets.length > 0) {
            const targetsText = targets.map(t => `${t.name} (${t.vol ? t.vol + 'мл' : 'Всі'})`).join(', ');
            conditionsHtml += `<span class="badge-violet" style="font-size:0.7rem; padding:2px 6px; border-radius:4px; background:rgba(124, 58, 237, 0.1); color:#7c3aed;" title="${targetsText}">Тільки обрані (${targets.length})</span>`;
        } else {
            conditionsHtml += `<span class="badge-green" style="font-size:0.7rem; padding:2px 6px; border-radius:4px; background:rgba(16, 185, 129, 0.1); color:#10b981;">На все</span>`;
        }

        return `<div style="display:flex; align-items:center; justify-content:space-between; padding:8px 12px; background:rgba(var(--primary-rgb),0.06); border-radius:8px; margin-bottom:6px; border:1px solid rgba(var(--primary-rgb),0.15);">
            <div style="display:flex; flex-direction:column; gap:4px;">
                <div>
                    <span style="font-weight:700; font-size:0.95rem; letter-spacing:1px; color:var(--primary);">🎟️ ${code}</span>
                    <span style="margin-left:10px; color:var(--secondary); font-weight:600;">-${disc}%</span>
                </div>
                <div style="display:flex; gap:5px;">
                    ${conditionsHtml}
                </div>
            </div>
            <button class="btn-sm btn-danger" onclick="deletePromoCode('${code.replace(/'/g, "\\'")}')"><i class="fa-solid fa-trash"></i></button>
        </div>`;
    }).join('');
};

// --- MOBILE TOUCH GESTURES (REMOVED) ---
// Native browser pull-to-refresh is sufficient and doesn't cause DOM leaks.

// --- PUSH NOTIFICATIONS ---
window.requestNotificationPermission = async function () {
    if (!('Notification' in window)) { showToast('❌ Ваш браузер не підтримує нотифікації', 'error'); return false; }
    if (Notification.permission === 'granted') { showToast('✅ Нотифікації вже дозволені', 'success'); return true; }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
        showToast('✅ Нотифікації увімкнено!', 'success');
        scheduleNotificationChecks();
        return true;
    } else { showToast('❌ Нотифікації заблоковані', 'error'); return false; }
};

function showLocalNotification(title, options = {}) {
    if ('Notification' in window && Notification.permission === 'granted') {
        const notification = new Notification(title, { icon: './icon-192.png', badge: './icon-192.png', vibrate: [200, 100, 200], ...options });
        notification.onclick = () => { window.focus(); notification.close(); };
    }
}

function checkLowStockAlerts() {
    const threshold = 30;
    const lowStockItems = Object.entries(PERFUME_STOCK).filter(([, stock]) => stock > 0 && stock < threshold);
    if (lowStockItems.length > 0 && Notification.permission === 'granted') {
        const names = lowStockItems.map(([name]) => name).slice(0, 3).join(', ');
        showLocalNotification('⚠️ Низький залишок', {
            body: `Закінчується: ${names}${lowStockItems.length > 3 ? ` та інші (${lowStockItems.length - 3})` : ''}`,
            tag: 'low-stock'
        });
    }
}

function checkTaskReminders() {
    const now = new Date();
    const pendingTasks = TASKS.filter(t => !t.completed);
    if (pendingTasks.length > 0 && Notification.permission === 'granted') {
        const todayTasks = pendingTasks.filter(t => new Date(t.timestamp).toDateString() === now.toDateString());
        if (todayTasks.length > 0) {
            showLocalNotification('📋 Нагадування про задачі', {
                body: `У вас ${todayTasks.length} невиконаних задач на сьогодні`,
                tag: 'task-reminder'
            });
        }
    }
}

function scheduleNotificationChecks() {
    setInterval(() => { checkLowStockAlerts(); checkTaskReminders(); }, 60 * 60 * 1000);
    setTimeout(() => { checkLowStockAlerts(); checkTaskReminders(); }, 5000);
}

// Auto-request permission once
if (localStorage.getItem('notification_prompted') !== 'true') {
    setTimeout(() => {
        if (Notification.permission === 'default') {
            const ask = confirm('Увімкнути нотифікації для нагадувань про задачі та низькі залишки?');
            if (ask) requestNotificationPermission();
            localStorage.setItem('notification_prompted', 'true');
        } else if (Notification.permission === 'granted') {
            scheduleNotificationChecks();
        }
    }, 10000);
} else if (Notification.permission === 'granted') {
    scheduleNotificationChecks();
}
