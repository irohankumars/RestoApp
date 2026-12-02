const node = (tag, text) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  return element;
};
const status = document.querySelector('#status');
const menu = document.querySelector('#menu');
const search = document.querySelector('#search');
const diet = document.querySelector('#diet');
const theme = document.querySelector('#theme');

const deviceTheme = matchMedia('(prefers-color-scheme: dark)');
const themeKey = 'restoapp-menu-theme';
try {
  const saved = localStorage.getItem(themeKey);
  if (saved === 'light' || saved === 'dark') document.documentElement.dataset.theme = saved;
} catch {
  // The toggle also works when storage is unavailable.
}

function activeTheme() {
  return document.documentElement.dataset.theme ?? (deviceTheme.matches ? 'dark' : 'light');
}

function updateThemeLabel() {
  theme.setAttribute('aria-label', activeTheme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
}

updateThemeLabel();
deviceTheme.addEventListener('change', updateThemeLabel);
theme.addEventListener('click', () => {
  const next = activeTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  updateThemeLabel();
  try { localStorage.setItem(themeKey, next); } catch { /* The current page keeps the selection. */ }
});

function addPhoto(parent, source) {
  if (typeof source !== 'string' || !/^(data:image\/jpeg;base64,[A-Za-z0-9+/=]+$|https:\/\/ckzeinwmexblwgxqlyuo\.supabase\.co\/storage\/v1\/object\/sign\/restaurant-images\/)/.test(source)) return;
  const image = node('img');
  image.src = source;
  image.alt = '';
  image.loading = 'lazy';
  image.addEventListener('error', () => image.remove());
  parent.append(image);
}

function mountOffers(offers) {
  const section = document.querySelector('#offers');
  section.hidden = !offers.length;
  section.replaceChildren();
  if (!offers.length) return;
  const rail = node('div');
  rail.className = 'offer-rail';
  rail.tabIndex = 0;
  const pager = node('div');
  pager.className = 'offer-pager';
  const dialog = node('dialog');
  const close = node('button', 'Close');
  close.onclick = () => dialog.close();
  let current = 0;
  const dots = [];
  offers.forEach((offer, index) => {
    const { data } = offer;
    const card = node('div');
    card.className = 'offer-card';
    card.dataset.banner = data.theme;
    addPhoto(card, offer.image);
    const body = node('div');
    body.append(node('p', 'Special offer'), node('h3', data.title), node('p', data.description));
    const details = node('button', 'View offer details →');
    details.onclick = () => {
      dialog.replaceChildren(node('h2', data.title), node('p', data.description));
      const price = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
      if (data.percentage) dialog.append(node('p', data.percentage + '% off'));
      if (data.amount) dialog.append(node('p', (data.type === 'combo' ? 'Combo price ' : 'Discount ') + price.format(Number(data.amount))));
      if (data.minimum) dialog.append(node('p', 'Minimum order ' + price.format(Number(data.minimum))));
      for (const item of offer.items) {
        const role = { purchase: 'Buy', reward: 'Complimentary', component: 'Includes', eligible: 'Eligible' }[item.role];
        dialog.append(node('p', role + ' · ' + item.quantity + ' × ' + item.name));
      }
      if (data.conditions) dialog.append(node('p', data.conditions));
      dialog.append(node('p', 'Please contact your waiter to order.'), close);
      dialog.showModal();
    };
    body.append(details);
    card.append(body);
    rail.append(card);
    const dot = node('button');
    dot.setAttribute('aria-label', 'Show offer ' + (index + 1));
    dot.onclick = () => move(index);
    dots.push(dot);
    pager.append(dot);
  });
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function move(index) {
    rail.scrollTo({ left: index * rail.clientWidth, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  }
  function syncPager() {
    current = Math.max(0, Math.min(dots.length - 1, Math.round(rail.scrollLeft / (rail.clientWidth || 1))));
    dots.forEach((dot, index) => dot.setAttribute('aria-current', String(index === current)));
  }
  rail.addEventListener('scroll', syncPager, { passive: true });
  section.append(node('h2', 'Special Offers'), rail, pager, dialog);
  syncPager();
  if (offers.length < 2) return;
  const timer = setInterval(() => {
    if (!rail.isConnected) { clearInterval(timer); return; }
    if (!document.hidden && !reducedMotion.matches && !section.matches(':hover, :focus-within')) move((current + 1) % offers.length);
  }, 6500);
}
async function loadMenu() {
  const token = new URLSearchParams(location.search).get('menu') ?? '';
  const isLive = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token);
  if (!isLive && token !== 'staging-demo') throw new Error('Invalid menu link');
  const source = isLive ? './api/menu?token=' + encodeURIComponent(token) : './menus/staging-demo.json';
  const response = await fetch(source, { cache: 'no-store', redirect: 'error' });
  if (!response.ok) throw new Error('Menu unavailable');
  const initial = await response.json();
  const { restaurant, categories } = initial;
  let foods = initial.foods;
  let offers = initial.offers ?? [];
  mountOffers(offers);
  const header = document.querySelector('#restaurant');
  header.replaceChildren();
  addPhoto(header, restaurant.logo);
  header.append(node('h1', restaurant.name));
  document.title = restaurant.name + ' menu';
  document.querySelector('#controls').hidden = false;
  const price = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
  const navigation = document.querySelector('#categories');

  function render() {
    menu.replaceChildren();
    navigation.replaceChildren();
    const query = search.value.trim().toLowerCase();
    const matches = foods.filter((dish) => (!diet.value || diet.value === dish.dietary)
      && (dish.name + ' ' + (dish.description ?? '')).toLowerCase().includes(query));
    categories.forEach((category, index) => {
      const dishes = matches.filter((dish) => dish.category_id === category.id);
      if (!dishes.length) return;
      const section = node('section');
      section.id = 'category-' + index;
      const link = node('a', category.name);
      link.href = '#' + section.id;
      navigation.append(link);
      section.append(node('h2', category.name));
      if (category.description) section.append(node('p', category.description));
      for (const dish of dishes) {
        const article = node('article');
        addPhoto(article, dish.image);
        const details = node('div');
        const cost = node('p', price.format(dish.price_paise / 100));
        cost.className = 'price';
        details.append(node('h3', dish.name), cost);
        if (dish.dietary) {
          const label = node('p', ({ veg: 'Vegetarian', 'non-veg': 'Non-Vegetarian', egg: 'Egg', vegan: 'Vegan', jain: 'Jain' })[dish.dietary]);
          label.className = 'dietary';
          details.append(label);
        }
        if (dish.description) details.append(node('p', dish.description));
        if (dish.special_offer) { const badge = node('p', 'Special offer available'); badge.className = 'dietary'; details.append(badge); }
        if (!dish.available) details.append(node('p', 'Currently unavailable'));
        article.append(details);
        section.append(article);
      }
      menu.append(section);
    });
    status.textContent = !foods.length ? 'No dishes are listed yet.' : !matches.length ? 'No dishes match your filters.' : '';
  }
  search.addEventListener('input', render);
  diet.addEventListener('change', render);
  if (isLive) {
    let refreshing = false;
    const refresh = async () => {
      if (document.hidden || refreshing || document.querySelector('#offers dialog[open]')) return;
      refreshing = true;
      try {
        const reply = await fetch(source, { cache: 'no-store', redirect: 'error' });
        if (!reply.ok) return;
        const update = await reply.json();
        const newOffers = update.offers ?? [];
        if (JSON.stringify(offers) !== JSON.stringify(newOffers)) {
          offers = newOffers;
          mountOffers(offers);
        }
        if (JSON.stringify(foods.map((item) => item.special_offer)) !== JSON.stringify(update.foods.map((item) => item.special_offer))) {
          foods = update.foods;
          render();
        }
      } catch {
        // Keep the loaded menu visible while the connection recovers.
      } finally {
        refreshing = false;
      }
    };
    setInterval(refresh, 30_000);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
  }
  render();
}

void loadMenu().catch(() => { status.textContent = 'This menu is unavailable. Please check the link or ask your waiter.'; });
