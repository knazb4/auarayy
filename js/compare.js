// Экран «Сравнить» — загружается по требованию
import { CITIES, describe } from './data.js';
import { getWeather } from './api.js';
import { el, show, message, retryButton } from './ui.js';

// ===== Сравнение погоды в городах =====
async function showCompare() {
  const myHash = location.hash;

  show('Сравнить города', message('Загружаем 8 городов…', 'loading'));

  try {
    // Получаем погоду сразу во всех городах
    const all = await Promise.all(
      CITIES.map((c) => getWeather(c))
    );

    // Проверяем, не перешёл ли пользователь на другой экран
    if (location.hash !== myHash) {
      return;
    }

    // Объединяем города и данные погоды
    const rows = CITIES.map((c, i) => ({
      city: c,
      now: all[i].current
    }));

    // Сортируем от самой высокой температуры к самой низкой
    rows.sort(
      (a, b) => b.now.temperature_2m - a.now.temperature_2m
    );

    // Создаём таблицу
    const table = el('table', 'compare');

    for (const row of rows) {
      const tr = el('tr');

      tr.append(
        el('td', '', row.city.name),
        el('td', '', `${Math.round(row.now.temperature_2m)}°C`),
        el('td', '', describe(row.now.weather_code))
      );

      table.append(tr);
    }

    console.log(`теплее всего: ${rows[0].city.name}`);

    show('Сравнить города', table);

  } catch (error) {
    show(
      'Сравнить города',
      message(`Не удалось загрузить погоду: ${error.message}`, 'error'),
      retryButton()
    );
  }
}