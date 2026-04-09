// ==========================================
//  UKRPOSHTA — E-commerce API (Shipments)
// ==========================================

const UKR_ECOM_URL = 'https://www.ukrposhta.ua/ecom/0.0.1';

window.getUkrUserToken = function () {
    return localStorage.getItem('ukr_user_token') || '';
};

window.callUkrEcomApi = async function (method, endpoint, body = null) {
    const bearer = window.getUkrApiKey();
    const userToken = window.getUkrUserToken();
    
    if (!bearer) {
        showToast("Укрпошта: не вказано API Ключ (Bearer)", "error");
        return null;
    }
    if (!userToken) {
        showToast("Укрпошта: не вказано User Token", "error");
        return null;
    }

    // Додаємо CORS проксі, бо браузер блокує прямі запити до Укрпошти
    const baseUrl = 'https://www.ukrposhta.ua/ecom/0.0.1';
    const targetUrl = `${baseUrl}${endpoint}${endpoint.includes('?') ? '&' : '?'}token=${userToken}`;
    const url = `https://corsproxy.io/?${encodeURIComponent(targetUrl)}`;
    
    try {
        console.log('[Ukr Ecom] Calling:', url);
        const options = {
            method: method,
            headers: {
                'Authorization': `Bearer ${bearer}`,
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            }
        };
        if (body) options.body = JSON.stringify(body);
        
        const response = await fetch(url, options);
        console.log('[Ukr Ecom] Response:', response.status);
        if (!response.ok) {
            const raw = await response.text();
            let msg = `API Error ${response.status}`;
            try {
                const errData = JSON.parse(raw);
                msg = errData.message || errData.error || msg;
            } catch(e) {}
            throw new Error(msg);
        }
        return await response.json();
    } catch (e) {
        console.error('Ukrposhta Ecom Error:', e);
        showToast(`Укрпошта: ${e.message}`, "error");
        return null;
    }
};

window.openUkrModal = function (orderId) {
    const txs = getTransactions().filter(t => t.orderId === orderId);
    if (!txs.length) return;
    const t = txs[0];

    const modal = document.getElementById('ukrModal');
    if (!modal) return;

    document.getElementById('ukrOrderId').value = orderId;
    document.getElementById('ukrClientName').value = t.fullName || t.clientName || '';
    document.getElementById('ukrClientPhone').value = t.phone || '';
    
    // Attempt to find 5-digit index in postOffice or city
    const postcodeMatch = (t.postOffice || '').match(/\d{5}/) || (t.city || '').match(/\d{5}/);
    document.getElementById('ukrClientIndex').value = postcodeMatch ? postcodeMatch[0] : '';
    document.getElementById('ukrClientAddress').value = t.city + (t.postOffice ? ', ' + t.postOffice : '');
    
    document.getElementById('ukrOrderCost').value = t.revenue || 500;
    document.getElementById('ukrManualTtn').value = '';

    modal.classList.add('active');
    modal.style.display = 'block';
};

window.closeUkrModal = function () {
    const modal = document.getElementById('ukrModal');
    if (modal) modal.style.display = 'none';
};

window.generateUkrTtnAuto = async function () {
    const btn = document.getElementById('btnGenerateUkrTtnAuto');
    const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Створюємо...';
    btn.disabled = true;

    try {
        const name = document.getElementById('ukrClientName').value.trim();
        const phone = document.getElementById('ukrClientPhone').value.trim().replace(/[^0-9]/g, '');
        const index = document.getElementById('ukrClientIndex').value.trim();
        const addressText = document.getElementById('ukrClientAddress').value.trim();
        
        if (!name || !phone || !index || index.length !== 5) {
            throw new Error("Вкажіть ПІБ, Телефон та 5-значний Індекс");
        }

        // 1. Get Sender (First available or from settings)
        let senderUuid = localStorage.getItem('ukr_sender_uuid');
        if (!senderUuid) {
            const senders = await window.callUkrEcomApi('GET', '/clients?sender=true');
            if (!senders || !senders.length) {
                throw new Error("Не знайдено відправника. Перевірте токени або вкажіть Sender UUID в налаштуваннях.");
            }
            senderUuid = senders[0].uuid;
        }

        // 2. Create Address for Recipient
        const addrData = await window.callUkrEcomApi('POST', '/addresses', {
            postcode: index,
            street: addressText || "До запитання"
        });
        if (!addrData) throw new Error("Не вдалося створити адресу");

        // 3. Create Client (Recipient)
        const recipientData = await window.callUkrEcomApi('POST', '/clients', {
            name: name,
            phoneNumber: phone,
            addressId: addrData.id,
            type: "INDIVIDUAL"
        });
        if (!recipientData) throw new Error("Не вдалося створити отримувача");

        // 4. Create Shipment
        const shipmentData = await window.callUkrEcomApi('POST', '/shipments', {
            sender: { uuid: senderUuid },
            recipient: { uuid: recipientData.uuid },
            deliveryType: "W2W",
            type: "STANDARD",
            weight: parseInt(document.getElementById('ukrOrderWeight').value) || 500,
            length: parseInt(document.getElementById('ukrOrderLength').value) || 20,
            declaredValue: parseInt(document.getElementById('ukrOrderCost').value) || 500,
            description: "Парфумерія (косметика)"
        });

        if (shipmentData && shipmentData.barcode) {
            document.getElementById('ukrManualTtn').value = shipmentData.barcode;
            
            // Admin Alert
            const alertMsg = `📮 <b>Створено ТТН Укрпошти</b>\n📦 Замовлення #${orderId}\n🆔 ТТН: <code>${shipmentData.barcode}</code>`;
            window.sendAdminAlert(alertMsg);

            showToast(`✅ ТТН успішно створена: ${shipmentData.barcode}`, "success");
            window.saveUkrTtnToOrder();
        } else {
            throw new Error("Не вдалося отримати номер ТТН");
        }

    } catch (e) {
        showToast(e.message, "error");
    } finally {
        btn.innerHTML = originalText;
        btn.disabled = false;
    }
};

window.saveUkrTtnToOrder = function () {
    const ttn = document.getElementById('ukrManualTtn').value.trim();
    if (!ttn) {
        showToast("Упс. Немає номера ТТН!", "warning");
        return;
    }

    const orderId = parseInt(document.getElementById('ukrOrderId').value);
    const txs = getTransactions();
    let updated = false;

    txs.forEach(t => {
        if (t.orderId === orderId) {
            t.ttnNumber = ttn;
            updated = true;
        }
    });

    if (updated) {
        saveTransactions(txs);
        renderTasksOrders();
        showToast("✅ ТТН Укрпошти збережена!", "success");
        closeUkrModal();
    }
};

window.copyUkrDataAndOpen = function () {
    const name = document.getElementById('ukrClientName').value;
    const phone = document.getElementById('ukrClientPhone').value;
    const address = document.getElementById('ukrClientAddress').value;
    const index = document.getElementById('ukrClientIndex').value;

    const textToCopy = `ПІБ: ${name}\nТел: ${phone}\nІндекс: ${index}\nАдреса: ${address}`;
    
    navigator.clipboard.writeText(textToCopy).then(() => {
        showToast("Дані скопійовано! Відкриваємо кабінет Укрпошти...", "success");
        setTimeout(() => {
            window.open('https://articul.ukrposhta.ua/shipment', '_blank');
        }, 1000);
    }).catch(err => {
        console.error('Clipboard error:', err);
        showToast("Не вдалося скопіювати автоматично", "error");
        window.open('https://articul.ukrposhta.ua/shipment', '_blank');
    });
};
