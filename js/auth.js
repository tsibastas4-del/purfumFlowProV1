// ==========================================
//  AUTH — User management, Login, Activity Log
// ==========================================

// ---- DEFAULT USERS ----
const DEFAULT_OWNER = {
    id: 'owner_default',
    name: 'Власник',
    pin: '0000',
    role: 'owner',
    avatar: '👑',
    color: '#7c3aed',
    createdAt: Date.now()
};

// ---- HELPERS ----
function getUsers() {
    const data = localStorage.getItem(CONFIG_KEYS.USERS);
    if (!data) return null;
    try { return JSON.parse(data); } catch { return null; }
}



// ---- ACTIVITY LOG ----
window.logAction = function (actionType, details = '') {
    if (!CURRENT_USER) return;
    const logs = getLogs();
    logs.push({
        id: Date.now() + Math.random(),
        timestamp: Date.now(),
        userId: CURRENT_USER.id,
        userName: CURRENT_USER.name,
        userRole: CURRENT_USER.role,
        userAvatar: CURRENT_USER.avatar,
        actionType,
        details
    });
    saveLogs(logs);
};

// ---- INIT AUTH ----
function initAuth() {
    // Ensure at least one user exists
    let users = getUsers();
    if (!users || Object.keys(users).length === 0) {
        const defaultOwner = {
            id: 'owner_default',
            name: 'Власник',
            pin: '0000',
            role: 'owner',
            avatar: '\uD83D\uDC51',
            color: '#7c3aed',
            createdAt: Date.now()
        };
        users = { [defaultOwner.id]: defaultOwner };
        try {
            localStorage.setItem(CONFIG_KEYS.USERS, JSON.stringify(users));
        } catch(e) {
            console.warn('localStorage error:', e);
        }
        USERS_DB = users;
    } else {
        USERS_DB = users;
    }

    // Check if there's a saved session
    const sessionUserId = sessionStorage.getItem('crm_session_user');
    if (sessionUserId && USERS_DB[sessionUserId]) {
        CURRENT_USER = USERS_DB[sessionUserId];
        hideLoginOverlay();
        updateUserBadge();
        applyRoleRestrictions();
    } else {
        showLoginOverlay();
    }
}
window.initAuth = initAuth;

// ---- LOGIN OVERLAY ----
function showLoginOverlay() {
    const overlay = document.getElementById('loginOverlay');
    if (overlay) overlay.style.display = 'flex';
    renderLoginUserList();
}

function hideLoginOverlay() {
    const overlay = document.getElementById('loginOverlay');
    if (overlay) {
        overlay.style.animation = 'fadeOut 0.3s ease forwards';
        setTimeout(() => overlay.style.display = 'none', 300);
    }
}

window.renderLoginUserList = function () {
    const container = document.getElementById('loginUserList');
    const hintEl = document.getElementById('loginNoUsersHint');
    if (!container) return;

    let users;
    try {
        const raw = localStorage.getItem(CONFIG_KEYS.USERS);
        users = raw ? JSON.parse(raw) : null;
    } catch(e) { users = null; }

    if (!users || Object.keys(users).length === 0) {
        // Try to create default owner on-the-fly
        if (typeof initAuth === 'function') {
            initAuth();
            // Re-read after init
            try {
                const raw = localStorage.getItem(CONFIG_KEYS.USERS);
                users = raw ? JSON.parse(raw) : null;
            } catch(e) { users = null; }
        }
    }

    const userList = users ? Object.values(users).sort((a, b) => {
        if (a.role === 'owner') return -1;
        if (b.role === 'owner') return 1;
        return a.name.localeCompare(b.name);
    }) : [];

    if (userList.length === 0) {
        container.innerHTML = '<p style="color:rgba(255,255,255,0.5); text-align:center;">Немає користувачів</p>';
        if (hintEl) hintEl.style.display = 'block';
        return;
    }

    if (hintEl) hintEl.style.display = 'none';
    container.innerHTML = userList.map(user => `
        <div onclick="selectUser('${user.id}')" style="
            display:flex; align-items:center; gap:12px; padding:12px 16px;
            background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.12);
            border-radius:12px; cursor:pointer; transition:all 0.2s;"
            onmouseover="this.style.background='rgba(255,255,255,0.15)'"
            onmouseout="this.style.background='rgba(255,255,255,0.07)'">
            <div style="width:42px;height:42px;border-radius:50%;background:${user.color || '#7c3aed'};
                display:flex;align-items:center;justify-content:center;font-size:1.3rem;flex-shrink:0;">
                ${user.avatar || '👤'}
            </div>
            <div>
                <div style="color:#fff;font-weight:600;font-size:0.95rem;">${user.name}</div>
                <div style="color:rgba(255,255,255,0.4);font-size:0.75rem;">${user.role === 'owner' ? '👑 Власник' : '👤 Менеджер'}</div>
            </div>
            <div style="margin-left:auto;color:rgba(255,255,255,0.3);">
                <i class="fa-solid fa-chevron-right"></i>
            </div>
        </div>
    `).join('');
};

window.emergencyInitAuth = function() {
    const defaultOwner = {
        id: 'owner_default',
        name: 'Власник',
        pin: '0000',
        role: 'owner',
        avatar: '👑',
        color: '#7c3aed',
        createdAt: Date.now()
    };
    const users = { [defaultOwner.id]: defaultOwner };
    localStorage.setItem(CONFIG_KEYS.USERS, JSON.stringify(users));
    USERS_DB = users;
    renderLoginUserList();
};

window.selectUser = function (userId) {
    const users = getUsers() || {};
    const user = users[userId];
    if (!user) return;

    // Store selected user id temporarily
    window._loginSelectedUserId = userId;

    // Show PIN block
    const userList = document.getElementById('loginUserList');
    const pinBlock = document.getElementById('loginPinBlock');
    const nameEl = document.getElementById('loginSelectedUserName');
    const pinInput = document.getElementById('loginPinInput');
    const errorEl = document.getElementById('loginError');

    if (nameEl) nameEl.innerHTML = `${user.avatar || '👤'} ${user.name}`;
    if (errorEl) errorEl.style.display = 'none';
    if (pinInput) { pinInput.value = ''; }
    if (userList) userList.style.display = 'none';
    if (pinBlock) { pinBlock.style.display = 'block'; setTimeout(() => pinInput && pinInput.focus(), 100); }
};

window.backToUserList = function () {
    const userList = document.getElementById('loginUserList');
    const pinBlock = document.getElementById('loginPinBlock');
    if (userList) userList.style.display = 'flex';
    if (pinBlock) pinBlock.style.display = 'none';
    window._loginSelectedUserId = null;
};

window.doLogin = function () {
    const userId = window._loginSelectedUserId;
    if (!userId) return;

    const users = getUsers() || {};
    const user = users[userId];
    if (!user) return;

    const pinInput = document.getElementById('loginPinInput');
    const enteredPin = pinInput ? pinInput.value.trim() : '';
    const errorEl = document.getElementById('loginError');

    if (enteredPin === user.pin) {
        CURRENT_USER = user;
        sessionStorage.setItem('crm_session_user', userId);
        hideLoginOverlay();
        updateUserBadge();
        applyRoleRestrictions();
        logAction('login', `Вхід в систему`);
        showToast(`Ласкаво просимо, ${user.name}! ${user.avatar}`, 'success');
    } else {
        // Wrong PIN — shake animation
        if (errorEl) errorEl.style.display = 'block';
        if (pinInput) {
            pinInput.style.animation = 'shake 0.4s ease';
            pinInput.value = '';
            setTimeout(() => {
                pinInput.style.animation = '';
                pinInput.focus();
            }, 400);
        }
    }
};

window.logoutUser = function () {
    if (!CURRENT_USER) return;
    if (!confirm(`Вийти з облікового запису "${CURRENT_USER.name}"?`)) return;
    logAction('logout', `Вихід з системи`);
    CURRENT_USER = null;
    sessionStorage.removeItem('crm_session_user');
    showLoginOverlay();
    renderLoginUserList();
};

// ---- UPDATE USER BADGE (sidebar) ----
window.updateUserBadge = function () {
    if (!CURRENT_USER) return;
    const nameEl = document.getElementById('currentUserName');
    const roleEl = document.getElementById('currentUserRole');
    const avatarEl = document.getElementById('currentUserAvatar');
    if (nameEl) nameEl.textContent = CURRENT_USER.name;
    if (roleEl) roleEl.textContent = CURRENT_USER.role === 'owner' ? '👑 Власник' : '👤 Менеджер';
    if (avatarEl) {
        avatarEl.textContent = CURRENT_USER.avatar || '?';
        avatarEl.style.background = CURRENT_USER.color || 'linear-gradient(135deg,#7c3aed,#db2777)';
    }
};

// ---- ROLE RESTRICTIONS ----
window.applyRoleRestrictions = function () {
    if (!CURRENT_USER) return;
    const isOwner = CURRENT_USER.role === 'owner';

    // Hide/show admin sections based on role
    const btnDash = document.getElementById('nav-btn-dashboard');
    const btnAdmin = document.getElementById('nav-btn-admin');

    // Owner: all access. Manager: limited
    if (btnDash) btnDash.style.display = isOwner ? 'flex' : 'none';
    if (btnAdmin) btnAdmin.style.display = isOwner ? 'flex' : 'none';

    // Hide profit column for non-owners
    const thProfit = document.getElementById('th-profit');
    if (thProfit) thProfit.style.display = isOwner ? '' : 'none';

    if (!isOwner) {
        // Redirect if currently on restricted page
        const currentActive = document.querySelector('.content-section.active');
        if (currentActive && (currentActive.id === 'dashboard' || currentActive.id === 'admin-panel')) {
            if (typeof showSection === 'function') {
                showSection('multi-calculator', document.querySelectorAll('.nav-btn')[1]);
            }
        }
    }
};

// ============================================================
//  USER MANAGEMENT (Admin Panel)
// ============================================================

const AVATAR_OPTIONS = ['👑', '👤', '🌸', '💜', '🌟', '🎯', '🦋', '🔑', '💎', '🌺'];
const COLOR_OPTIONS = ['#7c3aed', '#db2777', '#059669', '#d97706', '#2563eb', '#dc2626', '#0891b2', '#7c3aed'];

window.renderUserManagement = function () {
    const container = document.getElementById('userManagementList');
    if (!container) return;

    const users = getUsers() || {};
    const userList = Object.values(users).sort((a, b) => {
        if (a.role === 'owner') return -1;
        if (b.role === 'owner') return 1;
        return a.name.localeCompare(b.name);
    });

    if (userList.length === 0) {
        container.innerHTML = '<p style="color:var(--text-muted); text-align:center;">Немає користувачів</p>';
        return;
    }

    container.innerHTML = userList.map(user => {
        const isCurrentUser = CURRENT_USER && user.id === CURRENT_USER.id;
        const canDelete = !isCurrentUser && !(user.role === 'owner' && userList.filter(u => u.role === 'owner').length <= 1);

        return `
        <div style="display:flex; align-items:center; gap:12px; padding:12px 16px;
            background:var(--bg-input); border:1px solid var(--border); border-radius:12px; margin-bottom:8px;">
            <div style="width:44px;height:44px;border-radius:50%;background:${user.color || '#7c3aed'};
                display:flex;align-items:center;justify-content:center;font-size:1.4rem;flex-shrink:0;">
                ${user.avatar || '👤'}
            </div>
            <div style="flex:1; min-width:0;">
                <div style="font-weight:700;color:var(--text-main);">${user.name}
                    ${isCurrentUser ? '<span style="font-size:0.7rem;color:var(--success);margin-left:6px;">● поточний</span>' : ''}
                </div>
                <div style="font-size:0.8rem;color:var(--text-muted);">${user.role === 'owner' ? '👑 Власник' : '👤 Менеджер'}
                    · PIN: ${'•'.repeat(user.pin.length)}</div>
            </div>
            <div style="display:flex;gap:6px;flex-shrink:0;">
                <button class="btn-sm btn-warning" onclick="openEditUserModal('${user.id}')" title="Редагувати">
                    <i class="fa-solid fa-edit"></i>
                </button>
                ${canDelete ? `<button class="btn-sm btn-danger" onclick="deleteUser('${user.id}')" title="Видалити">
                    <i class="fa-solid fa-trash"></i>
                </button>` : ''}
            </div>
        </div>`;
    }).join('');
};

window.openAddUserModal = function () {
    const modal = document.getElementById('userEditModal');
    if (!modal) return;
    document.getElementById('userModalTitle').textContent = 'Новий користувач';
    document.getElementById('userEditId').value = '';
    document.getElementById('userEditName').value = '';
    document.getElementById('userEditPin').value = '';
    document.getElementById('userEditConfirmPin').value = '';
    document.getElementById('userEditRole').value = 'manager';
    renderAvatarPicker('👤', '#7c3aed');
    modal.classList.add('active');
    modal.style.display = 'block';
};

window.openEditUserModal = function (userId) {
    const users = getUsers() || {};
    const user = users[userId];
    if (!user) return;
    const modal = document.getElementById('userEditModal');
    if (!modal) return;
    document.getElementById('userModalTitle').textContent = 'Редагувати користувача';
    document.getElementById('userEditId').value = userId;
    document.getElementById('userEditName').value = user.name;
    document.getElementById('userEditPin').value = user.pin;
    document.getElementById('userEditConfirmPin').value = user.pin;
    document.getElementById('userEditRole').value = user.role;
    renderAvatarPicker(user.avatar || '👤', user.color || '#7c3aed');
    modal.classList.add('active');
    modal.style.display = 'block';
};

window.renderAvatarPicker = function (selectedAvatar, selectedColor) {
    const avatarContainer = document.getElementById('avatarPicker');
    const colorContainer = document.getElementById('colorPicker');
    if (avatarContainer) {
        avatarContainer.innerHTML = AVATAR_OPTIONS.map(av => `
            <div onclick="selectAvatar('${av}')" id="avatar-opt-${av}" style="
                width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;
                font-size:1.3rem;cursor:pointer;border:2px solid ${av === selectedAvatar ? 'var(--primary)' : 'transparent'};
                background:var(--bg-input);transition:all 0.2s;">
                ${av}
            </div>
        `).join('');
    }
    if (colorContainer) {
        colorContainer.innerHTML = COLOR_OPTIONS.map(color => `
            <div onclick="selectUserColor('${color}')" id="color-opt-${color.replace('#','')}" style="
                width:28px;height:28px;border-radius:50%;background:${color};cursor:pointer;
                border:3px solid ${color === selectedColor ? '#fff' : 'transparent'};
                box-shadow:${color === selectedColor ? '0 0 0 2px var(--primary)' : 'none'};
                transition:all 0.2s;">
            </div>
        `).join('');
    }
    window._selectedAvatar = selectedAvatar;
    window._selectedColor = selectedColor;
};

window.selectAvatar = function (avatar) {
    document.querySelectorAll('[id^="avatar-opt-"]').forEach(el => el.style.border = '2px solid transparent');
    const el = document.getElementById(`avatar-opt-${avatar}`);
    if (el) el.style.border = '2px solid var(--primary)';
    window._selectedAvatar = avatar;
};

window.selectUserColor = function (color) {
    document.querySelectorAll('[id^="color-opt-"]').forEach(el => {
        el.style.border = '3px solid transparent';
        el.style.boxShadow = 'none';
    });
    const el = document.getElementById(`color-opt-${color.replace('#', '')}`);
    if (el) {
        el.style.border = '3px solid #fff';
        el.style.boxShadow = '0 0 0 2px var(--primary)';
    }
    window._selectedColor = color;
};

// ============================================================
//  MY PROFILE MODAL
// ============================================================

window.openMyProfileModal = function (event) {
    if (event) {
        // Prevent opening if clicked on exactly the underlying button (though event.stopPropagation on logout handles it)
        if (event.target.closest('button')) return;
    }
    
    if (!CURRENT_USER) return;
    const modal = document.getElementById('myProfileModal');
    if (!modal) return;
    
    document.getElementById('myProfileName').value = CURRENT_USER.name || '';
    document.getElementById('myProfileInfo').value = CURRENT_USER.info || '';
    document.getElementById('myProfilePin').value = CURRENT_USER.pin || '';
    document.getElementById('myProfileConfirmPin').value = CURRENT_USER.pin || '';
    
    renderMyProfileAvatarPicker(CURRENT_USER.avatar || '👤', CURRENT_USER.color || '#7c3aed');
    
    modal.classList.add('active');
    modal.style.display = 'block';
};

window.renderMyProfileAvatarPicker = function (selectedAvatar, selectedColor) {
    const avatarContainer = document.getElementById('myProfileAvatarPicker');
    const colorContainer = document.getElementById('myProfileColorPicker');
    if (avatarContainer) {
        avatarContainer.innerHTML = AVATAR_OPTIONS.map(av => `
            <div onclick="selectMyProfileAvatar('${av}')" id="myprof-avatar-opt-${av}" style="
                width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;
                font-size:1.3rem;cursor:pointer;border:2px solid ${av === selectedAvatar ? 'var(--primary)' : 'transparent'};
                background:var(--bg-input);transition:all 0.2s;">
                ${av}
            </div>
        `).join('');
    }
    if (colorContainer) {
        colorContainer.innerHTML = COLOR_OPTIONS.map(color => `
            <div onclick="selectMyProfileColor('${color}')" id="myprof-color-opt-${color.replace('#','')}" style="
                width:28px;height:28px;border-radius:50%;background:${color};cursor:pointer;
                border:3px solid ${color === selectedColor ? '#fff' : 'transparent'};
                box-shadow:${color === selectedColor ? '0 0 0 2px var(--primary)' : 'none'};
                transition:all 0.2s;">
            </div>
        `).join('');
    }
    window._myProfileSelectedAvatar = selectedAvatar;
    window._myProfileSelectedColor = selectedColor;
};

window.selectMyProfileAvatar = function (avatar) {
    document.querySelectorAll('[id^="myprof-avatar-opt-"]').forEach(el => el.style.border = '2px solid transparent');
    const el = document.getElementById(`myprof-avatar-opt-${avatar}`);
    if (el) el.style.border = '2px solid var(--primary)';
    window._myProfileSelectedAvatar = avatar;
};

window.selectMyProfileColor = function (color) {
    document.querySelectorAll('[id^="myprof-color-opt-"]').forEach(el => {
        el.style.border = '3px solid transparent';
        el.style.boxShadow = 'none';
    });
    const el = document.getElementById(`myprof-color-opt-${color.replace('#', '')}`);
    if (el) {
        el.style.border = '3px solid #fff';
        el.style.boxShadow = '0 0 0 2px var(--primary)';
    }
    window._myProfileSelectedColor = color;
};

window.saveMyProfile = function () {
    if (!CURRENT_USER) return;
    
    const name = document.getElementById('myProfileName').value.trim();
    const info = document.getElementById('myProfileInfo').value.trim();
    const pin = document.getElementById('myProfilePin').value.trim();
    const confirmPin = document.getElementById('myProfileConfirmPin').value.trim();

    if (!name) { showToast('Введіть своє ім\'я!', 'error'); return; }
    if (!pin || pin.length < 4) { showToast('PIN-код повинен бути мінімум 4 символи!', 'error'); return; }
    if (pin !== confirmPin) { showToast('PIN-коди не збігаються!', 'error'); return; }

    const users = getUsers() || {};
    let userId = CURRENT_USER.id || sessionStorage.getItem('crm_session_user');
    
    if (!userId || !users[userId]) {
        // Fallback for extreme legacy where key was simply the user's name
        const possibleKey = Object.keys(users).find(k => users[k] && users[k].name === CURRENT_USER.name);
        if (possibleKey) userId = possibleKey;
        else { showToast('Користувача не знайдено в базі!', 'error'); return; }
    }

    users[userId].name = name;
    users[userId].info = info;
    users[userId].pin = pin;
    users[userId].avatar = window._myProfileSelectedAvatar || '👤';
    users[userId].color = window._myProfileSelectedColor || '#7c3aed';

    saveUsers(users);
    
    // Update current session user
    CURRENT_USER = users[userId];
    updateUserBadge();
    
    // Optional: refresh admin panel if open
    if (typeof renderUserManagement === 'function') renderUserManagement();

    logAction('user_saved', `Оновлено власний профіль`);
    showToast(`✅ Профіль збережено!`, 'success');
    closeModal('myProfileModal');
};

window.saveUser = function () {
    const id = document.getElementById('userEditId').value;
    const name = document.getElementById('userEditName').value.trim();
    const pin = document.getElementById('userEditPin').value.trim();
    const confirmPin = document.getElementById('userEditConfirmPin').value.trim();
    const role = document.getElementById('userEditRole').value;

    if (!name) { showToast('Введіть ім\'я користувача!', 'error'); return; }
    if (!pin || pin.length < 4) { showToast('PIN-код повинен бути мінімум 4 символи!', 'error'); return; }
    if (pin !== confirmPin) { showToast('PIN-коди не збігаються!', 'error'); return; }

    const users = getUsers() || {};
    const userId = id || ('user_' + Date.now());

    const isNew = !id;
    const oldUser = users[userId];

    users[userId] = {
        id: userId,
        name,
        pin,
        role,
        avatar: window._selectedAvatar || '👤',
        color: window._selectedColor || '#7c3aed',
        createdAt: oldUser ? oldUser.createdAt : Date.now()
    };

    saveUsers(users);
    renderUserManagement();

    // Update current user badge if editing self
    if (CURRENT_USER && CURRENT_USER.id === userId) {
        CURRENT_USER = users[userId];
        sessionStorage.setItem('crm_session_user', userId);
        updateUserBadge();
    }

    logAction('user_saved', `${isNew ? 'Додано' : 'Оновлено'} користувача: ${name} (${role === 'owner' ? 'Власник' : 'Менеджер'})`);
    showToast(`✅ Користувача "${name}" збережено!`, 'success');
    closeModal('userEditModal');
};

window.deleteUser = function (userId) {
    const users = getUsers() || {};
    const user = users[userId];
    if (!user) return;

    // Safety checks
    if (CURRENT_USER && CURRENT_USER.id === userId) {
        showToast('❌ Не можна видалити поточного користувача!', 'error'); return;
    }
    const owners = Object.values(users).filter(u => u.role === 'owner');
    if (user.role === 'owner' && owners.length <= 1) {
        showToast('❌ Не можна видалити єдиного власника!', 'error'); return;
    }

    if (!confirm(`Видалити користувача "${user.name}"?`)) return;

    logAction('user_deleted', `Видалено користувача: ${user.name}`);
    delete users[userId];
    saveUsers(users);
    renderUserManagement();
    showToast(`Користувача "${user.name}" видалено.`, 'success');
};

// ============================================================
//  ACTIVITY LOG (Admin Panel)
// ============================================================

const ACTION_LABELS = {
    'login': { label: 'Вхід', icon: 'fa-sign-in-alt', color: '#6366f1' },
    'logout': { label: 'Вихід', icon: 'fa-right-from-bracket', color: '#64748b' },
    'order_created': { label: 'Замовлення', icon: 'fa-cart-plus', color: '#10b981' },
    'order_deleted': { label: 'Видалено замовлення', icon: 'fa-trash', color: '#ef4444' },
    'order_edited': { label: 'Редаговано замовлення', icon: 'fa-edit', color: '#f59e0b' },
    'stock_added': { label: 'Поповнення складу', icon: 'fa-boxes-stacked', color: '#3b82f6' },
    'perfume_saved': { label: 'Каталог: збережено', icon: 'fa-spray-can-sparkles', color: '#8b5cf6' },
    'perfume_deleted': { label: 'Каталог: видалено', icon: 'fa-spray-can-sparkles', color: '#ef4444' },
    'expense_added': { label: 'Витрату додано', icon: 'fa-money-bill-wave', color: '#f97316' },
    'expense_deleted': { label: 'Витрату видалено', icon: 'fa-money-bill-wave', color: '#ef4444' },
    'user_saved': { label: 'Користувач збережений', icon: 'fa-user-pen', color: '#06b6d4' },
    'user_deleted': { label: 'Користувач видалений', icon: 'fa-user-minus', color: '#ef4444' },
};

let LOG_FILTER_USER = 'all';
let LOG_FILTER_TYPE = 'all';

window.renderActivityLog = function () {
    const tbody = document.getElementById('activityLogTableBody');
    if (!tbody) return;

    let logs = getLogs();

    // Apply filters
    if (LOG_FILTER_USER !== 'all') logs = logs.filter(l => l.userId === LOG_FILTER_USER);
    if (LOG_FILTER_TYPE !== 'all') logs = logs.filter(l => l.actionType === LOG_FILTER_TYPE);

    // Show newest first
    logs = [...logs].reverse();

    if (logs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:20px;">Журнал порожній</td></tr>`;
        return;
    }

    tbody.innerHTML = logs.map(log => {
        const meta = ACTION_LABELS[log.actionType] || { label: log.actionType, icon: 'fa-circle-info', color: '#64748b' };
        const date = new Date(log.timestamp);
        const dateStr = date.toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit' });
        const timeStr = date.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
        return `
        <tr>
            <td style="white-space:nowrap; font-size:0.8rem;">
                <div style="font-weight:600;">${dateStr}</div>
                <div style="color:var(--text-muted);">${timeStr}</div>
            </td>
            <td>
                <div style="display:flex;align-items:center;gap:8px;">
                    <span style="font-size:1.1rem;">${log.userAvatar || '👤'}</span>
                    <div>
                        <div style="font-weight:600;font-size:0.88rem;">${log.userName || '—'}</div>
                        <div style="font-size:0.72rem;color:var(--text-muted);">${log.userRole === 'owner' ? 'Власник' : 'Менеджер'}</div>
                    </div>
                </div>
            </td>
            <td>
                <span style="display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:20px;
                    background:${meta.color}22;color:${meta.color};font-size:0.8rem;font-weight:600;white-space:nowrap;">
                    <i class="fa-solid ${meta.icon}" style="font-size:0.7rem;"></i>
                    ${meta.label}
                </span>
            </td>
            <td style="font-size:0.82rem;color:var(--text-muted);max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"
                title="${(log.details || '').replace(/"/g, '&quot;')}">
                ${log.details || '—'}
            </td>
        </tr>`;
    }).join('');

    // Populate log user filter
    populateLogFilters();
};

function populateLogFilters() {
    const userFilter = document.getElementById('logFilterUser');
    if (!userFilter) return;
    const users = getUsers() || {};
    const currentVal = userFilter.value;

    // Get unique users from logs
    const logs = getLogs();
    const seenUsers = {};
    logs.forEach(l => { if (l.userId && l.userName) seenUsers[l.userId] = l.userName; });

    userFilter.innerHTML = '<option value="all">Всі користувачі</option>' +
        Object.entries(seenUsers).map(([id, name]) =>
            `<option value="${id}" ${id === currentVal ? 'selected' : ''}>${name}</option>`
        ).join('');
}

window.setLogFilterUser = function (val) {
    LOG_FILTER_USER = val;
    renderActivityLog();
};

window.setLogFilterType = function (val) {
    LOG_FILTER_TYPE = val;
    renderActivityLog();
};

window.clearActivityLog = function () {
    if (!CURRENT_USER || CURRENT_USER.role !== 'owner') {
        showToast('❌ Тільки власник може очистити журнал!', 'error'); return;
    }
    if (!confirm('Очистити весь журнал дій? Це незворотна дія!')) return;
    saveLogs([]);
    renderActivityLog();
    showToast('Журнал очищено.', 'success');
};

// ============================================================
//  CSS ANIMATION FOR SHAKE (injected dynamically)
// ============================================================
(function injectAuthStyles() {
    const style = document.createElement('style');
    style.textContent = `
        @keyframes shake {
            0%, 100% { transform: translateX(0); }
            20% { transform: translateX(-8px); }
            40% { transform: translateX(8px); }
            60% { transform: translateX(-6px); }
            80% { transform: translateX(6px); }
        }
        @keyframes fadeOut {
            from { opacity: 1; }
            to { opacity: 0; }
        }
        @keyframes fadeIn {
            from { opacity: 0; transform: translateY(8px); }
            to { opacity: 1; transform: translateY(0); }
        }
        #loginPinBlock { animation: fadeIn 0.2s ease; }
    `;
    document.head.appendChild(style);
})();
