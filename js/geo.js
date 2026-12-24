// js/geo.js — геолокация пользователя
const GEO_TEXT = {
  1: 'Вы не разрешили доступ к местоположению',
  2: 'Не удалось определить место — проверьте GPS или Wi-Fi',
  3: 'Место определялось слишком долго — попробуйте еще раз'
};

export function getPosition() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Браузер не умеет определять место'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(toPlace(pos)),
      (error) => reject(
        new Error(GEO_TEXT[error.code] || error.message)
      ),
      {
        timeout: 10000,
        maximumAge: 10 * 60 * 1000
      }
    );
  });
}

function toPlace(pos) {
  return {
    lat: Number(pos.coords.latitude.toFixed(2)),
    lon: Number(pos.coords.longitude.toFixed(2)),
    accuracy: Math.round(pos.coords.accuracy)
  };
}