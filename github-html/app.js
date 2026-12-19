(function () {
  'use strict';

  var HISTORY_STORAGE_KEY = 'qr_scanner_pro_history_v1';
  var DEFAULT_QR_TEXT = '9842105573';

  var mode = 'upload';
  var previewUrl = null;
  var activeResult = null;
  var activeSource = null;
  var generatedQrUrl = null;
  var qrTimer = null;
  var history = loadStoredHistory();
  var historyOpen = false;

  var stream = null;
  var rafId = null;
  var scanCanvas = null;
  var lastScanRun = 0;
  var lastCameraScan = null;
  var facingMode = 'environment';
  var cameraActive = false;
  var cameraStarting = false;

  // DOM References
  var tabUpload = document.getElementById('tabUpload');
  var tabCamera = document.getElementById('tabCamera');
  var tabCreate = document.getElementById('tabCreate');
  var fileInput = document.getElementById('fileInput');
  var scannerBox = document.getElementById('scannerBox');
  var laserTrack = document.getElementById('laserTrack');

  var uploadPlaceholder = document.getElementById('uploadPlaceholder');
  var uploadTitle = document.getElementById('uploadTitle');
  var previewContainer = document.getElementById('previewContainer');
  var previewImg = document.getElementById('previewImg');

  var cameraVideo = document.getElementById('cameraVideo');
  var cameraPlaceholder = document.getElementById('cameraPlaceholder');
  var cameraTitle = document.getElementById('cameraTitle');

  var createPreviewContainer = document.getElementById('createPreviewContainer');
  var generatedQrCard = document.getElementById('generatedQrCard');
  var generatedQrImg = document.getElementById('generatedQrImg');
  var createEmptyState = document.getElementById('createEmptyState');

  var uploadControls = document.getElementById('uploadControls');
  var openGalleryBtn = document.getElementById('openGalleryBtn');
  var openGalleryLabel = document.getElementById('openGalleryLabel');

  var cameraControls = document.getElementById('cameraControls');
  var toggleCameraBtn = document.getElementById('toggleCameraBtn');
  var toggleCameraLabel = document.getElementById('toggleCameraLabel');
  var flipCameraBtn = document.getElementById('flipCameraBtn');

  var errorBox = document.getElementById('errorBox');
  var errorText = document.getElementById('errorText');

  var createPanel = document.getElementById('createPanel');
  var qrGeneratorInput = document.getElementById('qrGeneratorInput');
  var charCount = document.getElementById('charCount');
  var presetButtons = document.querySelectorAll('.preset-btn');
  var downloadQrBtn = document.getElementById('downloadQrBtn');
  var downloadQrLabel = document.getElementById('downloadQrLabel');
  var testScanBtn = document.getElementById('testScanBtn');

  var resultSection = document.getElementById('resultSection');
  var resultCard = document.getElementById('resultCard');
  var resultMeta = document.getElementById('resultMeta');
  var resultValue = document.getElementById('resultValue');
  var wifiDetails = document.getElementById('wifiDetails');
  var clearResultBtn = document.getElementById('clearResultBtn');
  var copyResultBtn = document.getElementById('copyResultBtn');
  var copyResultLabel = document.getElementById('copyResultLabel');
  var actionLinkBtn = document.getElementById('actionLinkBtn');
  var actionLinkLabel = document.getElementById('actionLinkLabel');

  var historyBlock = document.getElementById('historyBlock');
  var toggleHistoryBtn = document.getElementById('toggleHistoryBtn');
  var historyTitle = document.getElementById('historyTitle');
  var historyChevron = document.getElementById('historyChevron');
  var clearHistoryBtn = document.getElementById('clearHistoryBtn');
  var historyList = document.getElementById('historyList');

  function loadStoredHistory() {
    try {
      var raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveHistory(list) {
    history = list;
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function showError(msg) {
    if (!msg) {
      errorBox.classList.add('hidden');
      errorText.textContent = '';
      return;
    }
    errorText.textContent = msg;
    errorBox.classList.remove('hidden');
  }

  function copyText(text, onDone) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onDone).catch(function () {
        fallbackCopy(text, onDone);
      });
    } else {
      fallbackCopy(text, onDone);
    }
  }

  function fallbackCopy(text, onDone) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch (e) {
      // Ignore copy failure
    }
    document.body.removeChild(ta);
    if (onDone) onDone();
  }

  function parseWifiString(raw) {
    if (raw.toUpperCase().indexOf('WIFI:') !== 0) return null;
    var body = raw.slice(5);
    function extract(key) {
      var regex = new RegExp(key + ':([^;]*)', 'i');
      var m = body.match(regex);
      return m ? m[1].replace(/\\([\\;,:])/g, '$1') : '';
    }
    var ssid = extract('S');
    var password = extract('P');
    var security = extract('T') || 'Open';
    if (!ssid && !password) return null;
    return { ssid: ssid, password: password, security: security };
  }

  function classifyQRPayload(raw) {
    var trimmed = raw.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      var hostname = 'Web address';
      try {
        hostname = new URL(trimmed).hostname;
      } catch (e) {
        hostname = 'Web address';
      }
      return { kind: 'url', label: 'Web Link', detail: hostname, href: trimmed };
    }

    var wifi = parseWifiString(trimmed);
    if (wifi) {
      return {
        kind: 'wifi',
        label: 'Wi-Fi Network',
        detail: wifi.ssid || 'Wireless credentials',
        wifi: wifi
      };
    }

    if (/^\d+$/.test(trimmed)) {
      return {
        kind: 'number',
        label: 'Numeric Code',
        detail: trimmed.length + (trimmed.length === 1 ? ' digit' : ' digits')
      };
    }

    if (/^mailto:/i.test(trimmed) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      var address = trimmed.replace(/^mailto:/i, '').split('?')[0];
      return {
        kind: 'email',
        label: 'Email Address',
        detail: address,
        href: /^mailto:/i.test(trimmed) ? trimmed : 'mailto:' + trimmed
      };
    }

    if (/^tel:/i.test(trimmed) || /^\+?[\d\s\-()]{7,18}$/.test(trimmed)) {
      var cleanPhone = trimmed.replace(/^tel:/i, '').trim();
      return {
        kind: 'phone',
        label: 'Phone Number',
        detail: cleanPhone,
        href: 'tel:' + cleanPhone.replace(/\s+/g, '')
      };
    }

    return {
      kind: 'text',
      label: 'Text Code',
      detail: trimmed.length + (trimmed.length === 1 ? ' character' : ' characters')
    };
  }

  function decodeQRFromImage(img) {
    if (typeof window.jsQR !== 'function') {
      showError('QR scanner library failed to load. Check your internet connection and reload.');
      return null;
    }

    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    var maxDim = 1800;
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    if (!w || !h) return null;

    if (Math.max(w, h) > maxDim) {
      var scale = maxDim / Math.max(w, h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }

    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(img, 0, 0, w, h);
    var data = ctx.getImageData(0, 0, w, h);
    var code = window.jsQR(data.data, data.width, data.height, { inversionAttempts: 'attemptBoth' });
    if (code && code.data) return code.data;

    var nw = img.naturalWidth || img.width;
    var nh = img.naturalHeight || img.height;
    if (nw !== w || nh !== h) {
      canvas.width = nw;
      canvas.height = nh;
      ctx.drawImage(img, 0, 0, nw, nh);
      var nativeData = ctx.getImageData(0, 0, nw, nh);
      var nativeCode = window.jsQR(nativeData.data, nativeData.width, nativeData.height, {
        inversionAttempts: 'attemptBoth'
      });
      if (nativeCode && nativeCode.data) return nativeCode.data;
    }
    return null;
  }

  function decodeQRFromVideoFrame(video) {
    if (typeof window.jsQR !== 'function') return null;
    if (video.readyState < video.HAVE_CURRENT_DATA) return null;
    if (!video.videoWidth || !video.videoHeight) return null;

    if (!scanCanvas) {
      scanCanvas = document.createElement('canvas');
    }
    var ctx = scanCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    var maxScanWidth = 640;
    var scale = video.videoWidth > maxScanWidth ? maxScanWidth / video.videoWidth : 1;
    var tw = Math.round(video.videoWidth * scale);
    var th = Math.round(video.videoHeight * scale);

    if (scanCanvas.width !== tw || scanCanvas.height !== th) {
      scanCanvas.width = tw;
      scanCanvas.height = th;
    }

    ctx.drawImage(video, 0, 0, tw, th);
    var imageData = ctx.getImageData(0, 0, tw, th);
    var code = window.jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: 'attemptBoth'
    });
    return code && code.data ? code.data : null;
  }

  function generateQRPngDataUrl(text) {
    if (typeof window.qrcode !== 'function') return null;
    var payload = text.trim();
    if (!payload) return null;

    var qr = window.qrcode(0, 'H');
    qr.addData(payload);
    qr.make();

    var count = qr.getModuleCount();
    var margin = 4;
    var size = 600;
    var cell = size / (count + margin * 2);

    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#040406';

    for (var r = 0; r < count; r++) {
      for (var c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          ctx.fillRect(
            Math.floor((c + margin) * cell),
            Math.floor((r + margin) * cell),
            Math.ceil(cell),
            Math.ceil(cell)
          );
        }
      }
    }

    return canvas.toDataURL('image/png');
  }

  function scheduleQRGeneration() {
    if (mode !== 'create') return;
    if (qrTimer) clearTimeout(qrTimer);

    var val = qrGeneratorInput.value;
    charCount.textContent = val.length + ' chars';

    presetButtons.forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-preset') === val);
    });

    if (!val.trim()) {
      generatedQrUrl = null;
      generatedQrCard.classList.add('hidden');
      createEmptyState.classList.remove('hidden');
      downloadQrBtn.disabled = true;
      testScanBtn.disabled = true;
      return;
    }

    qrTimer = setTimeout(function () {
      try {
        var url = generateQRPngDataUrl(val);
        if (url) {
          generatedQrUrl = url;
          generatedQrImg.src = url;
          generatedQrCard.classList.remove('hidden');
          createEmptyState.classList.add('hidden');
          downloadQrBtn.disabled = false;
          testScanBtn.disabled = false;
        } else {
          showError('QR generator library failed to load. Check your internet connection.');
        }
      } catch (e) {
        generatedQrUrl = null;
        generatedQrCard.classList.add('hidden');
        createEmptyState.classList.remove('hidden');
        downloadQrBtn.disabled = true;
        testScanBtn.disabled = true;
      }
    }, 120);
  }

  function renderResult() {
    if (!activeResult) {
      resultCard.classList.add('hidden');
      renderHistory();
      return;
    }

    var info = classifyQRPayload(activeResult);
    var sourceLabel = activeSource === 'camera' ? 'Live Camera' : 'Uploaded Image';
    resultMeta.textContent = info.label + ' · ' + info.detail + (activeSource ? ' · ' + sourceLabel : '');
    resultValue.textContent = activeResult;

    wifiDetails.innerHTML = '';
    if (info.wifi) {
      wifiDetails.classList.remove('hidden');

      var ssidRow = document.createElement('div');
      ssidRow.className = 'wifi-row';
      var ssidLbl = document.createElement('span');
      ssidLbl.textContent = 'Network';
      var ssidVal = document.createElement('strong');
      ssidVal.textContent = info.wifi.ssid || 'Hidden';
      ssidRow.appendChild(ssidLbl);
      ssidRow.appendChild(ssidVal);
      wifiDetails.appendChild(ssidRow);

      var secRow = document.createElement('div');
      secRow.className = 'wifi-row';
      var secLbl = document.createElement('span');
      secLbl.textContent = 'Security';
      var secVal = document.createElement('strong');
      secVal.textContent = info.wifi.security;
      secRow.appendChild(secLbl);
      secRow.appendChild(secVal);
      wifiDetails.appendChild(secRow);

      if (info.wifi.password) {
        var passRow = document.createElement('div');
        passRow.className = 'wifi-row';
        var passLbl = document.createElement('span');
        passLbl.textContent = 'Password';
        var passBtn = document.createElement('button');
        passBtn.type = 'button';
        passBtn.className = 'wifi-copy-btn';
        passBtn.textContent = info.wifi.password;
        passBtn.addEventListener('click', function () {
          var original = info.wifi.password;
          copyText(original, function () {
            passBtn.textContent = 'Password Copied';
            setTimeout(function () {
              passBtn.textContent = original;
            }, 2000);
          });
        });
        passRow.appendChild(passLbl);
        passRow.appendChild(passBtn);
        wifiDetails.appendChild(passRow);
      }
    } else {
      wifiDetails.classList.add('hidden');
    }

    if (info.href) {
      actionLinkBtn.href = info.href;
      if (info.kind === 'url') {
        actionLinkBtn.target = '_blank';
        actionLinkBtn.rel = 'noopener noreferrer';
        actionLinkLabel.textContent = 'Open Link';
      } else if (info.kind === 'email') {
        actionLinkBtn.removeAttribute('target');
        actionLinkBtn.removeAttribute('rel');
        actionLinkLabel.textContent = 'Send Email';
      } else {
        actionLinkBtn.removeAttribute('target');
        actionLinkBtn.removeAttribute('rel');
        actionLinkLabel.textContent = 'Call Number';
      }
      actionLinkBtn.classList.remove('hidden');
    } else {
      actionLinkBtn.classList.add('hidden');
    }

    resultCard.classList.remove('hidden');
    renderHistory();
  }

  function renderHistory() {
    if (history.length === 0) {
      historyBlock.classList.add('hidden');
      return;
    }

    historyBlock.classList.remove('hidden');
    historyTitle.textContent = 'Recent Scans (' + history.length + ')';
    historyChevron.textContent = historyOpen ? '▴' : '▾';
    clearHistoryBtn.classList.toggle('hidden', !historyOpen);
    historyList.classList.toggle('hidden', !historyOpen);
    toggleHistoryBtn.setAttribute('aria-expanded', String(historyOpen));

    historyList.innerHTML = '';
    history.slice(0, 5).forEach(function (item) {
      var li = document.createElement('li');
      li.className = 'history-item';

      var selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'history-select-btn';
      selectBtn.addEventListener('click', function () {
        activeResult = item.data;
        activeSource = item.source;
        showError(null);
        renderResult();
      });

      var valSpan = document.createElement('span');
      valSpan.className = 'history-item-value' + (activeResult === item.data ? ' is-active' : '');
      valSpan.textContent = item.data;

      var metaSpan = document.createElement('span');
      metaSpan.className = 'history-item-meta';
      var t = new Date(item.scannedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      metaSpan.textContent = item.label + ' · ' + t;

      selectBtn.appendChild(valSpan);
      selectBtn.appendChild(metaSpan);

      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'history-copy-btn';
      copyBtn.textContent = 'Copy';
      copyBtn.addEventListener('click', function () {
        copyText(item.data, function () {
          copyBtn.textContent = 'OK';
          setTimeout(function () {
            copyBtn.textContent = 'Copy';
          }, 1600);
        });
      });

      li.appendChild(selectBtn);
      li.appendChild(copyBtn);
      historyList.appendChild(li);
    });
  }

  function recordScan(data, source) {
    var info = classifyQRPayload(data);
    activeResult = data;
    activeSource = source;
    showError(null);

    var filtered = history.filter(function (item) {
      return item.data !== data;
    });
    var entry = {
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      data: data,
      kind: info.kind,
      label: info.label,
      source: source,
      scannedAt: Date.now()
    };
    saveHistory([entry].concat(filtered).slice(0, 12));
    renderResult();
  }

  function updateUIForMode() {
    tabUpload.classList.toggle('active', mode === 'upload');
    tabCamera.classList.toggle('active', mode === 'camera');
    tabCreate.classList.toggle('active', mode === 'create');
    tabUpload.setAttribute('aria-selected', String(mode === 'upload'));
    tabCamera.setAttribute('aria-selected', String(mode === 'camera'));
    tabCreate.setAttribute('aria-selected', String(mode === 'create'));

    scannerBox.classList.toggle('is-clickable', mode === 'upload');
    laserTrack.classList.toggle('hidden', !(mode === 'upload' || (mode === 'camera' && cameraActive)));

    uploadPlaceholder.classList.toggle('hidden', !(mode === 'upload' && !previewUrl));
    previewContainer.classList.toggle('hidden', !(mode === 'upload' && previewUrl));
    uploadControls.classList.toggle('hidden', mode !== 'upload');
    openGalleryLabel.textContent = previewUrl ? 'Pick Another Image' : 'Open Gallery';

    cameraVideo.classList.toggle('hidden', !(mode === 'camera' && cameraActive));
    cameraVideo.classList.toggle('mirrored', facingMode === 'user');
    cameraPlaceholder.classList.toggle('hidden', !(mode === 'camera' && !cameraActive));
    cameraTitle.textContent = cameraStarting ? 'Starting camera...' : 'Camera Ready';
    cameraControls.classList.toggle('hidden', mode !== 'camera');

    if (cameraActive) {
      toggleCameraLabel.textContent = 'Stop Camera';
      toggleCameraBtn.className = 'btn btn-secondary';
    } else {
      toggleCameraLabel.textContent = cameraStarting ? 'Starting...' : 'Start Camera';
      toggleCameraBtn.className = 'btn btn-primary';
    }
    toggleCameraBtn.disabled = cameraStarting;

    createPreviewContainer.classList.toggle('hidden', mode !== 'create');
    createPanel.classList.toggle('hidden', mode !== 'create');
    resultSection.classList.toggle('hidden', mode === 'create');

    if (mode === 'create') {
      scheduleQRGeneration();
    } else {
      renderResult();
    }
  }

  function stopCamera() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (stream) {
      stream.getTracks().forEach(function (track) {
        track.stop();
      });
      stream = null;
    }
    cameraVideo.srcObject = null;
    cameraActive = false;
    cameraStarting = false;
    updateUIForMode();
  }

  function scanFrameLoop() {
    if (!stream) return;
    var now = performance.now();
    if (now - lastScanRun >= 180) {
      lastScanRun = now;
      var decoded = decodeQRFromVideoFrame(cameraVideo);
      if (decoded) {
        var wallNow = Date.now();
        var isBurst = lastCameraScan && lastCameraScan.value === decoded && wallNow - lastCameraScan.time < 2500;
        if (!isBurst) {
          lastCameraScan = { value: decoded, time: wallNow };
          recordScan(decoded, 'camera');
        }
      }
    }
    rafId = requestAnimationFrame(scanFrameLoop);
  }

  function startCamera(requestedFacing) {
    stopCamera();
    showError(null);
    cameraStarting = true;
    updateUIForMode();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      cameraStarting = false;
      updateUIForMode();
      showError('Live camera requires a secure HTTPS link. Open your GitHub Pages URL or use "Upload Image".');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: { ideal: requestedFacing || facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      })
      .catch(function (err) {
        if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
          throw err;
        }
        return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      })
      .then(function (mediaStream) {
        stream = mediaStream;
        cameraActive = true;
        cameraStarting = false;
        cameraVideo.srcObject = mediaStream;
        cameraVideo.play().catch(function () {
          cameraVideo.onloadedmetadata = function () {
            cameraVideo.play().catch(function () {});
          };
        });
        updateUIForMode();
        rafId = requestAnimationFrame(scanFrameLoop);
      })
      .catch(function (err) {
        stopCamera();
        var name = err && err.name ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          showError('Camera permission was blocked. Allow camera access in browser settings or use "Upload Image".');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          showError('No camera was detected on this device. Use "Upload Image" instead.');
        } else {
          showError('Could not start the camera stream. Close other camera apps or use "Upload Image".');
        }
      });
  }

  function handleImageFile(file) {
    if (!file || !file.type || file.type.indexOf('image/') !== 0) {
      showError('Please select a valid image file (PNG, JPG, WebP).');
      return;
    }

    showError(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    previewUrl = URL.createObjectURL(file);
    previewImg.src = previewUrl;
    updateUIForMode();

    var img = new Image();
    img.onload = function () {
      var decoded = decodeQRFromImage(img);
      if (decoded) {
        recordScan(decoded, 'upload');
      } else {
        activeResult = null;
        activeSource = null;
        renderResult();
        showError('No QR code detected in this image. Please try a clearer photo.');
      }
    };
    img.onerror = function () {
      showError('Unable to read this image file. Please try another photo.');
    };
    img.src = previewUrl;
  }

  function switchMode(nextMode) {
    showError(null);
    if (nextMode === 'upload') {
      stopCamera();
      mode = 'upload';
      updateUIForMode();
      fileInput.click();
      return;
    }
    if (nextMode === mode) return;
    mode = nextMode;
    if (nextMode === 'camera') {
      startCamera(facingMode);
    } else {
      stopCamera();
    }
    updateUIForMode();
  }

  // Event Listeners
  tabUpload.addEventListener('click', function () { switchMode('upload'); });
  tabCamera.addEventListener('click', function () { switchMode('camera'); });
  tabCreate.addEventListener('click', function () { switchMode('create'); });

  openGalleryBtn.addEventListener('click', function () { fileInput.click(); });
  scannerBox.addEventListener('click', function () {
    if (mode === 'upload') fileInput.click();
  });
  scannerBox.addEventListener('keydown', function (e) {
    if (mode === 'upload' && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      fileInput.click();
    }
  });

  scannerBox.addEventListener('dragover', function (e) {
    if (mode !== 'upload') return;
    e.preventDefault();
    scannerBox.classList.add('is-dragging');
    uploadTitle.textContent = 'Drop QR image here';
  });
  scannerBox.addEventListener('dragleave', function () {
    scannerBox.classList.remove('is-dragging');
    uploadTitle.textContent = 'Tap to Open Gallery';
  });
  scannerBox.addEventListener('drop', function (e) {
    if (mode !== 'upload') return;
    e.preventDefault();
    scannerBox.classList.remove('is-dragging');
    uploadTitle.textContent = 'Tap to Open Gallery';
    var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handleImageFile(file);
  });

  fileInput.addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    if (file) handleImageFile(file);
    e.target.value = '';
  });

  toggleCameraBtn.addEventListener('click', function () {
    if (cameraActive) {
      stopCamera();
    } else {
      startCamera(facingMode);
    }
  });

  flipCameraBtn.addEventListener('click', function () {
    facingMode = facingMode === 'environment' ? 'user' : 'environment';
    if (cameraActive || mode === 'camera') {
      startCamera(facingMode);
    } else {
      updateUIForMode();
    }
  });

  qrGeneratorInput.addEventListener('input', scheduleQRGeneration);

  presetButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      qrGeneratorInput.value = btn.getAttribute('data-preset') || DEFAULT_QR_TEXT;
      scheduleQRGeneration();
    });
  });

  downloadQrBtn.addEventListener('click', function () {
    if (!generatedQrUrl) return;
    fetch(generatedQrUrl)
      .then(function (res) { return res.blob(); })
      .then(function (blob) {
        var blobUrl = URL.createObjectURL(blob);
        var link = document.createElement('a');
        link.href = blobUrl;
        link.download = 'mr-waqas-qr-' + Date.now() + '.png';
        link.rel = 'noopener';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(function () { URL.revokeObjectURL(blobUrl); }, 1500);

        downloadQrLabel.textContent = 'Downloaded PNG';
        setTimeout(function () { downloadQrLabel.textContent = 'Download QR'; }, 2000);
      })
      .catch(function () {
        showError('Unable to download QR image. Long-press the QR code to save it.');
      });
  });

  testScanBtn.addEventListener('click', function () {
    if (!generatedQrUrl) return;
    fetch(generatedQrUrl)
      .then(function (res) { return res.blob(); })
      .then(function (blob) {
        var file = new File([blob], 'generated-test-qr.png', { type: blob.type || 'image/png' });
        stopCamera();
        mode = 'upload';
        updateUIForMode();
        handleImageFile(file);
      });
  });

  clearResultBtn.addEventListener('click', function () {
    activeResult = null;
    activeSource = null;
    renderResult();
  });

  copyResultBtn.addEventListener('click', function () {
    if (!activeResult) return;
    copyText(activeResult, function () {
      copyResultLabel.textContent = 'Copied';
      setTimeout(function () { copyResultLabel.textContent = 'Copy Result'; }, 2000);
    });
  });

  toggleHistoryBtn.addEventListener('click', function () {
    historyOpen = !historyOpen;
    renderHistory();
  });

  clearHistoryBtn.addEventListener('click', function () {
    saveHistory([]);
    historyOpen = false;
    renderHistory();
  });

  window.addEventListener('paste', function (e) {
    var items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (var i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image/') === 0) {
        var file = items[i].getAsFile();
        if (file) {
          if (mode !== 'upload') {
            stopCamera();
            mode = 'upload';
          }
          handleImageFile(file);
          break;
        }
      }
    }
  });

  window.addEventListener('beforeunload', function () {
    stopCamera();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  });

  // Initial render
  updateUIForMode();
})();
