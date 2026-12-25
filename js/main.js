console.log('main.js подключен — это модуль');
import { getWeather, searchPlaces, getForecast } from './api.js';
import { CITIES, describe } from './data.js';
import { loadFavorites, saveFavorites, isFavorite } from './storage.js';
import { saveLastPlace, loadLastPlace } from './storage.js';
import { el, show, message, retryButton } from './ui.js';
import { toDays, forecastList, warmestDay, dayName } from './days.js';
import { getPosition, nearest, permissionState, watchPlace } from './geo.js';

// ===== Элементы =====
const nav = document.querySelector('#nav');
const view = document.querySelector('#view');

// Подсветить пункт меню: data-page у ссылки совпадает с экраном
function setActive(page) {
  let current = page;

  if (page === 'city') {
    current = 'cities';
  }

  if (page === 'place') {
    current = 'search';
  }

  for (const a of nav.querySelectorAll('a')) {
    a.classList.toggle('is-active', a.dataset.page === current);
  }
}

window.addEventListener('hashchange', () => {
  const route = parseHash();
  console.log(`адрес: ${location.hash}, экран: ${route.page}`);
});

// ===== Экраны: пока простые =====
function showHome() {
  show('Ауа райы', message('Добро пожаловать!'));
}

 // ===== О проекте: ссылки на экраны =====
const TOUR = [
  ['Погода в Астане', '#/city/astana'],
  ['Астана на 7 дней', '#/city/astana/week'],
  ['Погода рядом со мной', '#/here'],
  ['Избранное', '#/favorites']
];

function showAbout() {
  const site = location.origin + location.pathname;
  const list = el('ul', 'tour');

  for (const [name, hash] of TOUR) {
    const link = el('a', 'city-link', name);
    link.href = hash;

    const li = el('li');
    li.append(link, el('code', 'tour-url', site + hash));
    list.append(li);
  }

  console.log(`ссылок на экраны: ${TOUR.length}, сайт: ${site}`);

  show(
    'О проекте',
    message('Погода в городах Казахстана и мира: сейчас, на 7 дней и рядом с вами. Данные — Open-Meteo.com.'),
    list
  );
}

function showNotFound() {
  show(
    'Страница не найдена',
    message('Такого адреса нет.', 'error')
  );
}

// ===== Роутер: адрес → экран =====
const ROUTES = {
  home: showHome,
  about: showAbout,
  here: showHere,
};

// ===== Список городов: ссылки на #/city/slug =====
function showCities() {
  const list = el('ul', 'city-list');

  for (const city of CITIES) {
    const link = el('a', 'city-link', city.name);
    link.href = `#/city/${city.slug}`;

    const li = el('li');
    li.append(link);
    list.append(li);
  }

  show('Города', list);
}

ROUTES.cities = showCities;

// ===== Карточка погоды =====
function weatherCard(data) {
  const now = data.current;
  const units = data.current_units;

  const card = el('div', 'weather-card');

  card.append(
    el(
      'div',
      'weather-temperature',
      `${Math.round(now.temperature_2m)}${units.temperature_2m}`
    ),
    el(
      'div',
      'weather-description',
      describe(now.weather_code)
    ),
    el(
      'div',
      'weather-wind',
      `Ветер: ${now.wind_speed_10m} ${units.wind_speed_10m}`
    ),
    el(
      'div',
      'weather-humidity',
      `Влажность: ${now.relative_humidity_2m} ${units.relative_humidity_2m}`
    ),
    el(
      'div',
      'weather-time',
      `Время: ${now.time}`
    )
  );

  return card;
}

ROUTES.city = showCity;

// ===== Главная: последний открытый город =====
window.addEventListener('hashchange', () => {
  const route = parseHash();

  const known = CITIES.some((c) => c.slug === route.param);

  if (route.page === 'city' && known) {
    localStorage.setItem('lastCity', route.param);
  }
});

function showLastCity() {
  const slug = localStorage.getItem('lastCity') || 'almaty';

  console.log(`главная: ${slug}`);

  showCity(slug);
}

ROUTES.home = showLastCity;

// ===== Маршрут из адреса =====
function parseHash() {
  const parts = location.hash.slice(2).split('/');
  return {
    page: parts[0] || 'home',
    param: parts[1] || '',
    params: parts.slice(1),
  };
}

// ===== Роутер =====
function router() {
  const route = parseHash();
  const screen = ROUTES[route.page];

  const titles = {
    home: 'Главная',
    about: 'О проекте',
    here: 'Рядом со мной',
    cities: 'Города',
    city: 'Погода в городе',
    search: 'Поиск места',
    place: 'Погода в месте',
    compare: 'Сравнить',
    favorites: 'Избранное'
  };

  const title = screen === undefined
    ? 'Страница не найдена'
    : titles[route.page] || 'Погода';

  document.title = `${title} — Auara`;

  if (screen === undefined) {
    showNotFound();
  } else {
    screen(...route.params);
  }

  setActive(route.page);
}

window.addEventListener('hashchange', router);

// ===== Экран города =====
async function showCity(slug) {
  const city = CITIES.find((c) => c.slug === slug);

  if (city === undefined) {
    showNotFound();
    return;
  }

  const top = tabs(`#/city/${city.slug}`, 'now', city);
  const myHash = location.hash;

  show(city.name, top, message('Загружаем погоду…', 'loading'));

  try {
    const data = await getWeather(city);

    if (location.hash !== myHash) {
      return;
    }

    show(city.name, top, weatherCard(data));
  } catch (error) {
    if (location.hash !== myHash) {
      return;
    }

    show(
      city.name,
      top,
      message(`Не удалось загрузить погоду: ${error.message}`, 'error'),
      retryButton()
    );
  }
}

ROUTES.compare = async () => {
  const { showCompare } = await import('./compare.js');

  showCompare();
};

// ===== Бонус: самый холодный город — ссылкой =====
function addColdest() {
  const rows = view.querySelectorAll('.compare tr');

  if (rows.length === 0) {
    return;
  }

  const name = rows[rows.length - 1].firstChild.textContent;
  const city = CITIES.find((c) => c.name === name);

  const link = el('a', 'city-link', `Холоднее всего: ${name} →`);
  link.href = `#/city/${city.slug}`;

  view.append(link);
}

const baseCompare = ROUTES.compare;

ROUTES.compare = async () => {
  await baseCompare();
  addColdest();
};

// ===== Шаг 1. Поиск: форма → адрес #/search/запрос =====
function searchForm(value) {
  const form = el('form', 'search');
  const input = el('input', 'search-input');
  input.name = 'q';
  input.placeholder = 'Город, например Париж';
  input.autocomplete = 'off';
  input.value = value;
  const btn = el('button', 'btn', 'Найти');
  const hints = el('ul', 'hints');
  form.append(input, btn, hints);

  input.addEventListener('input', () => {
    clearTimeout(hintTimer); // прошлый таймер больше не нужен
    hintTimer = setTimeout(() => showHints(input, hints), 400);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault(); // без этого браузер перезагрузит страницу
    clearTimeout(hintTimer);
    const query = input.value.trim();
    console.log(`поиск: ${query}`);
    location.hash = `#/search/${encodeURIComponent(query)}`;
  });
  return form;
}

// ===== Шаг 2. Запрос из адреса =====
async function showSearch(text) {
  const query = decodeURIComponent(text || '');
  const form = searchForm(query);

  if (!query) {
    show('Поиск места', form, message('Введите название места.'));
    return;
  }

  if (query.length < 2) {
    show('Поиск места', form, message('Введите не менее двух символов.'));
    return;
  }

  const myHash = location.hash;

  show('Поиск места', form, message(`Ищем «${query}»…`, 'loading'));

  try {
    const data = await searchPlaces(query);

    if (location.hash !== myHash) return;

    const places = data.results ?? [];
    sortByPopulation(places);

    console.log(`найдено: ${places.length}`);

    if (places.length === 0) {
      show(
        'Поиск места',
        form,
        message(`По запросу «${query}» ничего не найдено.`)
      );
      return;
    }

    const list = el('ul', 'city-list');
    const links = [];

    for (const p of places) {
      const li = el('li');
      const link = placeLink(p);

      links.push(link);
      li.append(link);
      list.append(li);
    }

    show('Поиск места', form, list);

    await addTemps(places, links);

    if (location.hash !== myHash) return;

    show('Поиск места', form, list);
  } catch (error) {
    if (location.hash !== myHash) return;

    show(
      'Поиск места',
      form,
      message(`Не удалось найти: ${error.message}`),
      retryButton()
    );
  }
}

ROUTES.search = showSearch;

// ===== Шаг 4. Ссылка на найденное место =====
function placeLink(p) {
  const text = `${p.name}, ${p.country ?? 'страна не указана'}`;
  const link = el('a', 'city-link', text);
  const name = encodeURIComponent(p.name);

  link.href = `#/place/${p.latitude}/${p.longitude}/${name}`;
  link.append(el('span', 'place-meta', p.admin1 ?? 'регион не указан'));

  return link;
}

// ===== Шаг 5. Экран места: #/place/широта/долгота/имя =====
async function showPlace(lat, lon, name) {
  const place = {
    slug: 'place', // для demo/place.json
    name: decodeURIComponent(name || 'Место'),
    lat: Number(lat),
    lon: Number(lon),
  };

  if (Number.isNaN(place.lat) || Number.isNaN(place.lon)) {
    showNotFound();
    return;
  }

  const top = tabs(`#/place/${lat}/${lon}/${name}`, 'now', place);
  const myHash = location.hash;

  show(place.name, top, message('Загружаем погоду…', 'loading'));

  try {
    const data = await getWeather(place);
    if (location.hash !== myHash) return;
    show(place.name, top, weatherCard(data));
  } catch (error) {
    if (location.hash !== myHash) return;
    const text = `Не удалось загрузить погоду: ${error.message}`;
    show(place.name, top, message(text, 'error'), retryButton());
  }
}

ROUTES.place = showPlace;

// ===== Подсказки при вводе: запрос после паузы =====
let hintTimer = null;

async function showHints(input, box) {
  const query = input.value.trim();
  box.innerHTML = '';
  if (query.length < 3) {
    return; // по 1–2 буквам подсказок не просим
  }
  console.log(`подсказки: ${query}`);
  try {
    const data = await searchPlaces(query);
    if (input.value.trim() !== query) {
      return; // пока ждали, текст уже другой
    }
    for (const p of (data.results ?? []).slice(0, 3)) {
      const li = el('li');
      li.append(placeLink(p));
      box.append(li);
    }
  } catch (error) {
    console.log(`подсказки не загрузились: ${error.message}`);
  }
}

// ===== Погода во всех найденных местах =====
function placeCity(p) {
  return {
    slug: 'place',
    name: p.name,
    lat: p.latitude,
    lon: p.longitude,
  };
}

async function addTemps(places, links) {
  const myHash = location.hash;
  const requests = places.map((p) => getWeather(placeCity(p)));
  const all = await Promise.all(requests);
  if (location.hash !== myHash) {
    return;
  }
  const temps = all.map((d) => Math.round(d.current.temperature_2m));
  links.forEach((link, i) => {
    link.prepend(el('span', 'place-temp', `${temps[i]}°C`));
  });
  console.log(`температуры: ${temps.join(', ')}`);
}

// ===== Бонус: крупные города — выше, население — в подписи =====
function sortByPopulation(places) {
  places.sort((a, b) => (b.population ?? 0) - (a.population ?? 0));
  for (const p of places) {
    const people = p.population?.toLocaleString('ru-RU') ?? 'нет данных';
    p.admin1 = `${p.admin1 ?? 'регион не указан'} · население ${people}`;
  }
  console.log(`порядок: ${places.map((p) => p.country).join(', ')}`);
}

// ===== Вкладки =====
function tabs(base, active, place) {
  const box = el('nav', 'tabs');
  const now = el('a', 'tab', 'Сейчас');
  now.href = base;
  const week = el('a', 'tab', '7 дней');
  week.href = `${base}/week`;
  if (active === 'week') {
    week.classList.add('is-active');
  } else {
    now.classList.add('is-active');
  }
  box.append(now, week);
  
  if (place !== undefined) {
    box.append(favButton(base, place));
  }
  return box;

}

async function showWeek(slug) {
  const city = CITIES.find((c) => c.slug === slug);
  if (city === undefined) {
    showNotFound();
    return;
  }
  const top = tabs(`#/city/${city.slug}`, 'week', city);
  const myHash = location.hash;
  show(city.name, top, message('Загружаем прогноз…'));
  try {
    const data = await getForecast(city);
    if (location.hash !== myHash) return; // уже ушли на другой экран
    const days = toDays(data);
    show(city.name, top, forecastList(days), message(umbrella(days)));
  } catch (error) {
    if (location.hash !== myHash) return;
    show(city.name, top, message(`Ошибка: ${error.message}`), retryButton());
  }
}

function showCityTab(slug, view) {
  if (view === 'week') {
    showWeek(slug);
  } else {
    showCity(slug);
  }
}
ROUTES.city = showCityTab;

async function showPlaceWeek(lat, lon, name) {
  const place = {
    slug: 'place',
    name: decodeURIComponent(name || 'Место'),
    lat: Number(lat),
    lon: Number(lon),
  };

  if (Number.isNaN(place.lat) || Number.isNaN(place.lon)) {
    showNotFound();
    return;
  }

  const top = tabs(`#/place/${lat}/${lon}/${name}`, 'week', place);
  const myHash = location.hash;

  show(place.name, top, message('Загружаем прогноз…', 'loading'));

  try {
    const days = toDays(await getForecast(place));
    if (location.hash !== myHash) return;
    const note = warmestDay(days);
    console.log(note);
    show(place.name, top, forecastList(days), message(note));
  } catch (error) {
    if (location.hash !== myHash) return;
    const text = `Не удалось загрузить прогноз: ${error.message}`;
    show(place.name, top, message(text, 'error'), retryButton());
  }
}

function showPlaceTab(lat, lon, name, view) {
  if (view === 'week') {
    showPlaceWeek(lat, lon, name);
  } else {
    showPlace(lat, lon, name);
  }
}
ROUTES.place = showPlaceTab;

// ===== Бонус: нужен ли зонт на неделе =====
function umbrella(days) {
  const wet = [];
  days.forEach((d, i) => {
    if (d.rain >= 50) {
      wet.push(dayName(d.date, i));
    }
  });
  if (wet.length === 0) {
    return 'Зонт на этой неделе не нужен';
  }
  return `Зонт пригодится: ${wet.join('; ')}`;
}

// ===== Кнопка звезды =====
function favButton(hash, place) {
  const btn = el('button', 'fav-btn');

  function paint() {
    const on = isFavorite(hash);
    btn.textContent = on ? '★ В избранном' : '☆ В избранное';
    btn.setAttribute('aria-pressed', String(on));
  }

  btn.addEventListener('click', () => {
    let list = loadFavorites();
    if (isFavorite(hash)) {
      list = list.filter((f) => f.hash !== hash);
    } else {
      list.push({ hash, name: place.name, lat: place.lat, lon: place.lon });
    }
    saveFavorites(list);
    paint();
  });

  paint();
  return btn;
}

// ===== Экран избранного =====
function favCity(f) {
  return { slug: 'place', name: f.name, lat: f.lat, lon: f.lon };
}

// ===== Убрать и вернуть =====
let lastRemoved = null; // { item, index } — что убрали последним

function removeButton(index) {
  const btn = el('button', 'btn btn-small', 'Убрать');
  btn.addEventListener('click', () => {
    const list = loadFavorites();
    lastRemoved = { item: list[index], index: index };
    list.splice(index, 1); // убрали один элемент с этого места
    saveFavorites(list);
    showFavorites(true);
  });
  return btn;
}

function undoBar() {
  const bar = el('p', 'message', `Убрали: ${lastRemoved.item.name}. `);
  const btn = el('button', 'btn btn-small', 'Вернуть');
  btn.addEventListener('click', () => {
    const list = loadFavorites();
    list.splice(lastRemoved.index, 0, lastRemoved.item); // на старое место
    lastRemoved = null;
    saveFavorites(list);
    showFavorites(true);
  });
  bar.append(btn);
  return bar;
}

async function showFavorites(keepUndo) {
  if (keepUndo !== true) {
    lastRemoved = null; // пришли на экран заново — отмена уже не нужна
  }
  const top = lastRemoved ? [undoBar()] : [];
  const list = loadFavorites();
  if (list.length === 0) {
    show('Избранное', ...top,
      message('Пока пусто. Откройте город или место и нажмите ☆.'));
    return;
  }
  const myHash = location.hash;
  const ul = el('ul', 'city-list fav-list');
  const links = list.map((f, i) => {
    const link = el('a', 'city-link', f.name);
    link.href = f.hash;
    const li = el('li', 'fav-row');
    li.append(link, removeButton(i));
    ul.append(li);
    return link;
  });
  show('Избранное', ...top, ul);

  const requests = list.map((f) => getWeather(favCity(f)));
  const results = await Promise.allSettled(requests);
  if (location.hash !== myHash) {
    return;
  }
  results.forEach((r, i) => {
    const text = r.status === 'fulfilled'
      ? `${Math.round(r.value.current.temperature_2m)}°C`
      : 'нет данных';
    links[i].prepend(el('span', 'place-temp', text));
  });
  const ok = results.filter((r) => r.status === 'fulfilled').length;
  console.log(`избранное: ${ok} из ${list.length} с погодой`);
}
ROUTES.favorites = showFavorites;

// ===== Нет интернета: полоса над экраном =====
const OFFLINE_TEXT = 'Нет интернета — новые данные не загрузятся';
const offline = el('p', 'offline', OFFLINE_TEXT);
offline.hidden = navigator.onLine;
document.body.prepend(offline);

window.addEventListener('offline', () => {
  offline.hidden = false;
  console.log('сеть: нет');
});

window.addEventListener('online', () => {
  offline.hidden = true;
  console.log('сеть: есть');
  router();
});

// ===== Бонус: избранное в другой вкладке браузера =====
window.addEventListener('storage', (event) => {
  // storage приходит, когда localStorage меняет ДРУГАЯ вкладка
  if (event.key !== 'favorites') {
    return;
  }
  console.log('избранное изменили в другой вкладке');
  router(); // перерисовать экран: кнопка ☆ и список обновятся
});

// ===== Экран «Рядом» =====
const HTTPS_TEXT =
  'Геолокация доступна только по HTTPS или на localhost.';

async function showHere() {
  const myHash = location.hash;
  const state = await permissionState();

  if (!window.isSecureContext) {
  console.log('не безопасный контекст: геолокации нет');
  show('Рядом со мной', message(HTTPS_TEXT, 'error'));
  return;
}

  if (location.hash !== myHash) return;

  if (state === 'granted') {
    await locate();
    return;
  }

  const btn = el('button', 'btn', '📍 Определить, где я');
  btn.addEventListener('click', () => locate());

  const note = state === 'denied'
    ? 'Доступ запрещён. Разрешите геолокацию в настройках сайта.'
    : 'Нажмите кнопку — браузер спросит разрешение.';

  show('Рядом со мной', message(note), btn);
}

function lastPlaceButton(last) {
  const minutes = Math.max(
    0,
    Math.round((Date.now() - last.time) / 60000)
  );

  const btn = el(
    'button',
    '',
    `Показать последнее место (${minutes} мин назад)`
  );

  btn.type = 'button';

  btn.addEventListener('click', async () => {
    try {
      await showWeatherAt(
        last,
        `Последнее место — ${minutes} мин назад`
      );
    } catch (error) {
      show('Ошибка', message(error.message, 'error'));
    }
  });

  return btn;
}

// ===== Получаем геолокацию =====
async function locate() {
  const myHash = location.hash;

  show('Рядом со мной', message('Определяем место…', 'loading'));

  try {
    const pos = await getPosition();

    if (location.hash !== myHash) return;

    saveLastPlace(pos);
    await showWeatherAt(pos, 'Вы здесь');
  } catch (error) {
    if (location.hash !== myHash) return;

    const retry = el('button', '', 'Повторить');
    retry.type = 'button';
    retry.addEventListener('click', locate);

    const nodes = [
      message(error.message, 'error'),
      retry
    ];

    const last = loadLastPlace();

    if (last) {
      nodes.push(lastPlaceButton(last));
    }

    show('Рядом со мной', ...nodes);
  }
}

let stopWatch = null;

function followButton(line) {
const btn = el('button', '', 'Следить за местоположением');
btn.type = 'button';
  btn.addEventListener('click', () => {
    btn.disabled = true;

    stopWatch = watchPlace(
      (pos) => {
        const near = nearest(pos, CITIES);
        line.textContent =
          `До города ${near.city.name}: ${near.km} км`;
      },
      (error) => {
        line.textContent = error.message;

        if (stopWatch !== null) {
          stopWatch();
          stopWatch = null;
        }

        btn.disabled = false;
      }
    );
  });

  return btn;
}

window.addEventListener('hashchange', () => {
  if (stopWatch !== null) {
    stopWatch();
    stopWatch = null;
    console.log('слежение остановлено');
  }
});

// ===== Погода по моим координатам =====
async function showWeatherAt(pos, note) {
  const city = {
  slug: 'here',
  name: 'Моё местоположение',
  lat: pos.lat,
  lon: pos.lon
};

  const myHash = location.hash;

  const place = {
    slug: 'here',
    name: 'Моё местоположение',
    lat: pos.lat,
    lon: pos.lon
  };

  const data = await getWeather(place);

  if (location.hash !== myHash) return;

  const near = nearest(pos, CITIES);

  const link = el(
    'a',
    'city-link near',
    `Ближайший город из списка: ${near.city.name} — ${near.km} км`
  );

  link.href = `#/city/${near.city.slug}`;

  const line = el(
    'p',
    'here-note',
    `До города ${near.city.name}: ${near.km} км`
  );

    show(
    'Рядом со мной',
    weatherCard(data),
    link,
    line,
    followButton(line),
    placeLinkHere(pos)
  );
}

function placeLinkHere(pos) {
  const link = el('a', 'btn btn-small', '7 дней и ☆ →');

  const name = encodeURIComponent('Рядом со мной');

  link.href = `#/place/${pos.lat}/${pos.lon}/${name}`;

  return link;
}

// ===== Запуск =====
router();