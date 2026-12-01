const BEACON_PREFIX = 'LASU-';

export function bleSupported() {
  return typeof navigator !== 'undefined' && !!navigator.bluetooth;
}

export function beaconName(lectureCode) {
  return `${BEACON_PREFIX}${lectureCode}`;
}

export async function bluetoothAvailability() {
  if (!bleSupported()) {
    return { supported: false, available: false, message: 'This browser has no Web Bluetooth API.' };
  }
  try {
    const available = await navigator.bluetooth.getAvailability();
    return {
      supported: true,
      available,
      message: available
        ? 'Bluetooth is on. This page can scan, but it cannot advertise a beacon.'
        : 'Turn Bluetooth on. This page can scan, but it cannot advertise a beacon.',
    };
  } catch {
    return { supported: true, available: false, message: 'Bluetooth status is unavailable in this browser.' };
  }
}

// Must be called directly from a click or submit handler, before any await.
export function startProximity(lectureCode) {
  if (!navigator.bluetooth?.requestDevice) {
    return Promise.reject(bleError('Bluetooth is not available in this browser.', 'ble-unsupported'));
  }
  const name = beaconName(lectureCode);
  let request;
  try {
    request = navigator.bluetooth.requestDevice({
      filters: [{ name }, { namePrefix: name }],
      optionalServices: ['battery_service'],
    });
  } catch (error) {
    return Promise.reject(error);
  }
  return request.then((device) => {
    const found = device.name || '';
    if (found !== name && !found.endsWith(lectureCode)) {
      throw bleError('That Bluetooth device is not this class beacon.', 'ble-mismatch');
    }
    return { verified: true, deviceName: found, deviceId: device.id || found };
  });
}

export function proximityError(error) {
  if (!error) return 'Bluetooth proximity could not be confirmed.';
  if (error.name === 'NotFoundError') {
    return 'Bluetooth check was cancelled. Stay in range of the class beacon and try again.';
  }
  if (error.code === 'ble-unsupported') return error.message;
  if (error.code === 'ble-mismatch') return error.message;
  return error.message || 'Bluetooth proximity could not be confirmed.';
}

function bleError(message, code) {
  const error = new Error(message);
  error.code = code;
  return error;
}
