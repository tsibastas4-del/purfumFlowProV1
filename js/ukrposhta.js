// ==========================================
//  UKRPOSHTA — API Integration
// ==========================================

const UKR_API_URL = 'https://www.ukrposhta.ua/status-tracking/0.0.1/statuses';

window.getUkrApiKey = function () {
    return localStorage.getItem('ukr_api_key') || '';
}

window.saveUkrSettings = function () {
    const key = document.getElementById('ukrApiKeyInput').value.trim();
    const userToken = document.getElementById('ukrUserTokenInput').value.trim();
    const senderUuid = document.getElementById('ukrSenderUuidInput').value.trim();
    
    localStorage.setItem('ukr_api_key', key);
    localStorage.setItem('ukr_user_token', userToken);
    localStorage.setItem('ukr_sender_uuid', senderUuid);
    
    if (key || userToken || senderUuid) showToast("Налаштування Укрпошти збережено", "success");
};

window.loadUkrSettings = function () {
    const input = document.getElementById('ukrApiKeyInput');
    if (input) input.value = localStorage.getItem('ukr_api_key') || '';
    
    const tokenInput = document.getElementById('ukrUserTokenInput');
    if (tokenInput) tokenInput.value = localStorage.getItem('ukr_user_token') || '';

    const senderInput = document.getElementById('ukrSenderUuidInput');
    if (senderInput) senderInput.value = localStorage.getItem('ukr_sender_uuid') || '';
};

// --- TTN TRACKING ---
window.trackUkrStatus = async function (ttnNumber) {
    if (!ttnNumber) return null;
    const apiKey = window.getUkrApiKey();
    if (!apiKey) return null;

    try {
        // Example: https://www.ukrposhta.ua/status-tracking/0.0.1/statuses?barcode=0500123456789
        const response = await fetch(`${UKR_API_URL}?barcode=${ttnNumber}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Accept': 'application/json'
            }
        });

        if (!response.ok) {
            console.error('Ukrposhta API Error:', response.status);
            return null;
        }

        const data = await response.json();
        // Ukrposhta usually returns the latest status or a list of statuses.
        // Assuming data is the status object or has a 'status' field.
        // Structure is usually: { barcode, status, eventName, date, ... }
        
        if (data) {
            let statusText = data.eventName || 'Невідомо';
            let statusClass = 'np-status-default'; // Reuse CSS classes for consistency

            // Simplified mapping of Ukrposhta event types
            // Common events: "ACCEPTED", "TRANSIT", "ARRIVED", "DELIVERED", "RETURNED"
            const event = data.status || '';
            
            if (event.includes('TRANSIT') || event.includes('DEPARTED')) {
                statusClass = 'np-status-transit';
            } else if (event.includes('ARRIVED') || event.includes('DELIVERED')) {
                statusClass = 'np-status-delivered';
            } else if (event.includes('RETURNED') || event.includes('REFUSED')) {
                statusClass = 'np-status-refused';
            }

            return {
                statusText: statusText,
                statusClass: statusClass,
                expectedDate: null, // Ukrposhta API might not provide this as clearly
                statusCode: event
            };
        }
    } catch (e) {
        console.error('Ukrposhta Fetch Error:', e);
    }
    return null;
};
