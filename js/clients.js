// ==========================================
//  CLIENTS CRM - Expanding the database
// ==========================================

function openClientProfile(phone) {
    const clients = getClients();
    const client = clients[phone];
    if (!client) return;

    // Fill Modal Information
    document.getElementById('profileClientName').value = client.name || '';
    document.getElementById('profileClientPhone').value = phone.startsWith('name:') ? '' : phone;
    document.getElementById('profileClientOrders').innerHTML = `<strong>${client.totalOrders}</strong>`;
    document.getElementById('profileClientSpend').innerHTML = `<strong>${client.totalSpend.toFixed(0)} ₴</strong>`;
    
    // Fill Editable Info
    document.getElementById('profileInputNotes').value = client.notes || '';
    document.getElementById('profileInputSocial').value = client.socialLink || '';
    
    // Set active client phone as a data attribute on modal for updating
    const modal = document.getElementById('clientProfileModal');
    modal.dataset.phone = phone;

    renderClientTransactions(phone);

    modal.classList.add('active');
    modal.style.display = 'flex';
}

function closeClientProfile() {
    const modal = document.getElementById('clientProfileModal');
    if (modal) {
        modal.classList.remove('active');
        modal.style.display = 'none';
        modal.dataset.phone = '';
    }
}

function saveClientProfileEdits() {
    const modal = document.getElementById('clientProfileModal');
    const oldKey = modal.dataset.phone;
    if (!oldKey) return;

    const clientsDb = getClients();
    if (!clientsDb[oldKey]) return;

    const newNameInput = document.getElementById('profileClientName').value.trim();
    const newPhoneInput = document.getElementById('profileClientPhone').value.trim();
    
    let newKey = window.normalizePhone(newPhoneInput);
    if (!newKey && newNameInput.length > 1) {
        newKey = 'name:' + newNameInput.toLowerCase();
    }
    
    if (!newKey) {
        showToast("Помилка: вкажіть ім'я або правильний телефон", "error");
        return;
    }

    // Handle key change (phone or fallback name edit)
    if (newKey !== oldKey) {
        // Transfer client profile to new key
        clientsDb[newKey] = clientsDb[oldKey];
        delete clientsDb[oldKey];
        clientsDb[newKey].phone = newKey; // Internal logic stores key here
        
        // Update all related transactions
        const txs = getTransactions();
        let txsUpdated = false;
        txs.forEach(t => {
            if (window.getTxClientKey(t) === oldKey) {
                // Determine whether we should re-stamp their phone or name
                if (newKey.startsWith('name:')) {
                    t.clientName = newNameInput;
                    t.fullName = newNameInput;
                    t.phone = '';
                } else {
                    t.phone = newKey;
                    if (newNameInput) { t.clientName = newNameInput; t.fullName = newNameInput; }
                }
                txsUpdated = true;
            }
        });
        
        if (txsUpdated) {
            saveTransactions(txs);
        }
        
        // Update modal reference
        modal.dataset.phone = newKey;
    }

    clientsDb[newKey].name = newNameInput || 'Невідомий';
    clientsDb[newKey].notes = document.getElementById('profileInputNotes').value;
    clientsDb[newKey].socialLink = document.getElementById('profileInputSocial').value;
    
    saveClients(clientsDb);
    showToast("✅ Профіль збережено", "success");
    renderClientList();
}

function renderClientList() {
    const clientsDb = getClients();
    const tbody = document.getElementById('clients-table-body');
    if (!tbody) return;
    tbody.innerHTML = '';
    
    const search = document.getElementById('crmClientSearchInput').value.toLowerCase();
    
    let clientArray = Object.values(clientsDb);
    
    if (search) {
        clientArray = clientArray.filter(c => 
            c.name.toLowerCase().includes(search) || 
            c.phone.includes(search)
        );
    }
    
    // Sort by recent order
    clientArray.sort((a, b) => b.lastOrder - a.lastOrder);
    
    if (clientArray.length === 0) {
        // If empty, try one-time migration check
        const txs = getTransactions();
        if (txs.length > 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center" style="padding:20px;"><i class="fa-solid fa-spinner fa-spin"></i> Спроба завантаження клієнтів з історії...</td></tr>';
            setTimeout(() => {
                migrateClientsFromTransactions();
                renderClientList();
            }, 500);
            return;
        }
        tbody.innerHTML = '<tr><td colspan="5" class="text-center" style="padding:20px;">Клієнтів не знайдено. <br><button class="btn-sm btn-primary" onclick="migrateClientsFromTransactions(); renderClientList();" style="margin-top:10px;">Спробувати оновити з транзакцій</button></td></tr>';
        return;
    }

    clientArray.forEach(c => {
        const lastOrderDate = c.lastOrder ? new Date(c.lastOrder).toLocaleDateString() : 'Ніколи';
        const notesIcon = c.notes ? '<i class="fa-solid fa-note-sticky text-warning" title="Є нотатки"></i> ' : '';
        const linkIcon = c.socialLink ? '<a href="' + (c.socialLink.startsWith('http') ? c.socialLink : 'https://' + c.socialLink) + '" target="_blank" onclick="event.stopPropagation()" style="color:var(--primary)"><i class="fa-brands fa-instagram"></i></a> ' : '';
        
        let displayPhone = c.phone;
        if (displayPhone.startsWith('name:')) {
            displayPhone = '<span style="color:var(--text-muted); font-size:0.85rem;"><i class="fa-solid fa-user-tag"></i> Без телефону (Ім\'я)</span>';
        }
        
        const row = document.createElement('tr');
        row.style.cursor = 'pointer';
        row.onclick = () => openClientProfile(c.phone);
        row.innerHTML = `
            <td><strong>${c.name}</strong><br><small class="text-muted">${linkIcon}${notesIcon}Ост: ${lastOrderDate}</small></td>
            <td>${displayPhone}</td>
            <td class="text-center">${c.totalOrders}</td>
            <td class="text-right"><strong>${c.totalSpend.toFixed(0)} ₴</strong></td>
            <td class="text-right">
                <button class="btn-sm btn-secondary" onclick="event.stopPropagation(); openClientProfile('${c.phone}')">
                    <i class="fa-solid fa-chevron-right"></i>
                </button>
            </td>
        `;
        tbody.appendChild(row);
    });
}

// Phone normalizer helper
window.normalizePhone = function(phone) {
    if (!phone) return '';
    const str = String(phone);
    if (str.startsWith('name:')) return str.trim().toLowerCase();
    
    let digits = str.replace(/\D/g, '');
    if (digits.length === 10 && digits.startsWith('0')) digits = '38' + digits;
    else if (digits.length === 9) digits = '380' + digits;
    return digits ? '+' + digits : '';
};

// Helper for extracting a comparable key from a raw transaction
window.getTxClientKey = function(tx) {
    if (tx.phone && tx.phone.trim().length >= 9) {
        return window.normalizePhone(tx.phone);
    }
    const name = tx.clientName || tx.fullName || '';
    if (name.trim().length > 1 && name !== 'Клієнт') {
        return 'name:' + name.trim().toLowerCase();
    }
    return '';
};

function renderClientTransactions(phone) {
    const list = document.getElementById('profileTransactionList');
    list.innerHTML = '';
    const targetKey = window.normalizePhone(phone);
    
    const txs = getTransactions().filter(t => {
        return window.getTxClientKey(t) === targetKey;
    });

    if (txs.length === 0) {
        list.innerHTML = '<div style="color:var(--text-muted);">Історія порожня</div>';
        return;
    }

    txs.sort((a, b) => b.timestamp - a.timestamp);
    txs.slice(0, 10).forEach(t => {
        const date = new Date(t.timestamp).toLocaleDateString();
        list.innerHTML += `
            <div style="border-bottom: 1px solid var(--border); padding: 8px 0; font-size: 0.9rem; display: flex; justify-content: space-between;">
                <div><strong>${t.perfumeName}</strong> (${t.quantityML} мл) <br><small class="text-muted">${date}</small></div>
                <div class="text-right text-success" style="font-weight:bold;">${t.revenue.toFixed(0)} ₴</div>
            </div>
        `;
    });
}

window.analyzeClientProfile = async function() {
    const phone = document.getElementById('clientProfileModal').dataset.phone;
    if (!phone) return;
    const clients = getClients();
    const client = clients[phone];
    const targetKey = window.normalizePhone(phone);
    
    const txs = getTransactions().filter(t => {
        return window.getTxClientKey(t) === targetKey;
    });

    const btn = document.getElementById('aiClientProfileAnalysisBtn');
    const originalContent = btn.innerHTML;
    const container = document.getElementById('profileAiAnalysisContainer');
    
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Аналізую...';
    btn.disabled = true;
    
    try {
        const purchaseHistory = txs.map(t => { 
            const pData = PERFUME_PRICES[t.perfumeName] || {}; 
            return { perfume: t.perfumeName, volume: t.quantityML, gender: pData.gender || '', tags: (pData.tags || []).join(', ') }; 
        });
        
        const prompt = `Ти — психолог-парфумер та експерт CRM. Проаналізуй історію покупок клієнта "${client.name}" та створи його "Ароматний Портрет".
        ІСТОРІЯ ПОКУПОК: ${JSON.stringify(purchaseHistory)}
        ТВОЄ ЗАВДАННЯ:
        1. Визнач домінуючі смаки.
        2. Опиши характер клієнта як покупця.
        3. Сформуй 3-5 коротких міток для CRM.
        4. Порекомендуй 1-2 типи ароматів.
        Відповідай українською мовою. Форматуй відповідь емодзі та жирним текстом.`;
        
        const responseText = await window.callGemini(prompt);
        container.innerHTML = `<div style="margin-top:10px; padding:15px; background:rgba(var(--primary-rgb), 0.05); border:1px dashed var(--primary); border-radius:8px; font-size:0.9rem; line-height:1.5;">${responseText.replace(/\n/g, '<br>').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')}</div>`;
    } catch (err) {
        showToast("Помилка АІ аналізу", "error");
    } finally {
        btn.innerHTML = originalContent;
        btn.disabled = false;
    }
}
