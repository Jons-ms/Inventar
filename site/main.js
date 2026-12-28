{
  const $ = (id) => document.getElementById(id);
  const pic = (id, w, h, cls = '') => `<svg class="${cls}" width="${w}" height="${h}" aria-hidden="true"><use href="#${id}"/></svg>`;

  // Полиця першого екрана; клас m — предмети, які лишаються на телефоні
  $('shelf').innerHTML = `<div>${[
    pic('cuc', 125, 180, 'm'), pic('tom', 118, 144), pic('jam', 100, 110), pic('oil', 75, 200), pic('box', 195, 130),
    pic('apple', 66, 70), pic('grain', 128, 165), pic('milk', 94, 171), pic('jam', 100, 110), pic('cuc', 125, 180),
    pic('tom', 118, 144), pic('oil', 75, 200, 'm'), pic('grain', 128, 165), pic('box', 195, 130),
  ].join('')}</div>`;

  // Та сама логіка, що в застосунку: залишок ≤ мінімум → докупити «бажаний запас − залишок»
  const goods = [
    { id: 'milk', name: 'Молоко', unit: 'л', qty: 3, min: 2, target: 4, max: 6 },
    { id: 'grain', name: 'Гречка', unit: 'кг', qty: 1, min: 1, target: 3, max: 6 },
    { id: 'tom', name: 'Томати', unit: 'шт', qty: 4, min: 2, target: 6, max: 6 },
    { id: 'oil', name: 'Олія', unit: 'л', qty: 2, min: 1, target: 3, max: 6 },
  ];
  const isShort = (g) => g.qty <= g.min;

  $('goods').innerHTML = goods
    .map((g, i) => `<li><div class="row"></div><div class="step">
      <button type="button" data-i="${i}" data-d="-1" aria-label="Зменшити: ${g.name}">−</button><output></output>
      <button type="button" data-i="${i}" data-d="1" aria-label="Збільшити: ${g.name}">+</button></div>
      <p class="meta"><b>${g.name}</b> · мінімум ${g.min} ${g.unit}, бажано ${g.target} ${g.unit}</p></li>`)
    .join('');

  const draw = () => {
    goods.forEach((g, i) => {
      const li = $('goods').children[i];
      li.querySelector('.row').innerHTML = g.qty ? pic(g.id, 56, 78).repeat(g.qty) : '<i>Закінчилося</i>';
      li.querySelector('output').textContent = `${g.qty} ${g.unit}`;
      const [minus, plus] = li.querySelectorAll('button');
      minus.disabled = g.qty === 0;
      plus.disabled = g.qty === g.max;
    });
    const short = goods.filter(isShort);
    $('buy').innerHTML =
      short.map((g) => `<li><span>${g.name}</span><b>${g.target - g.qty} ${g.unit}</b></li>`).join('') ||
      '<li class="none">Нічого не треба докуповувати</li>';
    $('all').disabled = !short.length;
  };
  $('goods').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    goods[b.dataset.i].qty += Number(b.dataset.d);
    draw();
  });
  $('all').addEventListener('click', () => {
    goods.filter(isShort).forEach((g) => { g.qty = g.target; });
    draw();
  });
  draw();

  // Інструкція для пристрою відвідувача — позначена й перша
  const ua = navigator.userAgent;
  const os = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : 'desktop';
  const mine = document.querySelector(`[data-os=${os}]`);
  mine.classList.add('mine');
  mine.parentNode.prepend(mine);
}
