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

async function loadMenu() {
  const token = new URLSearchParams(location.search).get('menu') ?? '';
  const isLive = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token);
  if (!isLive && token !== 'staging-demo') throw new Error('Invalid menu link');
  const source = isLive ? './api/menu?token=' + encodeURIComponent(token) : './menus/staging-demo.json';
  const response = await fetch(source, { cache: 'no-store', redirect: 'error' });
  if (!response.ok) throw new Error('Menu unavailable');
  const { restaurant, categories, foods } = await response.json();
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
  render();
}

void loadMenu().catch(() => { status.textContent = 'This menu is unavailable. Please check the link or ask your waiter.'; });
