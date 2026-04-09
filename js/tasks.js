// ==========================================
//  TASKS — Task management (orders + manual)
// ==========================================

// ---- Badge helper ----
window.updateNavBadges = function () {
    // --- Tasks badge: pending orders + pending manual tasks ---
    const completedIds = getCompletedOrders();
    const txs = getTransactions().filter(t => t.orderId);
    const uniqueOrderIds = [...new Set(txs.map(t => t.orderId))];
    const pendingOrders = uniqueOrderIds.filter(id => !completedIds.includes(id)).length;

    const pendingManual = getTasks().filter(t => t.type === 'manual' && t.status !== 'completed').length;
    const totalTasksBadge = pendingOrders + pendingManual;

    const badgeTasks = document.getElementById('badge-tasks');
    if (badgeTasks) {
        if (totalTasksBadge > 0) {
            badgeTasks.textContent = totalTasksBadge > 99 ? '99+' : totalTasksBadge;
            badgeTasks.style.display = 'inline-flex';
        } else {
            badgeTasks.style.display = 'none';
        }
    }

    // Sync mobile bottom nav tasks badge
    const mobBadgeTasks = document.getElementById('mob-badge-tasks');
    if (mobBadgeTasks) {
        if (totalTasksBadge > 0) {
            mobBadgeTasks.textContent = totalTasksBadge > 99 ? '99+' : totalTasksBadge;
            mobBadgeTasks.style.display = 'flex';
        } else {
            mobBadgeTasks.style.display = 'none';
        }
    }

    // --- Admin badge: items with stock ≤ 15ml ---
    let lowStockCount = 0;
    if (typeof PERFUME_STOCK !== 'undefined') {
        Object.keys(PERFUME_STOCK).forEach(name => {
            if ((PERFUME_STOCK[name] || 0) <= 15) lowStockCount++;
        });
    }

    const badgeAdmin = document.getElementById('badge-admin');
    if (badgeAdmin) {
        if (lowStockCount > 0) {
            badgeAdmin.textContent = lowStockCount > 99 ? '99+' : lowStockCount;
            badgeAdmin.style.display = 'inline-flex';
        } else {
            badgeAdmin.style.display = 'none';
        }
    }

    // Sync mobile bottom nav admin badge
    const mobBadgeAdmin = document.getElementById('mob-badge-admin');
    if (mobBadgeAdmin) {
        if (lowStockCount > 0) {
            mobBadgeAdmin.textContent = lowStockCount > 99 ? '99+' : lowStockCount;
            mobBadgeAdmin.style.display = 'flex';
        } else {
            mobBadgeAdmin.style.display = 'none';
        }
    }
}

window.switchTaskTab = function (tabName) {
    const ordersView = document.getElementById('task-view-orders');
    const manualView = document.getElementById('task-view-manual');
    const ordersTab = document.getElementById('tab-orders');
    const manualTab = document.getElementById('tab-manual');
    if (tabName === 'orders') {
        ordersView.style.display = 'block'; manualView.style.display = 'none';
        ordersTab.classList.add('active'); manualTab.classList.remove('active'); renderTasksOrders();
    } else {
        ordersView.style.display = 'none'; manualView.style.display = 'block';
        ordersTab.classList.remove('active'); manualTab.classList.add('active'); renderTasksManual();
    }
}

function getTasks() { return getFromLocalStorage(CONFIG_KEYS.TASKS, []); }
function saveTasks(tasks) { saveToLocalStorage(CONFIG_KEYS.TASKS, tasks); }
function getCompletedOrders() { return getFromLocalStorage(CONFIG_KEYS.COMPLETED_ORDERS, []); }
function saveCompletedOrders(ids) { saveToLocalStorage(CONFIG_KEYS.COMPLETED_ORDERS, ids); }

window.tasksDisplayState = {
    ordersExpanded: false,
    manualExpanded: false,
    limit: 6
};

window.toggleTasksList = function (type) {
    if (type === 'orders') {
        window.tasksDisplayState.ordersExpanded = !window.tasksDisplayState.ordersExpanded;
        renderTasksOrders();
    } else if (type === 'manual') {
        window.tasksDisplayState.manualExpanded = !window.tasksDisplayState.manualExpanded;
        renderTasksManual();
    }
};

window.renderTasksOrders = function () {
    const container = document.getElementById('orders-task-list'); if (!container) return; container.innerHTML = '';
    const completedIds = getCompletedOrders();
    const txs = getTransactions().filter(t => t.orderId);
    const uniqueOrderIds = [...new Set(txs.map(t => t.orderId))];
    uniqueOrderIds.sort((a, b) => { const aCompleted = completedIds.includes(a); const bCompleted = completedIds.includes(b); if (aCompleted !== bCompleted) return aCompleted ? 1 : -1; return b - a; });

    if (!window.tasksDisplayState) window.tasksDisplayState = { ordersExpanded: false, manualExpanded: false, limit: 6 };
    const totalOrders = uniqueOrderIds.length;
    let visibleOrderIds = uniqueOrderIds;
    if (!window.tasksDisplayState.ordersExpanded && totalOrders > window.tasksDisplayState.limit) {
        visibleOrderIds = uniqueOrderIds.slice(0, window.tasksDisplayState.limit);
    }

    visibleOrderIds.forEach(orderId => {
        const orderItems = txs.filter(t => t.orderId === orderId); const t = orderItems[0];
        const itemsText = orderItems.map(oi => `🔹 ${oi.perfumeName} (${oi.quantityML} мл)`).join('\n');
        const isCompleted = completedIds.includes(orderId);
        const card = document.createElement('div'); card.className = `task-card task-order ${isCompleted ? 'completed' : ''}`;

        // Delivery type badge
        const dtMap = { np: '🚚 Нова Пошта', ukr: '📮 Укр Пошта', self: '🚶 Самовивіз' };
        const dtColors = { np: '#dbeafe|#1e40af', ukr: '#dcfce7|#166534', self: '#f3f4f6|#4b5563' };
        const dt = t.deliveryType || 'np';
        const [dtBg, dtColor] = (dtColors[dt] || dtColors.np).split('|');
        
        let badgesHtml = `<div class="task-type" style="background:${dtBg};color:${dtColor};display:inline-block;margin-bottom:0;">${dtMap[dt] || dtMap.np}</div>`;
        
        if (t.isCod) {
            let totalRev = 0;
            orderItems.forEach(oi => totalRev += (oi.revenue || 0));
            const adv = parseFloat(t.advancePayment) || 0;
            const codAmt = Math.max(0, totalRev - adv);
            if (codAmt > 0) {
                badgesHtml += `<div class="task-type" style="background:#ffedd5;color:#c2410c;display:inline-block;margin-bottom:0;border:1px solid #fdba74;">💸 Наложка: ${codAmt.toFixed(0)} ₴</div>`;
            } else {
                badgesHtml += `<div class="task-type" style="background:#ffedd5;color:#c2410c;display:inline-block;margin-bottom:0;border:1px solid #fdba74;">💸 Накладений платіж</div>`;
            }
        } else if (parseFloat(t.advancePayment) > 0) {
            badgesHtml += `<div class="task-type" style="background:#dcfce7;color:#15803d;display:inline-block;margin-bottom:0;border:1px solid #86efac;">💳 Аванс/Оплата: ${parseFloat(t.advancePayment).toFixed(0)} ₴</div>`;
        }
        
        const deliveryBadgeHtml = `<div style="margin-bottom:10px; display:flex; flex-wrap:wrap; gap:6px;">${badgesHtml}</div>`;

        // Show TTN button only for НП/Укр and only if no TTN yet
        const showNpBtn = !t.ttnNumber && dt === 'np';
        const showUkrBtn = !t.ttnNumber && dt === 'ukr';

        // Expanded Client Info
        let clientDetailsHtml = `<div style="font-weight: bold; margin-bottom: 5px;">Клієнт: ${t.clientName}</div>`;
        if (t.fullName || t.phone || t.city || t.postOffice) {
            clientDetailsHtml += `<div style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 5px;">`;
            if (t.fullName) clientDetailsHtml += `👤 ${t.fullName}<br>`;
            if (t.phone) clientDetailsHtml += `📞 ${t.phone}<br>`;
            if (t.city || t.postOffice) clientDetailsHtml += `📍 ${t.city || ''} ${t.postOffice ? '(' + t.postOffice + ')' : ''}<br>`;
            clientDetailsHtml += `</div>`;
        }
        if (t.comments) {
            clientDetailsHtml += `<div style="font-size: 0.85rem; background: rgba(var(--warning-rgb), 0.1); padding: 5px; border-radius: 4px; margin-bottom: 5px;">✏️ ${t.comments}</div>`;
        }
        if (t.ttnNumber) {
            const badgeId = dt === 'ukr' ? `ukr-badge-${t.ttnNumber}` : `np-badge-${t.ttnNumber}`;
            const badgeClass = dt === 'ukr' ? 'ukr-badge' : 'np-badge';
            clientDetailsHtml += `<div style="font-size: 0.85rem; font-weight: bold; color: var(--primary); margin-bottom: 5px; display: flex; align-items: center; gap: 4px;">🚚 ТТН: ${t.ttnNumber} <span id="${badgeId}" class="${badgeClass} np-status-default"><i class="fa-solid fa-spinner fa-spin"></i> Оновлення...</span></div>`;
        }

        card.innerHTML = `<div class="task-date">${new Date(t.timestamp).toLocaleString()}</div>
                          <div class="task-type" style="background: #dbeafe; color: #1e40af; display: flex; justify-content: space-between; align-items: center;">
                            <span>📦 ЗАМОВЛЕННЯ #${orderId}</span>
                            ${isCompleted ? '<i class="fa-solid fa-circle-check" style="color:var(--success); font-size: 1.1rem;"></i>' : ''}
                          </div>
                          ${deliveryBadgeHtml}
                          ${clientDetailsHtml}
                          <div class="task-content"><strong>Склад замовлення:</strong>\n${itemsText}</div>
                          <div class="task-actions">
                               ${isCompleted ? `<button class="btn-sm btn-secondary" onclick="reopenOrderTask(${orderId})">↩ Повернути</button>` : `<button class="btn-sm btn-success" onclick="completeOrderTask(${orderId})">✅ Виконано</button>`}
                               ${showNpBtn ? `<button class="btn-sm btn-primary" onclick="openNpModal(${orderId})" style="background: #e53e3e; border: none;"><i class="fa-solid fa-truck"></i> Створити ТТН (НП)</button>` : ''}
                               ${showUkrBtn ? `<button class="btn-sm btn-primary" onclick="openUkrModal(${orderId})" style="background: #f6e05e; color: #000; border: none; font-weight: bold;"><i class="fa-solid fa-envelope"></i> Створити ТТН (Укр)</button>` : ''}
                               
                               <div style="display:inline-block; position:relative;">
                                   <button class="btn-sm btn-info" onclick="this.nextElementSibling.classList.toggle('active')" style="background: #10a37f; border: none;">
                                       <i class="fa-solid fa-comment"></i> Написати
                                   </button>
                                   <div class="dropdown-menu-mini" style="position:absolute; bottom:100%; left:0; background:var(--bg-card); border:1px solid var(--border); border-radius:8px; display:none; flex-direction:column; gap:5px; padding:5px; z-index:1000; min-width:140px; box-shadow: 0 4px 10px rgba(0,0,0,0.2);">
                                       <button class="btn-sm btn-secondary" onclick="openClientChat(${orderId}, 'telegram')" style="text-align:left; font-size:0.75rem;"><i class="fa-brands fa-telegram"></i> Telegram</button>
                                       <button class="btn-sm btn-secondary" onclick="openClientChat(${orderId}, 'whatsapp')" style="text-align:left; font-size:0.75rem;"><i class="fa-brands fa-whatsapp"></i> WhatsApp</button>
                                   </div>
                               </div>
                           </div>`;
        
        if (!isCompleted) {
            bindSwipeToComplete(card, () => completeOrderTask(orderId));
        }
        
        container.appendChild(card);
    });

    if (totalOrders > window.tasksDisplayState.limit) {
        const btn = document.createElement('button');
        btn.className = 'btn-secondary';
        btn.style.gridColumn = '1 / -1';
        btn.style.marginTop = '10px';
        btn.innerHTML = window.tasksDisplayState.ordersExpanded
            ? '<i class="fa-solid fa-chevron-up"></i> Згорнути задачі'
            : `<i class="fa-solid fa-chevron-down"></i> Показати всі (${totalOrders})`;
        btn.onclick = () => window.toggleTasksList('orders');
        container.appendChild(btn);
    }

    if (uniqueOrderIds.length === 0) container.innerHTML = '<p style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 50px;">Замовлень поки немає</p>';

    // --- Fire background status updates for NP TTNs ---
    if (typeof window.trackNpStatus === 'function') {
        const ttnsToTrack = [...new Set(txs.filter(t => t.ttnNumber && (t.deliveryType === 'np' || !t.deliveryType)).map(t => t.ttnNumber))];
        ttnsToTrack.forEach(async ttn => {
            const badge = document.getElementById(`np-badge-${ttn}`);
            if (badge) {
                const status = await window.trackNpStatus(ttn);
                if (status) {
                    badge.className = `np-badge ${status.statusClass}`;
                    badge.innerHTML = status.statusText + (status.expectedDate ? ` (${status.expectedDate})` : '');
                } else {
                    badge.innerHTML = 'Статус невідомий';
                    badge.className = 'np-badge np-status-default';
                }
            }
        });
    }

    // --- Fire background status updates for Ukrposhta TTNs ---
    if (typeof window.trackUkrStatus === 'function') {
        const ttnsToTrack = [...new Set(txs.filter(t => t.ttnNumber && t.deliveryType === 'ukr').map(t => t.ttnNumber))];
        ttnsToTrack.forEach(async ttn => {
            const badge = document.getElementById(`ukr-badge-${ttn}`);
            if (badge) {
                const status = await window.trackUkrStatus(ttn);
                if (status) {
                    badge.className = `ukr-badge ${status.statusClass}`;
                    badge.innerHTML = status.statusText;
                } else {
                    badge.innerHTML = 'Статус невідомий';
                    badge.className = 'ukr-badge np-status-default';
                }
            }
        });
    }

    updateNavBadges();
}

window.renderTasksManual = function () {
    const container = document.getElementById('manual-task-list'); if (!container) return; container.innerHTML = '';
    let tasks = getTasks().filter(t => t.type === 'manual');
    tasks.sort((a, b) => { const aComp = a.status === 'completed'; const bComp = b.status === 'completed'; if (aComp !== bComp) return aComp ? 1 : -1; return b.timestamp - a.timestamp; });

    if (!window.tasksDisplayState) window.tasksDisplayState = { ordersExpanded: false, manualExpanded: false, limit: 6 };
    const totalManual = tasks.length;
    let visibleTasks = tasks;
    if (!window.tasksDisplayState.manualExpanded && totalManual > window.tasksDisplayState.limit) {
        visibleTasks = tasks.slice(0, window.tasksDisplayState.limit);
    }

    visibleTasks.forEach(task => {
        const isCompleted = task.status === 'completed';
        const card = document.createElement('div'); card.className = `task-card task-manual ${isCompleted ? 'completed' : ''}`;
        card.innerHTML = `<div class="task-date">${new Date(task.timestamp).toLocaleString()}</div><div class="task-type" style="background: #f3e8ff; color: #6b21a8; display: flex; justify-content: space-between; align-items: center;"><span>📝 РУЧНА ЗАДАЧА</span>${isCompleted ? '<i class="fa-solid fa-circle-check" style="color:var(--success); font-size: 1.1rem;"></i>' : ''}</div><div class="task-content">${task.content}</div><div class="task-actions">${!isCompleted ? `<button class="btn-sm btn-warning" onclick="editManualTask(${task.id})" title="Редагувати"><i class="fa-solid fa-pen"></i></button><button class="btn-sm btn-success" onclick="completeManualTask(${task.id})" title="Виконати"><i class="fa-solid fa-check"></i></button>` : `<button class="btn-sm btn-secondary" onclick="reopenManualTask(${task.id})" title="Повернути"><i class="fa-solid fa-rotate-left"></i></button><button class="btn-sm btn-danger" onclick="deleteManualTask(${task.id})" title="Видалити"><i class="fa-solid fa-trash"></i></button>`}</div>`;
        
        if (!isCompleted) {
            bindSwipeToComplete(card, () => completeManualTask(task.id));
        }

        container.appendChild(card);
    });

    if (totalManual > window.tasksDisplayState.limit) {
        const btn = document.createElement('button');
        btn.className = 'btn-secondary';
        btn.style.gridColumn = '1 / -1';
        btn.style.marginTop = '10px';
        btn.innerHTML = window.tasksDisplayState.manualExpanded
            ? '<i class="fa-solid fa-chevron-up"></i> Згорнути задачі'
            : `<i class="fa-solid fa-chevron-down"></i> Показати всі (${totalManual})`;
        btn.onclick = () => window.toggleTasksList('manual');
        container.appendChild(btn);
    }

    if (tasks.length === 0) container.innerHTML = '<p style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 50px;">Ручних задач немає</p>';

    updateNavBadges();
}

window.createManualTaskAI = async function () {
    const text = document.getElementById('manualTaskInput').value.trim(); if (!text) return;
    const btn = event.target; const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Створення...'; btn.disabled = true;
    try {
        const prompt = `Ти - помічник у CRM для парфумерії. Користувач ввів нотатку.\nТвоя задача: зробити її структурованою та граматично правильною.\nНОТАТКА: "${text}"\nПоверни ТІЛЬКИ відформатований текст задачі без зайвих слів. Мова: Українська.`;
        const aiOutput = await callGemini(prompt);
        const tasks = getTasks(); tasks.push({ id: Date.now(), type: 'manual', content: aiOutput.trim(), timestamp: Date.now(), status: 'pending' });
        saveTasks(tasks); document.getElementById('manualTaskInput').value = ''; renderTasksManual(); showToast("✅ Задачу створено!", "success");
    } catch (e) {
        showToast("❌ Помилка AI: " + e.message, "error");
    } finally { btn.innerHTML = originalText; btn.disabled = false; }
}

window.completeManualTask = function (id) {
    const tasks = getTasks(); const task = tasks.find(t => t.id === id);
    if (task) { task.status = 'completed'; saveTasks(tasks); renderTasksManual(); showToast("✅ Задачу виконано", "success"); }
}

window.reopenManualTask = function (id) {
    const tasks = getTasks(); const task = tasks.find(t => t.id === id);
    if (task) { task.status = 'pending'; saveTasks(tasks); renderTasksManual(); showToast("↩ Задачу повернуто в роботу", "info"); }
}

window.deleteManualTask = function (id) {
    if (!confirm("Видалити цю задачу назавжди?")) return;
    saveTasks(getTasks().filter(t => t.id !== id)); renderTasksManual(); showToast("🗑️ Задача видалена", "error");
}

window.completeOrderTask = function (orderId) {
    const completedIds = getCompletedOrders();
    if (!completedIds.includes(orderId)) { completedIds.push(orderId); saveCompletedOrders(completedIds); renderTasksOrders(); showToast("✅ Замовлення позначено як розлите та виконане", "success"); }
}

window.reopenOrderTask = function (orderId) {
    let completedIds = getCompletedOrders();
    completedIds = completedIds.filter(id => id !== orderId);
    saveCompletedOrders(completedIds);
    renderTasksOrders();
    showToast("↩ Замовлення повернуто в роботу", "info");
}

window.editManualTask = async function (id) {
    const tasks = getTasks(); const task = tasks.find(t => t.id === id); if (!task) return;
    const newText = prompt("Редагувати задачу:", task.content);
    if (newText !== null) { task.content = newText; saveTasks(tasks); renderTasksManual(); }
}

// --- SWIPE TO COMPLETE (MOBILE) ---
function bindSwipeToComplete(element, onComplete) {
    let startX = 0;
    let currentX = 0;
    let isSwiping = false;

    element.addEventListener('touchstart', e => {
        startX = e.touches[0].clientX;
        currentX = startX;
        isSwiping = true;
        element.style.transition = 'none';
    }, {passive: true});

    element.addEventListener('touchmove', e => {
        if (!isSwiping) return;
        currentX = e.touches[0].clientX;
        let diff = currentX - startX;
        
        // Дозволяємо лише свайп вправо
        if (diff > 0) {
            // Додаємо трохи супротиву (drag resistance)
            diff = Math.min(diff, window.innerWidth * 0.4);
            element.style.transform = `translateX(${diff}px)`;
            element.style.opacity = Math.max(0.3, 1 - (diff / 250));
        }
    }, {passive: true});

    element.addEventListener('touchend', () => {
        if (!isSwiping) return;
        isSwiping = false;
        element.style.transition = 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)';
        
        const diff = currentX - startX;
        
        if (diff > 120) {
            // Свайп був достатньо довгим -> виконати задачу
            element.style.transform = `translateX(100vw)`;
            element.style.opacity = '0';
            setTimeout(() => {
                onComplete();
            }, 250); // Чекаємо завершення анімації вильоту
        } else {
            // Повертаємо картку на місце
            element.style.transform = '';
            element.style.opacity = '1';
        }
    });
}

// Initial Tasks Load
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        if (typeof renderTasksOrders === 'function') renderTasksOrders();
        updateNavBadges();
    }, 1000);
});

window.renderTasks = function () { switchTaskTab('orders'); }

window.renderTasks = function () { switchTaskTab('orders'); }


