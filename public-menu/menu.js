const node = (tag, text) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  return element;
};

function addPhoto(parent, source) {
  if (typeof source !== 'string' || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(source)) return;
  const image = node('img');
  image.src = source;
  image.alt = '';
  image.loading = 'lazy';
  parent.append(image);
}

async function loadMenu() {
  const token = new URLSearchParams(location.search).get('menu') ?? '';
  if (!/^[a-zA-Z0-9-]{1,100}$/.test(token)) throw new Error('Invalid menu link');
  const isLive = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token);
  const source = isLive ? './api/menu?token=' + encodeURIComponent(token) : './menus/' + token + '.json';
  const response = await fetch(source, { cache: 'no-cache', redirect: 'error' });
  if (!response.ok) throw new Error('Menu unavailable');
  const { restaurant, categories, foods } = await response.json();
  const header = document.querySelector('#restaurant');
  header.replaceChildren();
  addPhoto(header, restaurant.logo);
  header.append(node('h1', restaurant.name));
  document.title = restaurant.name + ' menu';
  const menu = document.querySelector('#menu');
  const price = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
  for (const category of categories) {
    const section = node('section');
    section.append(node('h2', category.name));
    for (const dish of foods.filter(item => item.category_id === category.id)) {
      const article = node('article');
      addPhoto(article, dish.image);
      const description = node('div');
      description.append(node('h3', dish.name), node('p', price.format(dish.price_paise / 100)));
      if (dish.description) description.append(node('p', dish.description));
      if (!dish.available) description.append(node('p', 'Currently unavailable'));
      article.append(description);
      section.append(article);
    }
    menu.append(section);
  }
  document.querySelector('#status').textContent = foods.length ? 'Order with your waiter.' : 'No dishes are listed yet.';
}

void loadMenu().catch(() => {
  document.querySelector('#status').textContent = 'This menu is unavailable. Please ask your waiter.';
});
