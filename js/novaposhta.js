// ==========================================
//  NOVA POSHTA — API Integration
// ==========================================

const NP_API_URL = 'https://api.novaposhta.ua/v2.0/json/';

window.getNpApiKey = function () {
    return localStorage.getItem('np_api_key') || '';
}

window.callNpApi = async function (modelName, calledMethod, methodProperties = {}, showErrors = true) {
    const apiKey = window.getNpApiKey();
    if (!apiKey) {
        if (showErrors) showToast("Не вказано API ключ Нової Пошти в налаштуваннях!", "error");
        return null;
    }

    const body = {
        apiKey: apiKey,
        modelName: modelName,
        calledMethod: calledMethod,
        methodProperties: methodProperties
    };

    try {
        const response = await fetch(NP_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        const data = await response.json();
        if (data.success) {
            return data.data;
        } else {
            console.error('NP API Error:', data.errors);
            if (showErrors) showToast("Помилка НП: " + (data.errors[0] || 'Невідома помилка'), "error");
            return null;
        }
    } catch (e) {
        console.error('NP Fetch Error:', e);
        if (showErrors) showToast("Помилка з'єднання з API Нової Пошти", "error");
        return null;
    }
}

// ----------------------------------------------------
// SETTINGS LOGIC
// ----------------------------------------------------
window.saveNpSettings = function () {
    const key = document.getElementById('npApiKeyInput').value.trim();
    const phone = document.getElementById('npSenderPhone').value.trim();
    const city = document.getElementById('npSenderCitySearch').value.trim();
    const cityRef = document.getElementById('npSenderCityRef').value;
    const warehouseRef = document.getElementById('npSenderWarehouseSelect').value;

    // Get warehouse text
    const select = document.getElementById('npSenderWarehouseSelect');
    const warehouseTxt = select.options[select.selectedIndex]?.text || '';

    localStorage.setItem('np_api_key', key);
    localStorage.setItem('np_sender_phone', phone);
    localStorage.setItem('np_sender_city', city);
    localStorage.setItem('np_sender_city_ref', cityRef);
    localStorage.setItem('np_sender_warehouse_ref', warehouseRef);
    localStorage.setItem('np_sender_warehouse', warehouseTxt);

    if (key) showToast("Налаштування НП збережено", "success");
};

window.loadNpSettings = function () {
    document.getElementById('npApiKeyInput').value = localStorage.getItem('np_api_key') || '';
    document.getElementById('npSenderPhone').value = localStorage.getItem('np_sender_phone') || '';
    document.getElementById('npSenderCitySearch').value = localStorage.getItem('np_sender_city') || '';
    document.getElementById('npSenderCityRef').value = localStorage.getItem('np_sender_city_ref') || '';

    const wRef = localStorage.getItem('np_sender_warehouse_ref') || '';
    const wTxt = localStorage.getItem('np_sender_warehouse') || '';

    if (wRef && wTxt) {
        const sel = document.getElementById('npSenderWarehouseSelect');
        sel.innerHTML = `<option value="${wRef}" selected>${wTxt}</option>`;
    }
};

let npCitySearchTimeout;
window.searchNpSenderCity = function (query) {
    if (query.length < 2) {
        document.getElementById('npSenderCityDropdown').style.display = 'none';
        return;
    }
    clearTimeout(npCitySearchTimeout);
    npCitySearchTimeout = setTimeout(async () => {
        const addresses = await searchNpCity(query);
        const dropdown = document.getElementById('npSenderCityDropdown');
        dropdown.innerHTML = '';
        if (!addresses || addresses.length === 0) {
            dropdown.style.display = 'none';
            return;
        }
        addresses.forEach(city => {
            const div = document.createElement('div');
            div.style.padding = '8px';
            div.style.cursor = 'pointer';
            div.style.borderBottom = '1px solid var(--border)';
            div.textContent = city.Present;
            div.onclick = () => {
                document.getElementById('npSenderCitySearch').value = city.Present;
                document.getElementById('npSenderCityRef').value = city.DeliveryCity;
                dropdown.style.display = 'none';
                loadNpSenderWarehouses(city.DeliveryCity);
            };
            dropdown.appendChild(div);
        });
        dropdown.style.display = 'block';
    }, 500);
};

window.loadNpSenderWarehouses = async function (cityRef) {
    const sel = document.getElementById('npSenderWarehouseSelect');
    sel.innerHTML = '<option value="">Завантаження відділень...</option>';
    const warehouses = await getNpWarehouses(cityRef);
    sel.innerHTML = '<option value="">Оберіть відділення...</option>';
    if (warehouses) {
        warehouses.forEach(w => {
            const opt = document.createElement('option');
            opt.value = w.Ref;
            opt.textContent = w.Description;
            sel.appendChild(opt);
        });
    }
    saveNpSettings();
};

document.addEventListener('click', function (e) {
    if (e.target.id !== 'npSenderCitySearch') {
        const dd = document.getElementById('npSenderCityDropdown');
        if (dd) dd.style.display = 'none';
    }
    if (e.target.id !== 'npClientCityInput') {
        const dd2 = document.getElementById('npClientCityDropdown');
        if (dd2) dd2.style.display = 'none';
    }
});

// 1. Пошук міста
window.searchNpCity = async function (cityName) {
    const data = await window.callNpApi('Address', 'searchSettlements', {
        CityName: cityName,
        Limit: 10
    });
    if (data && data.length > 0) {
        return data[0].Addresses; // Масив підходящих міст
    }
    return [];
}

// 2. Отримання відділень для конкретного міста (по Ref міста)
window.getNpWarehouses = async function (cityRef, findString = "") {
    const props = { CityRef: cityRef };
    if (findString) props.FindByString = findString;

    const data = await window.callNpApi('Address', 'getWarehouses', props);
    return data || [];
}

// 3. Формування посилання в кабінет (Спрощений варіант) або повноцінний запит
// Оскільки повноцінне створення ТТН вимагає SenderRef, ContactSenderRef, CitySenderRef і багато іншого,
// Для браузерної CRM ми згенеруємо зручне посилання на створення ТТН в особистому кабінеті НП з копіюванням даних,
// Або спробуємо зробити базову ЕН якщо клієнт налаштує всі Ref (це занадто складно для простого UI).
// ТОМУ: найкращий UX — копіювати всі дані і відкривати вкладку НП.

window.openNpModal = function (orderId) {
    console.log('[NP] openNpModal called for order:', orderId);
    try {
        const txs = getTransactions().filter(t => t.orderId === orderId);
        console.log('[NP] Found transactions for order:', txs.length);
        if (!txs.length) return;
        const t = txs[0];

        const npModal = document.getElementById('npModal');
        if (!npModal) {
            console.error('[NP] npModal element not found in DOM');
            showToast('Модальне вікно НП не знайдено', 'error');
            return;
        }

        document.getElementById('npOrderId').value = orderId;
        document.getElementById('npClientName').value = t.fullName || t.clientName || '';
        document.getElementById('npClientPhone').value = t.phone || '';

        // Reset warehouse & city ref
        document.getElementById('npClientCityRef').value = '';
        document.getElementById('npClientWarehouseSelect').innerHTML = '<option value="">Спочатку оберіть місто...</option>';

        let orderTotal = 0;
        txs.forEach(tx => orderTotal += (tx.revenue || 0));

        document.getElementById('npOrderDesc').value = 'Парфумерія';
        document.getElementById('npOrderCost').value = orderTotal > 0 ? orderTotal.toFixed(0) : 500;

        npModal.classList.add('active');
        npModal.style.display = 'block';
        console.log('[NP] Modal should be visible now');

        // Автоматичний пошук міста та завантаження відділень
        const cityName = t.city || '';
        const targetWH = t.postOffice || '';
        if (cityName.length >= 2) {
            autoSearchNpClientCity(cityName, targetWH);
        }
    } catch (err) {
        console.error('[NP] Error in openNpModal:', err);
        showToast('Помилка відкриття НП: ' + err.message, 'error');
    }
};

// Автоматичний пошук міста при відкритті модального вікна (без ручного вводу)
window.autoSearchNpClientCity = async function (cityName, warehouseName = "") {
    const sel = document.getElementById('npClientWarehouseSelect');
    const cityRef = document.getElementById('npClientCityRef');
    if (sel) sel.innerHTML = '<option value="">🔍 Шукаємо місто...</option>';
    try {
        const addresses = await searchNpCity(cityName);
        if (!addresses || addresses.length === 0) {
            if (sel) sel.innerHTML = '<option value="">Місто не знайдено — введіть вручну</option>';
            return;
        }
        // Беремо перший збіг автоматично
        const found = addresses[0];
        document.getElementById('npClientCityInput').value = found.Present;
        cityRef.value = found.DeliveryCity;
        console.log('[NP] Auto-found city:', found.Present, found.DeliveryCity);
        await loadNpClientWarehouses(found.DeliveryCity, warehouseName);
    } catch (e) {
        console.error('[NP] Auto city search error:', e);
        if (sel) sel.innerHTML = '<option value="">Помилка пошуку — оберіть вручну</option>';
    }
};

window.closeNpModal = function () {
    const modal = document.getElementById('npModal');
    if (modal) modal.style.display = 'none';
};

// --- Auto-Complete for Client in Modal ---
let npClientCityTimeout;
window.searchNpClientCity = function (query) {
    if (query.length < 2) {
        document.getElementById('npClientCityDropdown').style.display = 'none';
        return;
    }
    clearTimeout(npClientCityTimeout);
    npClientCityTimeout = setTimeout(async () => {
        const addresses = await searchNpCity(query);
        const dropdown = document.getElementById('npClientCityDropdown');
        dropdown.innerHTML = '';
        if (!addresses || addresses.length === 0) {
            dropdown.style.display = 'none';
            return;
        }
        addresses.forEach(city => {
            const div = document.createElement('div');
            div.style.padding = '8px';
            div.style.cursor = 'pointer';
            div.style.borderBottom = '1px solid var(--border)';
            div.textContent = city.Present;
            div.onclick = () => {
                document.getElementById('npClientCityInput').value = city.Present;
                document.getElementById('npClientCityRef').value = city.DeliveryCity;
                dropdown.style.display = 'none';
                loadNpClientWarehouses(city.DeliveryCity);
            };
            dropdown.appendChild(div);
        });
        dropdown.style.display = 'block';
    }, 500);
};

window.loadNpClientWarehouses = async function (cityRef, targetWarehouse = "") {
    const sel = document.getElementById('npClientWarehouseSelect');
    sel.innerHTML = '<option value="">Завантаження відділень...</option>';
    const warehouses = await getNpWarehouses(cityRef);
    sel.innerHTML = '<option value="">Оберіть відділення...</option>';

    let foundRef = null;

    if (warehouses) {
        warehouses.forEach(w => {
            const opt = document.createElement('option');
            opt.value = w.Ref;
            opt.textContent = w.Description;
            sel.appendChild(opt);

            // Авто-вибір відділення (якщо передано targetWarehouse)
            if (targetWarehouse) {
                const target = targetWarehouse.toString().trim();
                const desc = w.Description.toLowerCase();
                const type = w.TypeOfWarehouse || ""; // e.g. "9a2bd6e6-a833-11e5-8d76-005056801329" for branch

                // 1. Пошук за номером
                const numMatch = desc.match(/№\s*(\d+)/) || desc.match(/(\d+)/);
                const isExactNumber = numMatch && numMatch[1] === target;

                if (isExactNumber) {
                    // Пріоритет: якщо це "Відділення", забираємо відразу і не міняємо
                    const isBranch = desc.includes("відділення");
                    if (isBranch) {
                        foundRef = w.Ref;
                        // Якщо знайшли відділення з точним номером - це ідеальний варіант, можна зупинити пошук пізніше або просто не перезаписувати
                    } else if (!foundRef) {
                        // Якщо ще не знайшли нічого, або це поштомат, але номер збігається
                        foundRef = w.Ref;
                    }
                }
                // 2. Пошук за входженням тексту (тільки якщо ще не знайдено точного номера)
                else if (!foundRef && desc.includes(target.toLowerCase())) {
                    foundRef = w.Ref;
                }
            }
        });

        // Спробуємо ще раз пройтись і знайти саме ВІДДІЛЕННЯ якщо знайдено поштомат але в списку був і те і те
        if (targetWarehouse) {
            const target = targetWarehouse.toString().trim();
            const branch = warehouses.find(w => {
                const d = w.Description.toLowerCase();
                const nm = d.match(/№\s*(\d+)/) || d.match(/(\d+)/);
                return d.includes("відділення") && nm && nm[1] === target;
            });
            if (branch) foundRef = branch.Ref;
        }

        if (foundRef) {
            sel.value = foundRef;
            console.log('[NP] Auto-selected warehouse:', foundRef);
        }
    }
};

window.copyNpDataAndOpen = function () {
    const name = document.getElementById('npClientName').value;
    const phone = document.getElementById('npClientPhone').value;
    const city = document.getElementById('npClientCityInput').value;
    const selWH = document.getElementById('npClientWarehouseSelect');
    const warehouse = selWH.options[selWH.selectedIndex]?.text || '';
    const desc = document.getElementById('npOrderDesc').value;
    const cost = document.getElementById('npOrderCost').value;

    const copyText = `ПІБ: ${name}\nТелефон: ${phone}\nМісто: ${city}\nВідділення: ${warehouse}\nОпис: ${desc}\nОголошена вартість: ${cost} грн`;

    navigator.clipboard.writeText(copyText).then(() => {
        showToast("✅ Дані клієнта скопійовано! Вставте їх в кабінеті НП.", "success");
        window.open('https://new.novaposhta.ua/tools/create-document', '_blank');
    }).catch(err => {
        showToast("Помилка копіювання", "error");
    });
};

// --- FULL AUTO GENERATION TTN ---
window.generateTtnAuto = async function () {
    const btn = document.getElementById('btnGenerateTtnAuto');
    if (btn) { btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Створюємо...'; btn.disabled = true; }

    try {
        const apiKey = window.getNpApiKey();
        if (!apiKey) throw new Error("Спочатку додайте API Ключ в Налаштуваннях");

        // Order ID (needed for alert message)
        const orderId = document.getElementById('npOrderId').value;

        // Sender 
        const senderCityRef = localStorage.getItem('np_sender_city_ref');
        const senderWarehouseRef = localStorage.getItem('np_sender_warehouse_ref');
        const senderPhone = localStorage.getItem('np_sender_phone');

        if (!senderCityRef || !senderWarehouseRef || !senderPhone) {
            throw new Error("Не налаштовані дані Відправника (Налаштування -> Нова Пошта)");
        }

        // 1. Get Sender Counterparty info
        const senderData = await window.callNpApi('Counterparty', 'getCounterparties', {
            CounterpartyProperty: 'Sender',
            Page: 1
        });
        if (!senderData || senderData.length === 0) throw new Error("Не знайдено Контрагента-Відправника для даного ключа. Створіть його спочатку в кабінеті НП.");
        const senderRef = senderData[0].Ref;

        const contactSenderData = await window.callNpApi('Counterparty', 'getCounterpartyContactPersons', {
            Ref: senderRef,
            Page: 1
        });
        if (!contactSenderData || contactSenderData.length === 0) throw new Error("Не знайдено Контактної особи Відправника");
        const contactSenderRef = contactSenderData[0].Ref;

        // Recipient Data (From Form)
        let clientName = document.getElementById('npClientName').value.trim();
        let clientPhone = document.getElementById('npClientPhone').value.trim();
        const recipientCityRef = document.getElementById('npClientCityRef').value;
        const recipientWarehouseRef = document.getElementById('npClientWarehouseSelect').value;

        const weight = document.getElementById('npOrderWeight').value || 0.5;
        const seats = document.getElementById('npOrderSeats').value || 1;
        const cost = document.getElementById('npOrderCost').value || 1000;
        const desc = document.getElementById('npOrderDesc').value || "Парфумерія";

        if (!clientName || !clientPhone || !recipientCityRef || !recipientWarehouseRef) {
            throw new Error("Заповніть всі поля Отримувача (ПІБ, Телефон, Місто з випадаючого списку, Відділення)");
        }

        // Clean phone (NP requires standard +380 format sometimes or just digits, but saves string)
        clientPhone = clientPhone.replace(/[^0-9]/g, '');

        let nameParts = clientName.split(' ');
        let fName = nameParts[1] || 'Клієнт'; // NP typically needs LastName FirstName MiddleName
        let lName = nameParts[0] || 'Парфум';
        let mName = nameParts[2] || '';

        // 2. Create recipient counterparty
        const newCounterparty = await window.callNpApi('Counterparty', 'save', {
            FirstName: fName,
            MiddleName: mName,
            LastName: lName,
            Phone: clientPhone,
            Email: "",
            CounterpartyType: "PrivatePerson",
            CounterpartyProperty: "Recipient"
        });

        if (!newCounterparty || newCounterparty.length === 0) {
            throw new Error("Не вдалося створити контрагента отримувача");
        }
        const recipientRef = newCounterparty[0].Ref;
        const contactRecipientRef = newCounterparty[0].ContactPerson.data[0].Ref;

        // Calculate Total and COD
        const txs = getTransactions().filter(t => t.orderId == orderId);
        let totalRevenue = 0;
        let isCod = false;
        let advancePayment = 0;

        txs.forEach(t => {
            totalRevenue += (t.revenue || 0);
        });

        if (txs.length > 0) {
            isCod = txs[0].isCod || false;
            advancePayment = parseFloat(txs[0].advancePayment) || 0;
        }

        let codAmount = 0;
        if (isCod) {
            codAmount = Math.max(0, totalRevenue - advancePayment);
        }

        // 3. Create TTN
        const ttnParams = {
            PayerType: "Recipient",
            PaymentMethod: "Cash", // Default to Cash (накладний платіж / або просто оплата доставки)
            DateTime: new Date().toLocaleDateString('uk-UA').replace(/\./g, '.'),
            CargoType: "Documents",
            ServiceType: "WarehouseWarehouse",
            SeatsAmount: seats.toString(),
            Description: desc,
            Cost: cost.toString(),
            CitySender: senderCityRef,
            Sender: senderRef,
            SenderAddress: senderWarehouseRef,
            ContactSender: contactSenderRef,
            SendersPhone: senderPhone,
            CityRecipient: recipientCityRef,
            Recipient: recipientRef,
            RecipientAddress: recipientWarehouseRef,
            ContactRecipient: contactRecipientRef,
            RecipientsPhone: clientPhone
        };

        if (isCod && codAmount > 0) {
            ttnParams.BackwardDeliveryData = [
                {
                    PayerType: "Recipient",
                    CargoType: "Money",
                    RedeliveryString: codAmount.toFixed(0)
                }
            ];
        }

        const ttnResult = await window.callNpApi('InternetDocument', 'save', ttnParams);

        if (ttnResult && ttnResult.length > 0) {
            const intDocNumber = ttnResult[0].IntDocNumber;
            document.getElementById('npManualTtn').value = intDocNumber;

            // Admin Alert
            const alertMsg = `🚚 <b>Створено ТТН Нової Пошти</b>\n📦 Замовлення #${orderId}\n🆔 ТТН: <code>${intDocNumber}</code>`;
            window.sendAdminAlert(alertMsg);

            showToast(`✅ ТТН успішно створена: ${intDocNumber}`, "success");
            window.saveTtnToOrder(); // Save to order
        } else {
            throw new Error("Не вдалося створити ТТН через API. Перевірте всі введені дані");
        }

    } catch (e) {
        showToast(e.message, "error");
        console.error(e);
    } finally {
        if (btn) { btn.innerHTML = '<i class="fa-solid fa-magic"></i> Автоматично Згенерувати ТТН'; btn.disabled = false; }
    }
};

window.saveTtnToOrder = function () {
    const ttn = document.getElementById('npManualTtn').value.trim();
    if (!ttn) {
        showToast("Упс. Немає номера ТТН!", "warning");
        return;
    }

    const orderId = parseInt(document.getElementById('npOrderId').value);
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
        showToast("✅ ТТН успішно збережена до замовлення!", "success");
        closeNpModal();
    }
};

// --- TTN TRACKING ---
window.trackNpStatus = async function (ttnNumber) {
    if (!ttnNumber) return null;
    const senderPhone = localStorage.getItem('np_sender_phone') || '';

    // API request to track document (pass false to hide error toasts logic here)
    const data = await window.callNpApi('TrackingDocument', 'getStatusDocuments', {
        Documents: [
            {
                DocumentNumber: ttnNumber,
                Phone: senderPhone // Optional but recommended
            }
        ]
    }, false);

    if (data && data.length > 0) {
        const doc = data[0];
        // statusCode helps us color map it
        const statusCode = parseInt(doc.StatusCode, 10);
        let statusClass = 'np-status-default';

        // Basic mapping based on NP status codes
        // 1-3 = processing/created, 4-8 = transit/arriving, 9 = delivered, 10+ = returned/refused
        if (statusCode >= 4 && statusCode <= 8) {
            statusClass = 'np-status-transit';
        } else if (statusCode === 9 || statusCode === 10 || statusCode === 11) {
            statusClass = 'np-status-delivered';
        } else if (statusCode > 11 && statusCode !== 101) {
            statusClass = 'np-status-refused';
        }

        return {
            statusText: doc.Status || 'Невідомо',
            statusClass: statusClass,
            expectedDate: doc.ScheduledDeliveryDate || null,
            statusCode: statusCode
        };
    }
    return null;
};

// ============================================================
//  #12 — АВТОМАТИЧНИЙ ТРЕКІНГ ТТН Нової Пошти
// ============================================================

/**
 * Runs once, then every 2 hours.
 * Checks status of all pending NP orders with a TTN and sends
 * a Telegram alert if the status has changed.
 */
window.startTtnTracking = async function () {
    const apiKey = window.getNpApiKey();
    if (!apiKey) return; // No API key — skip silently

    const txs = getTransactions();
    const completedOrders = JSON.parse(localStorage.getItem('crm_completed_orders') || '[]');

    // Collect unique pending NP orders that have a TTN
    const seen = new Set();
    const toTrack = [];
    txs.forEach(t => {
        if (
            t.ttnNumber &&
            t.orderId &&
            !completedOrders.includes(t.orderId) &&
            (t.deliveryType === 'np' || !t.deliveryType) &&
            !seen.has(t.orderId)
        ) {
            seen.add(t.orderId);
            toTrack.push({ orderId: t.orderId, ttn: t.ttnNumber, clientName: t.clientName || t.fullName || '' });
        }
    });

    if (toTrack.length === 0) return;

    const prevStatuses = JSON.parse(localStorage.getItem('ttn_status_cache') || '{}');
    const newStatuses = { ...prevStatuses };
    const delivered = []; // orders fully delivered this cycle

    for (const order of toTrack) {
        try {
            const result = await window.trackNpStatus(order.ttn);
            if (!result) continue;

            const prevStatus = prevStatuses[order.ttn];
            const curStatus = result.statusText;

            if (prevStatus !== curStatus) {
                newStatuses[order.ttn] = curStatus;

                // Build Telegram message
                const emoji = result.statusCode >= 4 && result.statusCode <= 8 ? '🚚' :
                              result.statusCode === 9 ? '✅' :
                              result.statusCode > 9 ? '↩️' : '📦';

                const dateInfo = result.expectedDate ? `\n📅 Очікується: ${result.expectedDate}` : '';
                const msg = `${emoji} <b>Статус ТТН змінився</b>\n` +
                            `📦 Замовлення #${order.orderId}\n` +
                            `👤 Клієнт: ${order.clientName}\n` +
                            `🆔 ТТН: <code>${order.ttn}</code>\n` +
                            `📍 Статус: <b>${curStatus}</b>${dateInfo}`;

                await window.sendAdminAlert(msg);

                // If delivered (statusCode 9 "Одержано" or 10,11 "Відмова") — mark as completed
                if (result.statusCode === 9 || result.statusCode === 10 || result.statusCode === 11) {
                    delivered.push(order.orderId);
                }
            }
        } catch (e) {
            console.warn('[TTN Tracking] Error for TTN', order.ttn, e);
        }
    }

    // Persist updated statuses
    localStorage.setItem('ttn_status_cache', JSON.stringify(newStatuses));

    // Mark delivered orders as completed so we don't track them anymore
    if (delivered.length > 0) {
        const completed = JSON.parse(localStorage.getItem('crm_completed_orders') || '[]');
        delivered.forEach(id => { if (!completed.includes(id)) completed.push(id); });
        localStorage.setItem('crm_completed_orders', JSON.stringify(completed));
    }
};

// Schedule: run 30s after load, then every 2 hours
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        window.startTtnTracking().catch(() => {});
    }, 30000);

    setInterval(() => {
        window.startTtnTracking().catch(() => {});
    }, 2 * 60 * 60 * 1000);
});
