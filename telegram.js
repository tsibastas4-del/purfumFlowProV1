const TELEGRAM_CONFIG = {
    botToken: localStorage.getItem('telegram_bot_token') || '8297695215:AAHzqkm9e3Q7NgXPQaeb3r2jIF9kiHPW0tc',
    channelId: localStorage.getItem('telegram_channel_id') || '-10023478137496',
    ownerId: localStorage.getItem('telegram_owner_id') || '',
    platform: 'telegram'
};

window.setSmmPlatform = function (platform) {
    TELEGRAM_CONFIG.platform = platform;
    document.querySelectorAll('.platform-selector .filter-chip').forEach(el => el.classList.remove('active'));
    document.getElementById(platform === 'telegram' ? 'platform-tg' : 'platform-inst').classList.add('active');

    // Show/Hide relevant buttons
    const isTg = (platform === 'telegram');
    document.getElementById('postTgBtn').style.display = isTg ? 'inline-block' : 'none';
    document.getElementById('copySmmBtn').style.display = isTg ? 'none' : 'inline-block';

    document.getElementById('postCategorizedBtn').style.display = isTg ? 'inline-block' : 'none';
    document.getElementById('copyCategorizedBtn').style.display = isTg ? 'none' : 'inline-block';

    showToast(`🔹 Режим: ${platform.charAt(0).toUpperCase() + platform.slice(1)}`, "info");
}

function saveTelegramConfig() {
    const token = document.getElementById('telegramBotTokenInput').value.trim();
    const channel = document.getElementById('telegramChannelIdInput').value.trim();
    const owner = document.getElementById('telegramOwnerIdInput').value.trim();
    
    if (token) localStorage.setItem('telegram_bot_token', token);
    if (channel) localStorage.setItem('telegram_channel_id', channel);
    if (owner) localStorage.setItem('telegram_owner_id', owner);
    
    TELEGRAM_CONFIG.botToken = token;
    TELEGRAM_CONFIG.channelId = channel;
    TELEGRAM_CONFIG.ownerId = owner;
    
    showToast("✅ Telegram налаштування збережено", "success");
}

window.testTelegramConnection = async function () {
    const token = document.getElementById('telegramBotTokenInput').value.trim();
    if (!token) { showToast("⚠️ Введіть Bot Token!", "warning"); return; }

    try {
        const response = await fetch(`https://api.telegram.org/bot${token}/getMe`);
        const data = await response.json();
        if (data.ok) {
            showToast(`✅ Підключено до @${data.result.username}`, "success");
        } else {
            showToast("❌ Помилка: " + data.description, "error");
        }
    } catch (e) {
        showToast("❌ Помилка підключення", "error");
    }
}

window.generateSMMPreview = async function () {
    const perfumeName = document.getElementById('smmPerfumeSelect').value;
    const photoFile = document.getElementById('smmPhotoUpload').files[0];

    if (!perfumeName) { showToast("⚠️ Оберіть парфум!", "warning"); return; }
    if (!photoFile) { showToast("⚠️ Завантажте фото!", "warning"); return; }

    const previewArea = document.getElementById('smmPreviewArea');
    previewArea.innerHTML = '<div style="text-align:center; padding:50px;"><i class="fa-solid fa-spinner fa-spin fa-2x"></i><p>AI створює опис...</p></div>';

    try {
        const perfumeData = PERFUME_PRICES[perfumeName];
        const markup = MARKUP_PRESETS['Базова'];

        // Calculate prices for preview
        const p3 = Math.round(perfumeData.basePrice * 1.12 * 3 + FLACON_COSTS[3]);
        const p5 = Math.round(perfumeData.basePrice * 1.12 * 5 + FLACON_COSTS[5]);
        const p10 = Math.round(perfumeData.basePrice * 1.12 * 10 + FLACON_COSTS[10]);

        const isInst = (TELEGRAM_CONFIG.platform === 'instagram');

        let prompt = "";
        if (isInst) {
            prompt = `Ти - SMM менеджер магазину елітної парфумерії. 
Створи КОРОТКИЙ, візуально привабливий опис для INSTAGRAM про аромат "${perfumeName}".

СТИЛЬ: Естетичний, трендовий, з використанням емодзі. 
СТРУКТУРА:
1. Захоплюючий початок.
2. Короткий опис вайбу аромату.
3. Ціни: 3мл - ${p3}грн, 5мл - ${p5}грн, 10мл - ${p10}грн.
4. Заклик написати в Direct.
5. Набір з 10 актуальних хештегів через пробіл (напр: #парфуми #україна #розпив).

Мова: Українська. 
Поверни ТІЛЬКИ текст посту.`;
        } else {
            prompt = `Ти - SMM менеджер магазину елітної парфумерії. 
Створи вишуканий та лаконічний пост для Telegram про аромат "${perfumeName}".

СТИЛЬ: Преміальний, естетичний, з використанням емодзі, але без зайвого тексту.
СТРУКТУРА:
1. Захоплюючий заголовок з назвою.
2. Короткий опис характеру аромату (2 речення).
3. Ціни чітким списком: 3мл - ${p3}грн, 5мл - ${p5}грн, 10мл - ${p10}грн.
4. Заклик до дії.

Мова: Українська. 
ВАЖЛИВО: Текст має бути стислим (до 600 символів)!
Поверни ТІЛЬКИ текст посту.`;
        }

        const caption = await callGemini(prompt);

        // Safety trim and check
        let finalCaption = caption.trim();
        if (finalCaption.length > 1000) {
            finalCaption = finalCaption.substring(0, 997) + "...";
        }

        // Create local preview image URL
        const reader = new FileReader();
        reader.onload = (e) => {
            previewArea.innerHTML = `
                <img src="${e.target.result}" style="width:100%; border-radius:8px; margin-bottom:10px;">
                <div style="white-space:pre-wrap; font-size:0.9rem; line-height:1.4;">${finalCaption}</div>
            `;
            // Store caption globally for posting
            window.currentSMMCaption = finalCaption;
        };
        reader.readAsDataURL(photoFile);

    } catch (e) {
        previewArea.innerHTML = `<p style="color:var(--danger);">❌ Помилка: ${e.message}</p>`;
    }
}

window.postToTelegram = async function () {
    const token = localStorage.getItem('telegram_bot_token');
    const channelId = localStorage.getItem('telegram_channel_id');
    const caption = window.currentSMMCaption;
    const photoFile = document.getElementById('smmPhotoUpload').files[0];

    if (!token || !channelId) { showToast("⚠️ Налаштуйте Telegram Bot!", "warning"); return; }
    if (!caption || !photoFile) { showToast("⚠️ Спочатку згенеруйте превью!", "warning"); return; }

    if (caption.length > 1024) {
        showToast("⚠️ Опис занадто довгий для Telegram (max 1024)! Скоротіть його.", "warning");
        return;
    }

    const btn = event.target;
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Публікація...';

    try {
        const formData = new FormData();
        formData.append('chat_id', channelId);
        formData.append('photo', photoFile);
        formData.append('caption', caption);
        formData.append('parse_mode', 'HTML');

        // Add inline keyboard
        const keyboard = {
            inline_keyboard: [
                [
                    { text: "🛍️ Замовити — @Stascyba", url: "https://t.me/Stascyba" }
                ]
            ]
        };
        formData.append('reply_markup', JSON.stringify(keyboard));

        const response = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
            method: 'POST',
            body: formData
        });

        const data = await response.json();
        if (data.ok) {
            showToast("🚀 Опубліковано в Telegram!", "success");
        } else {
            showToast("❌ Помилка: " + data.description, "error");
        }
    } catch (e) {
        showToast("❌ Помилка відправки", "error");
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-brands fa-telegram"></i> Опублікувати в Telegram';
    }
}

// Auto-Post Top-5 Products
// postCategorizedListToTelegram - Logic for posting themed lists
window.postCategorizedListToTelegram = async function () {
    const token = localStorage.getItem('telegram_bot_token');
    const channelId = localStorage.getItem('telegram_channel_id');
    const category = document.getElementById('smmListCategory')?.value || 'popular';

    if (!token || !channelId) {
        showToast("⚠️ Налаштуйте Telegram Bot!", "warning");
        return;
    }

    const btn = event?.target || document.querySelector('button[onclick="postCategorizedListToTelegram()"]');
    if (!btn) return;

    const originalHTML = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Обробка...';

    try {
        let selectedProducts = [];
        let listTitle = "Наші найкращі аромати";

        if (category === 'popular') {
            // Get top-5 products from transactions
            const txs = getTransactions();
            const productStats = {};
            txs.forEach(t => {
                if (!productStats[t.perfumeName]) {
                    productStats[t.perfumeName] = { vol: 0, count: 0 };
                }
                productStats[t.perfumeName].vol += t.quantityML;
            });
            selectedProducts = Object.entries(productStats)
                .sort(([, a], [, b]) => b.vol - a.vol)
                .slice(0, 5)
                .map(([name]) => name);
            listTitle = "🔥 ТОП-5 НАЙПОПУЛЯРНІШИХ АРОМАТІВ";
        } else {
            // General filtering logic
            const allNames = Object.keys(PERFUME_PRICES);
            let filteredNames = [];

            if (category === 'winter') {
                filteredNames = allNames.filter(name => (PERFUME_PRICES[name].seasons || []).includes('Зима'));
                listTitle = "❄️ 5 НАЙКРАЩИХ ЗИМОВИХ АРОМАТІВ";
            } else if (category === 'summer') {
                filteredNames = allNames.filter(name => (PERFUME_PRICES[name].seasons || []).includes('Літо'));
                listTitle = "☀️ ТОП-5 ЛІТНІХ ПАРФУМІВ";
            } else if (category === 'fresh') {
                filteredNames = allNames.filter(name => {
                    const tags = (PERFUME_PRICES[name].tags || []).map(t => t.toLowerCase());
                    return tags.some(t => t.includes('свіж') || t.includes('fresh'));
                });
                listTitle = "🌿 ПІДБІРКА СВІЖИХ АРОМАТІВ";
            } else {
                filteredNames = [...allNames];
                listTitle = "🎲 ВИПАДКОВА ПІДБІРКА АРОМАТІВ";
            }

            if (filteredNames.length === 0) {
                showToast(`📊 Немає ароматів у категорії "${category}"`, "warning");
                btn.disabled = false;
                btn.innerHTML = originalHTML;
                return;
            }

            // Shuffle and pick 5
            selectedProducts = filteredNames
                .sort(() => 0.5 - Math.random())
                .slice(0, 5);
        }

        if (category === 'manual') {
            const selects = document.querySelectorAll('.manual-smm-select');
            selectedProducts = Array.from(selects)
                .map(s => s.value)
                .filter(v => v !== "");
            
            if (selectedProducts.length === 0) {
                showToast("⚠️ Оберіть хоча б один парфум у списку!", "warning");
                btn.disabled = false;
                btn.innerHTML = originalHTML;
                return;
            }
            listTitle = "✨ ЕКСКЛЮЗИВНА ПІДБІРКА АРОМАТІВ";
        }

        // Calculate prices for each product
        const markup = MARKUP_PRESETS['Базова'] || 0.12;
        const productsText = selectedProducts.map((name, index) => {
            const data = PERFUME_PRICES[name] || {};
            const p3 = data.basePrice ? Math.round(data.basePrice * (1 + markup) * 3 + (FLACON_COSTS[3] || 12)) : '??';
            const p5 = data.basePrice ? Math.round(data.basePrice * (1 + markup) * 5 + (FLACON_COSTS[5] || 12)) : '??';
            const p10 = data.basePrice ? Math.round(data.basePrice * (1 + markup) * 10 + (FLACON_COSTS[10] || 15)) : '??';
            return `<b>${name}</b>\n3мл — ${p3}₴ | 5мл — ${p5}₴ | 10мл — ${p10}₴`;
        }).join('\n\n');

        const isInst = (TELEGRAM_CONFIG.platform === 'instagram');

        // AI Prompt for post text
        let prompt = "";
        if (isInst) {
            prompt = `Ти - SMM менеджер магазину елітної парфумерії. 
Створи естетичний пост для INSTAGRAM STORIES/REELS з наступною підбіркою.

ЗАГОЛОВОК: ${listTitle}
СПИСОК:
${productsText}

СТИЛЬ: Трендовий, лаконічний, Instagram-friendly.
ВИМОГИ:
1. Використовуй вказаний заголовок.
2. Список ароматів має виглядати чисто.
3. Додай заклик "Пишіть у Direct для замовлення".
4. Додай 5 популярних хештегів.
5. Мова: Українська.

Поверни ТІЛЬКИ текст посту.`;
        } else {
            prompt = `Ти - SMM менеджер магазину елітної парфумерії. 
Створи естетичний та структурований пост для Telegram каналу з наступною підбіркою.

ЗАГОЛОВОК: ${listTitle}
СПИСОК:
${productsText}

СТИЛЬ: Преміальний, лаконічний, діловий але привітний.
ВИМОГИ:
1. Використовуй вказаний заголовок.
2. Додай короткий вступ (1 речення) про актуальність цієї підбірки.
3. Список ароматів має виглядати чисто (назва та ціни).
4. Закінчи закликом замовити.
5. Використовуй HTML розмітку (<b>, <i>).
6. МАКСИМУМ 800 символів.
7. Мова: Українська.

Поверни ТІЛЬКИ текст посту.`;
        }

        const caption = await callGemini(prompt);
        window.currentSMMCaption = caption; // Store for copy

        if (isInst) {
            btn.innerHTML = originalHTML;
            btn.disabled = false;
            showToast("✨ Текст для Instagram згенеровано! Тепер натисніть 'Копіювати'.", "success");
            return;
        }

        // Safety trim
        let finalCaption = caption.trim();
        if (finalCaption.length > 1024) {
            finalCaption = finalCaption.substring(0, 1020) + "...";
        }

        // Send to Telegram
        const keyboard = {
            inline_keyboard: [[
                { text: "🛍️ Замовити — @Stascyba", url: "https://t.me/Stascyba" }
            ]]
        };

        const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                chat_id: channelId,
                text: finalCaption,
                parse_mode: 'HTML',
                reply_markup: keyboard
            })
        });

        const data = await response.json();
        if (data.ok) {
            showToast("🚀 Список опубліковано в Telegram!", "success");
        } else {
            showToast("❌ Помилка: " + data.description, "error");
        }
    } catch (e) {
        console.error(e);
        showToast("❌ Помилка генерації поста", "error");
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalHTML;
    }
}

window.copySmmToClipboard = function () {
    if (!window.currentSMMCaption) { showToast("⚠️ Спочатку згенеруйте превью!", "warning"); return; }
    navigator.clipboard.writeText(window.currentSMMCaption)
        .then(() => showToast("📋 Текст скопійовано!", "success"))
        .catch(() => showToast("❌ Не вдалося скопіювати", "error"));
}

window.copyCategorizedListToClipboard = function () {
    if (!window.currentSMMCaption) { showToast("⚠️ Спочатку сформуйте список!", "warning"); return; }
    navigator.clipboard.writeText(window.currentSMMCaption)
        .then(() => showToast("📋 Список скопійовано!", "success"))
        .catch(() => showToast("❌ Не вдалося скопіювати", "error"));
}

window.generateWeatherSMM = async function () {
    const token = localStorage.getItem('telegram_bot_token');
    const channelId = localStorage.getItem('telegram_channel_id');
    const context = document.getElementById('smmWeatherContext')?.value || 'sunny';
    if (!token || !channelId) { showToast("⚠️ Налаштуйте Telegram Bot!", "warning"); return; }

    const btn = event?.target || document.querySelector('button[onclick="generateWeatherSMM()"]');
    const originalHTML = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Аналіз...';

    try {
        const allNames = Object.keys(PERFUME_PRICES);
        let suggestion = "";
        if (context === 'sunny') suggestion = allNames.filter(n => (PERFUME_PRICES[n].seasons || []).includes('Літо'))[0] || allNames[0];
        else if (context === 'rainy') suggestion = allNames.filter(n => (PERFUME_PRICES[n].tags || []).some(t => t.includes('свіж')))[0] || allNames[0];
        else if (context === 'cold') suggestion = allNames.filter(n => (PERFUME_PRICES[n].seasons || []).includes('Зима'))[0] || allNames[0];
        else suggestion = allNames[Math.floor(Math.random() * allNames.length)];

        const pData = PERFUME_PRICES[suggestion];
        const prompt = `Ти — SMM-менеджер парфумерного бутику. Створи пост "Аромат дня" для Telegram.
КОНТЕКСТ: ${context === 'sunny' ? 'Сонячний теплий день' : context === 'rainy' ? 'Дощовий хмарний день' : context === 'cold' ? 'Морозний зимовий день' : context === 'evening' ? 'Вечірній вихід' : 'Робоча зустріч'}.
ОБРАНИЙ ПАРФУМ: "${suggestion}". В коментарі розкажи чому він ідеально підходить під цю погоду/настрій.
Використовуй емодзі та вишуканий стиль. Мова: Українська. Тільки текст посту.`;

        const caption = await callGemini(prompt);
        const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: channelId, text: caption, parse_mode: 'HTML' })
        });
        const d = await response.json();
        if (d.ok) showToast("🚀 Погода-пост опубліковано!", "success");
        else throw new Error(d.description);
    } catch (e) { showToast("❌ Помилка: " + e.message, "error"); }
    finally { btn.disabled = false; btn.innerHTML = originalHTML; }
}

window.generateStorySMM = async function () {
    const token = localStorage.getItem('telegram_bot_token');
    const channelId = localStorage.getItem('telegram_channel_id');
    const topic = document.getElementById('smmStoryTopic')?.value.trim();
    if (!token || !channelId) { showToast("⚠️ Налаштуйте Telegram Bot!", "warning"); return; }
    if (!topic) { showToast("⚠️ Введіть тему для розповіді!", "warning"); return; }

    const btn = event?.target || document.querySelector('button[onclick="generateStorySMM()"]');
    const originalHTML = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Пишу...';

    try {
        const prompt = `Ти — парфумерний гід та історик. Напиши захоплюючу та пізнавальну статтю для Telegram каналу на тему: "${topic}".
Стиль: Storytelling. Використовуй емодзі. Текст має бути цікавим навіть для тих, хто не розбирається в парфумах.
Мова: Українська. До 1000 символів. Тільки текст.`;
        const story = await callGemini(prompt);
        const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: channelId, text: story, parse_mode: 'HTML' })
        });
        const d = await response.json();
        if (d.ok) showToast("🚀 Історію опубліковано!", "success");
        else throw new Error(d.description);
    } catch (e) { showToast("❌ Помилка: " + e.message, "error"); }
    finally { btn.disabled = false; btn.innerHTML = originalHTML; }
}

window.sendTelegramPoll = async function (type) {
    const token = localStorage.getItem('telegram_bot_token');
    const channelId = localStorage.getItem('telegram_channel_id');
    if (!token || !channelId) { showToast("⚠️ Налаштуйте Telegram Bot!", "warning"); return; }

    let question = ""; let options = [];
    if (type === 'battle') {
        const all = Object.keys(PERFUME_PRICES);
        const p1 = all[Math.floor(Math.random() * all.length)];
        const p2 = all[Math.floor(Math.random() * all.length)];
        question = `⚔️ БИТВА АРОМАТІВ: Що оберете сьогодні?`;
        options = [p1, p2, "Обидва круті 🔥", "Показати результати 👁️"];
    } else if (type === 'choice') {
        question = "🤔 Який настрій у вас зараз?";
        options = ["Свіжий та бадьорий 🌿", "Солодкий та затишний 🍫", "Класичний та спокійний ☁️", "Зухвалий та яскравий ✨"];
    } else {
        question = "🔮 Яка нота найвідчутніша у весняних ароматах?";
        options = ["Троянда 🌹", "Бергамот 🍋", "Тюльпан 🌷", "Мускус 🧴"];
    }

    try {
        const response = await fetch(`https://api.telegram.org/bot${token}/sendPoll`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                chat_id: channelId,
                question: question,
                options: options.map(o => ({ text: o })),
                is_anonymous: true
            })
        });
        const d = await response.json();
        if (d.ok) showToast("🚀 Опитування надіслано!", "success");
        else throw new Error(d.description);
    } catch (e) { showToast("❌ Помилка: " + e.message, "error"); }
}

window.sendDailyReportToOwner = async function () {
    const token = localStorage.getItem('telegram_bot_token');
    const ownerId = localStorage.getItem('telegram_owner_id');
    const channelId = localStorage.getItem('telegram_channel_id');
    
    // Choose destination: Owner ID preferred, fallback to Channel ID if owner not set
    const targetChat = ownerId || channelId;
    
    if (!token || !targetChat) { 
        showToast("⚠️ Налаштуйте Telegram Bot та Owner ID!", "warning"); 
        openSettingsModal();
        return; 
    }

    const btn = event?.target || document.querySelector('button[onclick="sendDailyReportToOwner()"]');
    const originalHTML = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Формую...';

    try {
        const txs = typeof getTransactions === 'function' ? getTransactions() : [];
        const exps = typeof getExpenses === 'function' ? getExpenses() : [];
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        
        const todayTxs = txs.filter(t => t.timestamp >= startOfToday);
        const todayExps = exps.filter(e => e.timestamp >= startOfToday);
        
        const revenue = todayTxs.reduce((sum, t) => sum + (t.revenue || 0), 0);
        const profit = todayTxs.reduce((sum, t) => sum + (t.profit || 0), 0);
        const expAmount = todayExps.reduce((sum, e) => sum + (e.amount || 0), 0);
        const netProfit = profit - expAmount;
        
        const perfumes = {}; todayTxs.forEach(t => { perfumes[t.perfumeName] = (perfumes[t.perfumeName] || 0) + 1; });
        const topPerfume = Object.entries(perfumes).sort((a,b) => b[1]-a[1])[0]?.[0] || "Немає";

        const message = `📊 <b>ЗВІТ ЗА СЬОГОДНІ</b> (${now.toLocaleDateString()})\n` +
                        `━━━━━━━━━━━━━━━━━━\n` +
                        `💰 Виручка: <b>${revenue.toFixed(0)} ₴</b>\n` +
                        `📈 Валовий прибуток: <b>${profit.toFixed(0)} ₴</b>\n` +
                        `💸 Витрати: <pre>-${expAmount.toFixed(0)} ₴</pre>\n` +
                        `💎 <b>ЧИСТИЙ ПРИБУТОК: ${netProfit.toFixed(0)} ₴</b>\n` +
                        `━━━━━━━━━━━━━━━━━━\n` +
                        `📦 Замовлень: <b>${todayTxs.length}</b>\n` +
                        `🔥 Топ дня: <i>${topPerfume}</i>\n` +
                        `🚀 Вдалого вечора!`;

        const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: targetChat, text: message, parse_mode: 'HTML' })
        });
        
        const d = await response.json();
        if (d.ok) showToast("🚀 Звіт надіслано власнику!", "success");
        else throw new Error(d.description);
    } catch (e) {
        console.error(e);
        showToast("❌ Помилка звіту: " + e.message, "error");
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalHTML;
    }
}

// --- AUTOMATED ALERTS & CLIENT MESSAGING ---

/**
 * Sends a generic alert to the admin/owner via Telegram bot.
 */
window.sendAdminAlert = async function (text) {
    const token = localStorage.getItem('telegram_bot_token');
    const ownerId = localStorage.getItem('telegram_owner_id');
    const channelId = localStorage.getItem('telegram_channel_id');
    const targetChat = ownerId || channelId;
    
    if (!token || !targetChat) return;

    try {
        await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                chat_id: targetChat,
                text: text,
                parse_mode: 'HTML'
            })
        });
    } catch (e) {
        console.error('[TG Alert] Error:', e);
    }
};

/**
 * Prepares a pre-filled message for the client.
 */
window.prepareClientMessage = function (orderId, type = 'ttn') {
    const txs = getTransactions().filter(t => t.orderId === orderId);
    if (!txs.length) return "";
    const t = txs[0];

    let msg = "";
    const channelInvite = "\n\nЯкщо хочете бачити весь асортимент розпиву в одному місці — запрошую до свого каналу: 📲 t.me/parfumsFlow";

    if (type === 'ttn') {
        msg = `Доброго дня! 👋 Ваше замовлення #${orderId} відправлено. `;
        if (t.ttnNumber) {
            msg += `ТТН: ${t.ttnNumber}. `;
        }
        msg += `Дякуємо за покупку! Повертайтеся ще ✨` + channelInvite;
    } else {
        msg = `Доброго дня! 👋 Ми отримали ваше замовлення #${orderId} і вже готуємо його. Дякуємо! 🤗` + channelInvite;
    }
    return msg;
};

/**
 * Opens a chat with the client on Telegram or WhatsApp.
 */
window.openClientChat = function (orderId, platform = 'telegram') {
    const txs = getTransactions().filter(t => t.orderId === orderId);
    if (!txs.length) return;
    const t = txs[0];
    
    // Use clear phone or clientName
    const phone = (t.phone || "").replace(/[^0-9]/g, "");
    if (!phone) {
        showToast("Упс. Немає номера телефону клієнта!", "warning");
        return;
    }

    const message = encodeURIComponent(window.prepareClientMessage(orderId, 'ttn'));
    let url = "";

    if (platform === 'whatsapp') {
        url = `https://wa.me/${phone}?text=${message}`;
        window.open(url, '_blank');
    } else {
        url = `https://t.me/+${phone}`;
        // Note: Telegram phone links don't support text pre-fill, so we copy it
        navigator.clipboard.writeText(window.prepareClientMessage(orderId, 'ttn')).then(() => {
            showToast("Текст повідомлення скопійовано! Вставте його в чат Telegram.", "info");
            setTimeout(() => window.open(url, '_blank'), 1000);
        });
    }
};

