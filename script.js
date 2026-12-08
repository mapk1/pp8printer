document.addEventListener('DOMContentLoaded', () => {
    // --- UI Logic ---
    const menuBtn = document.getElementById('menu-btn');
    const closeBtn = document.getElementById('close-btn');
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('overlay');
    const toast = document.getElementById('toast');

    function toggleSidebar() {
        sidebar.classList.toggle('active');
        overlay.classList.toggle('active');
    }

    menuBtn.addEventListener('click', toggleSidebar);
    closeBtn.addEventListener('click', toggleSidebar);
    overlay.addEventListener('click', toggleSidebar);

    // Fungsi Toast Notification
    window.showToast = function(message) {
        toast.textContent = message;
        toast.classList.add('show');
        setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    };

    // --- Bluetooth Logic ---
    const connectBtn = document.getElementById('connect-btn');
    const printBtn = document.getElementById('print-btn');
    const statusText = document.getElementById('status-text');
    const statusDot = document.getElementById('status-dot');
    const printText = document.getElementById('print-text');

    let bluetoothDevice = null;
    let bluetoothCharacteristic = null;

    // Service & Characteristic UUID standar untuk Printer Thermal (Umumnya)
    const PRINTER_SERVICE_UUID = '000018f0-0000-1000-8000-00805f9b34fb';
    const PRINTER_CHARACTERISTIC_UUID = '00002af1-0000-1000-8000-00805f9b34fb';
    
    // Fallback UUID (banyak printer China menggunakan ini)
    const FALLBACK_SERVICE_UUID = 'e7810a71-73ae-499d-8c15-faa9aef0c3f2';
    const FALLBACK_CHAR_UUID = 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f';

    function updateUI(connected) {
        if (connected) {
            statusText.textContent = `Terhubung: ${bluetoothDevice.name || 'Printer'}`;
            statusDot.className = 'dot online';
            connectBtn.innerHTML = 'Putuskan Koneksi <i class="fas fa-bluetooth-b"></i>';
            connectBtn.style.background = '#ff4444'; // Merah saat terhubung
            printBtn.disabled = false;
        } else {
            statusText.textContent = 'Printer Terputus';
            statusDot.className = 'dot offline';
            connectBtn.innerHTML = 'Hubungkan Printer <i class="fas fa-bluetooth"></i>';
            connectBtn.style.background = 'var(--primary-gradient)';
            printBtn.disabled = true;
            bluetoothDevice = null;
            bluetoothCharacteristic = null;
        }
    }

    // Fungsi Connect
    connectBtn.addEventListener('click', async () => {
        if (bluetoothDevice && bluetoothDevice.gatt.connected) {
            // Disconnect
            bluetoothDevice.gatt.disconnect();
            updateUI(false);
            showToast('Koneksi diputuskan');
            return;
        }

        try {
            showToast('Mencari printer...');
            // Meminta perangkat Bluetooth
            bluetoothDevice = await navigator.bluetooth.requestDevice({
                acceptAllDevices: true, // Mengizinkan semua device (karena UUID printer bervariasi)
                optionalServices: [PRINTER_SERVICE_UUID, FALLBACK_SERVICE_UUID]
            });

            showToast('Menghubungkan ke GATT Server...');
            const server = await bluetoothDevice.gatt.connect();

            showToast('Mencari Layanan Printer...');
            let service;
            
            try {
                // Coba Service Utama
                service = await server.getPrimaryService(PRINTER_SERVICE_UUID);
                bluetoothCharacteristic = await service.getCharacteristic(PRINTER_CHARACTERISTIC_UUID);
            } catch (error) {
                console.log("Service utama gagal, mencoba fallback...", error);
                // Coba Fallback Service
                service = await server.getPrimaryService(FALLBACK_SERVICE_UUID);
                bluetoothCharacteristic = await service.getCharacteristic(FALLBACK_CHAR_UUID);
            }

            updateUI(true);
            showToast('Printer Berhasil Terhubung!');
            
            // Listener jika printer terputus tiba-tiba
            bluetoothDevice.addEventListener('gattserverdisconnected', () => {
                updateUI(false);
                showToast('Koneksi terputus!');
            });

        } catch (error) {
            console.error(error);
            showToast('Gagal: ' + error.message);
            updateUI(false);
        }
    });

    // Fungsi Cetak
    printBtn.addEventListener('click', async () => {
        if (!bluetoothCharacteristic) {
            showToast('Hubungkan printer terlebih dahulu!');
            return;
        }

        const textToPrint = printText.value.trim();
        if (!textToPrint) {
            showToast('Teks tidak boleh kosong!');
            return;
        }

        try {
            printBtn.innerHTML = 'Mencetak... <i class="fas fa-spinner fa-spin"></i>';
            printBtn.disabled = true;

            // Encode teks ke Uint8Array
            const encoder = new TextEncoder();
            
            // Perintah ESC/POS untuk inisialisasi dan tambahan enter di akhir
            const initCmd = new Uint8Array([0x1B, 0x40]); // ESC @ (Initialize)
            const textData = encoder.encode(textToPrint + '\n\n\n');
            
            // Menggabungkan perintah
            const data = new Uint8Array(initCmd.length + textData.length);
            data.set(initCmd);
            data.set(textData, initCmd.length);

            // Mengirim data (dipecah menjadi chunk kecil jika teks panjang)
            const CHUNK_SIZE = 20;
            for (let i = 0; i < data.length; i += CHUNK_SIZE) {
                const chunk = data.slice(i, i + CHUNK_SIZE);
                await bluetoothCharacteristic.writeValue(chunk);
                // Jeda sedikit antar chunk agar printer tidak overflow
                await new Promise(resolve => setTimeout(resolve, 50));
            }

            showToast('Cetak Berhasil!');
            
        } catch (error) {
            console.error(error);
            showToast('Gagal Mencetak: ' + error.message);
        } finally {
            printBtn.innerHTML = 'Cetak Sekarang <i class="fas fa-print"></i>';
            printBtn.disabled = false;
        }
    });
});