document.addEventListener('DOMContentLoaded', () => {
    
    // --- UI Elements ---
    const valVoltage = document.getElementById('val-voltage');
    const valCurrent = document.getElementById('val-current');
    const valPower = document.getElementById('val-power');
    const valGps = document.getElementById('val-gps');
    
    const statusCircle = document.getElementById('status-circle');
    const statusText = document.getElementById('status-text');
    const statusIconInner = document.getElementById('status-icon-inner');
    const radarPulse = document.getElementById('radar-pulse');
    
    const voltageCard = document.getElementById('voltage-card');
    const voltIconNormal = document.getElementById('voltage-icon-normal');
    const voltIconWarning = document.getElementById('voltage-icon-warning');
    
    const simulateBtn = document.getElementById('simulate-breach-btn');
    const fenceModeBtn = document.getElementById('fence-mode-btn');
    const downloadBtn = document.getElementById('download-btn');
    const logoutBtn = document.getElementById('logout-btn');
    const alertPopup = document.getElementById('alert-popup'); // Keep for generic alerts
    const alertText = document.getElementById('alert-text');
    
    // Auth Check
    const userRole = sessionStorage.getItem('fenceAuthRole') || 'user'; // Default to user if direct access
    
    if (userRole !== 'admin') {
        // Hide admin controls for non-admin users
        if(refreshBtn) refreshBtn.style.display = 'none';
        if(downloadBtn) downloadBtn.style.display = 'none';
        if(simulateBtn) simulateBtn.style.display = 'none';
        if(fenceModeBtn) fenceModeBtn.style.display = 'none';
    }
    
    // Alert Modal Elements
    const voltAlertModal = document.getElementById('voltage-alert-modal');
    const alertVoltageVal = document.getElementById('alert-voltage-val');
    const btnAckAlert = document.getElementById('btn-ack-alert');
    const btnCloseAlert = document.getElementById('btn-close-alert');
    const alarmSound = document.getElementById('alarm-sound');
    
    // Alert values
    const alertGpsVal = document.getElementById('alert-gps-val');
    
    // --- State Variables ---
    let isBreach = false;
    let modalActive = false;
    let alertAcknowledged = false;
    let baseVoltage = 0.00;
    let baseCurrent = 0.00;
    const VOLT_MAX = 20;
    const API_BASE_URL = 'http://localhost:5000/api'; // Adjust to your backend URL
    
    // Chart Data Arrays
    const maxDataPoints = 20;
    const labels = Array.from({length: maxDataPoints}, (_, i) => '');
    const voltageData = Array.from({length: maxDataPoints}, () => 0);
    const currentData = Array.from({length: maxDataPoints}, () => 0);

    // --- Chart.js Initialization ---
    Chart.defaults.color = 'rgba(159, 179, 200, 0.6)'; // Secondary Text color
    Chart.defaults.font.family = "'JetBrains Mono', monospace";

    const commonOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: 'rgba(15, 31, 56, 0.9)',
                titleColor: '#00aaff',
                bodyColor: '#fff',
                borderColor: 'rgba(0, 170, 255, 0.3)',
                borderWidth: 1
            }
        },
        scales: {
            x: {
                display: false,
            },
            y: {
                grid: { 
                    color: 'rgba(255, 255, 255, 0.03)',
                    drawBorder: false
                },
                border: { dash: [5, 5] },
                ticks: { padding: 10 }
            }
        },
        elements: {
            line: { 
                tension: 0.4, // Smooth curves
                borderWidth: 2
            },
            point: { 
                radius: 0, 
                hitRadius: 10, 
                hoverRadius: 5,
                backgroundColor: '#00d4ff'
            }
        },
        animation: {
            duration: 1500,
            easing: 'easeOutQuart'
        }
    };

    // --- Initialize Charts ---
    
    // Voltage Chart (Electric Blue)
    const ctxVolt = document.getElementById('voltageChart').getContext('2d');
    const gradVolt = ctxVolt.createLinearGradient(0, 0, 0, 400);
    gradVolt.addColorStop(0, 'rgba(0, 170, 255, 0.3)'); 
    gradVolt.addColorStop(1, 'rgba(0, 170, 255, 0.0)');

    const voltageChart = new Chart(ctxVolt, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Voltage (V)',
                data: [...voltageData], // Initial data clone
                borderColor: '#00aaff',
                backgroundColor: gradVolt,
                fill: true
            }]
        },
        options: {
            ...commonOptions,
            scales: { ...commonOptions.scales, y: { ...commonOptions.scales.y, min: 10, max: 25 } }
        }
    });

    // Current Chart (Secondary Accent)
    const ctxCurr = document.getElementById('currentChart').getContext('2d');
    const gradCurr = ctxCurr.createLinearGradient(0, 0, 0, 400);
    gradCurr.addColorStop(0, 'rgba(30, 144, 255, 0.3)');
    gradCurr.addColorStop(1, 'rgba(30, 144, 255, 0.0)');

    const currentChart = new Chart(ctxCurr, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Current (A)',
                data: [...currentData],
                borderColor: '#1e90ff',
                backgroundColor: gradCurr,
                fill: true
            }]
        },
        options: {
            ...commonOptions,
            scales: { ...commonOptions.scales, y: { ...commonOptions.scales.y, min: 0, max: 3 } }
        }
    });

    // Disable intro animation for real-time streaming after load
    setTimeout(() => {
        voltageChart.options.animation = false;
        currentChart.options.animation = false;
    }, 1500);


    // --- Data Update Logic ---
    function triggerPulse(element) {
        // Remove and re-add class to trigger CSS animation
        element.classList.remove('val-pulse');
        void element.offsetWidth; // trigger reflow
        element.classList.add('val-pulse');
    }

    async function updateData() {
        try {
            const response = await fetch(`${API_BASE_URL}/data`);
            if (!response.ok) throw new Error('Network response was not ok');
            
            const data = await response.json();
            
            // Assume data format: { voltage, current, lat, lng }
            baseVoltage = data.voltage || 0;
            baseCurrent = data.current || 0;
            const power = baseVoltage * baseCurrent;
            const lat = data.lat || 13.009367;
            const lng = data.lng || 80.003729;

            // Update Text
            valVoltage.textContent = baseVoltage.toFixed(2);
            valCurrent.textContent = baseCurrent.toFixed(2);
            valPower.textContent = power.toFixed(2);

            // Update GPS if changed
            if (lat !== currentLat || lng !== currentLng) {
                updateLocationDisplay(lat, lng);
            }

            // Pulse Animation on data change
            triggerPulse(valVoltage);
            triggerPulse(valCurrent);
            triggerPulse(valPower);

            // Check Voltage Threshold
            if (baseVoltage > VOLT_MAX) {
                if (!alertAcknowledged && !modalActive) {
                    triggerVoltageAlert();
                }
            } else {
                if (alertAcknowledged) {
                    alertAcknowledged = false;
                }
            }

            // Update Charts
            voltageData.push(baseVoltage);
            voltageData.shift();
            voltageChart.update();

            currentData.push(baseCurrent);
            currentData.shift();
            currentChart.update();

        } catch (error) {
            console.error('Error fetching data:', error);
            // Optionally show status as DISCONNECTED
            statusText.textContent = 'CONNECTING...';
            statusCircle.className = 'status-circle';
        }
    }

    // Update internal
    const dataInterval = setInterval(updateData, 1000);

    // --- GPS & Map Initialization ---
    const locationData = {
        lat: 13.009367,
        lng: 80.003729
    };
    
    currentLat = locationData.lat; // Used for existing logic
    currentLng = locationData.lng; // Used for existing logic

    // Initialize Leaflet Map
    const map = L.map('map').setView([locationData.lat, locationData.lng], 15);
    
    // Add OpenStreetMap tiles
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a> contributors',
        maxZoom: 19
    }).addTo(map);

    // Default Blue Icon
    const defaultIcon = L.icon({
        iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png',
        shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
        iconSize: [25, 41],
        iconAnchor: [12, 41],
        popupAnchor: [1, -34],
        shadowSize: [41, 41]
    });

    // Red Alert Icon
    const alertIcon = L.icon({
        iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
        shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
        iconSize: [25, 41],
        iconAnchor: [12, 41],
        popupAnchor: [1, -34],
        shadowSize: [41, 41]
    });

    // Add Marker
    let fenceMarker = L.marker([locationData.lat, locationData.lng], {icon: defaultIcon}).addTo(map);
    fenceMarker.bindPopup(`<b>Electric Fence Location</b><br>Lat: ${locationData.lat}<br>Lng: ${locationData.lng}`);

    // Function to update coordinates across the UI
    function updateLocationDisplay(lat, lng) {
        currentLat = lat;
        currentLng = lng;
        
        // Update Marker Position and Popup
        fenceMarker.setLatLng([lat, lng]);
        fenceMarker.setPopupContent(`<b>Electric Fence Location</b><br>Lat: ${lat}<br>Lng: ${lng}`);

        // Update UI Texts
        valGps.innerHTML = `LAT: ${lat.toFixed(4)}<br>LNG: ${lng.toFixed(4)}`;
        triggerPulse(valGps);
        
        const coordsDisplay = document.getElementById('coords-display');
        if(coordsDisplay) {
             coordsDisplay.innerHTML = `LAT: ${lat.toFixed(6)}<br>LNG: ${lng.toFixed(6)}`;
        }
    }

    // Initial call
    setTimeout(() => {
        updateLocationDisplay(locationData.lat, locationData.lng);
        // Map needs a resize event sometimes when initialized in hidden/dynamic containers
        map.invalidateSize();
    }, 1000);

    // --- Interaction Handlers ---

    function showAlert(msg, isSuccess = false) {
        alertText.textContent = msg;
        alertPopup.className = `alert-popup show ${isSuccess ? 'success' : ''}`;
        
        setTimeout(() => {
            alertPopup.classList.remove('show');
        }, 3000);
    }

    // Ripple effect helper
    function applyRipple(e, btn) {
        const rect = btn.getBoundingClientRect();
        const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
        const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
        
        const ripple = document.createElement('span');
        ripple.classList.add('ripple');
        ripple.style.left = `${x}px`;
        ripple.style.top = `${y}px`;
        ripple.style.width = ripple.style.height = `${Math.max(rect.width, rect.height)}px`;
        ripple.style.transform = 'translate(-50%, -50%) scale(0)';
        
        btn.appendChild(ripple);
        setTimeout(() => ripple.remove(), 600);
    }
    
    // Alert Handlers
    function triggerVoltageAlert() {
        modalActive = true;
        
        // Show Modal
        voltAlertModal.classList.add('active');
        alertVoltageVal.textContent = baseVoltage.toFixed(2) + ' V';
        alertGpsVal.innerHTML = `Latitude: ${currentLat}<br>Longitude: ${currentLng}`;
        
        // Play Sound
        alarmSound.currentTime = 0;
        alarmSound.play().catch(e => console.log('Audio play prevented by browser policy:', e));
        
        // Update UI State
        statusCircle.className = 'status-circle breach';
        statusText.className = 'status-text breach';
        statusText.textContent = 'BREACH DETECTED';
        statusIconInner.style.color = '#ff4444';
        
        // Voltage Card Red styling
        voltageCard.style.borderColor = '#ff4444';
        voltageCard.style.boxShadow = '0 0 15px rgba(255, 68, 68, 0.4)';
        valVoltage.style.color = '#ff4444';
        voltIconNormal.style.display = 'none';
        voltIconWarning.style.display = 'inline-block';
        
        // Temporarily change chart line
        voltageChart.data.datasets[0].borderColor = '#ff4444';
        voltageChart.update();

        // Update Map on Alert
        fenceMarker.setIcon(alertIcon);
        map.flyTo([currentLat, currentLng], 17, {
            animate: true,
            duration: 1.5
        });
    }
    
    function closeVoltageAlert(e) {
        if(e) applyRipple(e, e.target);
        
        modalActive = false;
        alertAcknowledged = true;
        voltAlertModal.classList.remove('active');
        alarmSound.pause();
        alarmSound.currentTime = 0;
        
        // Reset UI if not globally breached via simulate button
        if (!isBreach) {
            statusCircle.className = 'status-circle active';
            statusText.className = 'status-text active';
            statusText.textContent = 'ACTIVE';
            statusIconInner.style.color = 'var(--bg-color)';
            
            // Normalize Voltage Card styling
            voltageCard.style.borderColor = '';
            voltageCard.style.boxShadow = '';
            valVoltage.style.color = '';
            voltIconNormal.style.display = 'inline-block';
            voltIconWarning.style.display = 'none';
            
            // Restore chart line
            voltageChart.data.datasets[0].borderColor = '#00aaff';
            voltageChart.update();

            // Restore Map
            fenceMarker.setIcon(defaultIcon);
            map.flyTo([currentLat, currentLng], 15, {
                animate: true,
                duration: 1.5
            });
        }
    }
    
    btnCloseAlert.addEventListener('click', closeVoltageAlert);

    if(fenceModeBtn) {
        let isFenceOn = true;
        fenceModeBtn.addEventListener('click', (e) => {
            applyRipple(e, fenceModeBtn);
            isFenceOn = !isFenceOn;
            
            if (isFenceOn) {
                fenceModeBtn.innerHTML = '<i class="fas fa-power-off"></i> Fence Mode: ON';
                fenceModeBtn.style.borderColor = 'rgba(0, 170, 255, 0.5)';
                fenceModeBtn.style.color = '#fff';
                showAlert('Fence Mode: ACTIVATED', true);
            } else {
                fenceModeBtn.innerHTML = '<i class="fas fa-power-off"></i> Fence Mode: OFF';
                fenceModeBtn.style.borderColor = '#ff4444';
                fenceModeBtn.style.color = '#ff4444';
                showAlert('Fence Mode: DEACTIVATED');
            }
        });
    }

    if(simulateBtn) {
        simulateBtn.style.display = 'none'; // Hide simulation button as requested
    }

    if(refreshBtn) {
        refreshBtn.addEventListener('click', (e) => {
            applyRipple(e, refreshBtn);
            updateData();
            const icon = refreshBtn.querySelector('i');
            icon.style.transition = 'transform 0.5s ease';
            icon.style.transform = `rotate(360deg)`;
            setTimeout(() => {
                icon.style.transition = 'none';
                icon.style.transform = 'rotate(0deg)';
            }, 500);
        });
    }

    if(downloadBtn) {
        downloadBtn.addEventListener('click', (e) => {
            applyRipple(e, downloadBtn);
            // Simulate CSV Download
            const csvContent = "data:text/csv;charset=utf-8,Timestamp,Voltage,Current,Power\n" 
                + new Date().toISOString() + "," + valVoltage.textContent + "," + valCurrent.textContent + "," + valPower.textContent;
            
            const encodedUri = encodeURI(csvContent);
            const link = document.createElement("a");
            link.setAttribute("href", encodedUri);
            link.setAttribute("download", "fence_log_" + new Date().getTime() + ".csv");
            document.body.appendChild(link); // Required for FF
            link.click();
            document.body.removeChild(link);
            
            showAlert('Data log downloaded successfully.', true);
        });
    }

    logoutBtn.addEventListener('click', (e) => {
        applyRipple(e, logoutBtn);
        document.body.style.transition = 'opacity 0.4s ease';
        document.body.style.opacity = '0';
        sessionStorage.removeItem('fenceAuthRole');
        setTimeout(() => {
            window.location.href = 'login.html';
        }, 400);
    });
});