const menuToggle = document.querySelector('.menu-toggle');
const mainNavigation = document.querySelector('.main-nav');
const menuToggleLabel = menuToggle?.querySelector('.sr-only');
const scrollStar = document.querySelector('.scroll-star');
const selectionToggle = document.querySelector('.selection-toggle');
const selectionCount = document.querySelector('.selection-toggle__count');
const selectionPanel = document.querySelector('.selection-panel');
const selectionBackdrop = document.querySelector('.selection-backdrop');
const selectionClose = document.querySelector('.selection-panel__close');
const selectionItems = document.querySelector('.selection-items');
const selectionEmpty = document.querySelector('.selection-panel__empty');
const selectionSummary = document.querySelector('.selection-panel__summary');
const selectionSubtotal = document.querySelector('.selection-subtotal');
const selectionTotal = document.querySelector('.selection-total');
const selectionWhatsApp = document.querySelector('.selection-whatsapp');
const selectionToast = document.querySelector('.selection-toast');
const isTestStore = window.location.hostname === 'hoshi-checkout-test.mikamaldonadosc.workers.dev';
const isLocalPreview = window.location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(window.location.hostname);
const apiBase = isLocalPreview ? 'https://hoshi-checkout-test.mikamaldonadosc.workers.dev' : '';
if (isTestStore) {
  document.querySelector('#test-store-banner').hidden = false;
  document.querySelectorAll('a[href^="https://wa.me/"]').forEach((link) => {
    link.removeAttribute('href');
    link.setAttribute('aria-disabled', 'true');
  });
}
const WHATSAPP_NUMBER = '59893331391';
const SELECTION_STORAGE_KEY = 'hoshi-selection';
const MASCOT_DISABLED_STORAGE_KEY = 'hoshi-mascot-disabled';
const MASCOT_GREETING_SESSION_KEY = 'hoshi-mascot-greeting-seen';
const mascotElement = document.querySelector('.hoshi-mascot');
const mascotImage = document.querySelector('.hoshi-mascot__image');
const mascotButton = document.querySelector('.hoshi-mascot__button');
const mascotMessage = document.querySelector('.hoshi-mascot__message');
const mascotToggle = document.querySelector('.hoshi-mascot-toggle');

const productos = [
  {
    id: 'cartucho-game-boy',
    nombre: 'Cartucho Game Boy',
    precio: '$850',
    categoria: 'deco',
    subcategoria: 'Objetos',
    imagen: 'assets/images/cartucho game boy .jpg',
    descripcion: 'Un guiño a los días de cartuchos y aventuras para sumar nostalgia a tu rincón.',
    informacion: ['Disponible en distintos personajes.'],
    destacado: true,
  },
  {
    id: 'espejo-nube',
    nombre: 'Espejo Nube',
    precio: '$590',
    categoria: 'deco',
    subcategoria: 'Espejos',
    imagen: 'assets/images/espejo nube.jpg',
    descripcion: 'Una nube para mirarte y darle un toque soñador a tu espacio.',
    informacion: ['20 cm de diámetro.'],
    destacado: true,
  },
  {
    id: 'espejo-paint',
    nombre: 'Espejo Paint',
    precio: '$2.490',
    categoria: 'deco',
    subcategoria: 'Espejos',
    imagen: 'assets/images/espejo paint.jpg',
    descripcion: 'Un espejo que trae un poco de nostalgia digital a tu pared.',
    informacion: ['80 × 60 cm.'],
    destacado: true,
  },
  {
    id: 'florero-lego',
    nombre: 'Florero Lego',
    precio: '$750',
    categoria: 'deco',
    subcategoria: 'Floreros',
    imagen: 'assets/images/florero lego.jpg',
    descripcion: 'Un florero con espíritu de juego para armar una escena bien tuya.',
    informacion: ['16 × 6,5 cm.', 'Colores personalizados.'],
    // Agregá variantes solo cuando exista una foto real para cada color.
    variantes: [],
    destacado: true,
  },
  {
    id: 'portafoto-mitsy',
    nombre: 'Portafoto Mitsy',
    precio: '$65 c/u',
    categoria: 'deco',
    subcategoria: 'Regalos',
    imagen: 'assets/images/portafoto misty.jpg',
    descripcion: 'Tus recuerdos favoritos merecen un rincón con personalidad.',
    informacion: ['3 por $150.'],
    destacado: false,
  },
  {
    id: 'portarrollos',
    nombre: 'Portarrollos',
    precio: '$450',
    categoria: 'deco',
    subcategoria: 'Baño',
    imagen: 'assets/images/portarrollo .jpg',
    descripcion: 'Un detalle para darle personalidad a un objeto de todos los días.',
    informacion: [],
    destacado: false,
  },
];

const featuredVariants = {
  'cartucho-game-boy': 'brick',
  'espejo-nube': 'pop',
  'espejo-paint': 'wave',
  'florero-lego': 'paint',
};

const formatPrice = (price) => price;
const priceValue = (price) => Number(price.replace(/[^\d]/g, ''));
const formatTotal = (total) => `$${total.toLocaleString('es-UY')}`;

function getProduct(productId) {
  return productos.find(({ id }) => id === productId);
}

function getAvailableVariants(product) {
  if (!Array.isArray(product?.variantes)) {
    return [];
  }

  return product.variantes.filter((variant) => (
    variant
    && typeof variant.id === 'string'
    && typeof variant.nombre === 'string'
    && typeof variant.color === 'string'
    && typeof variant.imagen === 'string'
    && variant.imagen.trim()
    && variant.disponible === true
  ));
}

function getVariant(product, variantId) {
  return getAvailableVariants(product).find(({ id }) => id === variantId);
}

function selectionMatches(item, productId, variantId) {
  return item.id === productId && (item.variantId || null) === (variantId || null);
}

function selectionActionAttributes(productId, variantId) {
  return `data-product-id="${productId}"${variantId ? ` data-variant-id="${variantId}"` : ''}`;
}

function loadSelection() {
  try {
    const storedSelection = JSON.parse(window.localStorage.getItem(SELECTION_STORAGE_KEY) || '[]');

    if (!Array.isArray(storedSelection)) {
      return [];
    }

    return storedSelection.filter((item) => {
      const product = getProduct(item.id);
      const variantIsValid = !item.variantId || Boolean(getVariant(product, item.variantId));

      return product && variantIsValid && Number.isInteger(item.quantity) && item.quantity > 0;
    });
  } catch {
    return [];
  }
}

let selection = loadSelection();
let selectionToastTimeout;
let isSelectionOpen = false;

function createMascot() {
  if (!mascotElement || !mascotImage || !mascotButton || !mascotToggle) {
    return {
      init() {}, hide() {}, onCategory() {}, celebrate() {}, react() {},
    };
  }

  const poses = {
    peeking: 'assets/hoshi_estrella/01_se_asoma.png',
    greeting: 'assets/hoshi_estrella/02_saluda.png',
    curious: 'assets/hoshi_estrella/03_curiosa_deco.png',
    reading: 'assets/hoshi_estrella/04_lectores.png',
    reacting: 'assets/hoshi_estrella/05_reacciona_toque.png',
    celebrating: 'assets/hoshi_estrella/06_celebra_carrito.png',
    hiding: 'assets/hoshi_estrella/07_se_esconde.png',
    excited: 'assets/hoshi_estrella/09_emocionada.png',
    jumping: 'assets/hoshi_estrella/13_salta_feliz.png',
    surprised: 'assets/hoshi_estrella/14_sorprendida.png',
    approving: 'assets/hoshi_estrella/15_aprueba.png',
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const played = { deco: false, readers: false };
  let disabled = false;
  let timers = [];
  let activeState = 'hidden';
  let hostCard;

  try {
    disabled = window.localStorage.getItem(MASCOT_DISABLED_STORAGE_KEY) === 'true';
  } catch {
    disabled = false;
  }

  const schedule = (callback, delay) => {
    const timer = window.setTimeout(callback, delay);
    timers.push(timer);
    return timer;
  };

  const clearTimers = () => {
    timers.forEach((timer) => window.clearTimeout(timer));
    timers = [];
  };

  const updateToggle = () => {
    mascotToggle.setAttribute('aria-pressed', String(disabled));
    mascotToggle.setAttribute('aria-label', disabled ? 'Activar animaciones de la estrella' : 'Desactivar animaciones de la estrella');
    mascotToggle.innerHTML = `<span aria-hidden="true">✦</span> ${disabled ? 'Mascota off' : 'Mascota'}`;
  };

  const canAppear = () => !disabled && !reducedMotion.matches && !isSelectionOpen;

  const setPose = (pose) => {
    mascotImage.src = poses[pose];
  };

  const resetLocation = () => {
    hostCard?.classList.remove('has-hoshi-mascot');
    hostCard = undefined;
    document.body.append(mascotElement);
  };

  const hide = (immediate = false) => {
    clearTimers();
    activeState = 'hidden';
    mascotElement.dataset.mascotState = 'hidden';
    mascotElement.classList.remove('is-visible', 'hoshi-mascot--greeting', 'hoshi-mascot--cart', 'hoshi-mascot--reading', 'hoshi-mascot--deco', 'is-reacting');
    if (mascotMessage) {
      mascotMessage.hidden = true;
    }

    const finish = () => {
      mascotElement.hidden = true;
      mascotElement.setAttribute('aria-hidden', 'true');
      resetLocation();
    };

    if (immediate) {
      finish();
    } else {
      schedule(finish, 430);
    }
  };

  const place = (position, card) => {
    resetLocation();
    mascotElement.classList.remove('hoshi-mascot--greeting', 'hoshi-mascot--cart', 'hoshi-mascot--reading', 'hoshi-mascot--deco');

    if (position === 'deco' && card) {
      hostCard = card;
      hostCard.classList.add('has-hoshi-mascot');
      hostCard.append(mascotElement);
      mascotElement.classList.add('hoshi-mascot--deco');
    } else if (position === 'greeting') {
      mascotElement.classList.add('hoshi-mascot--greeting');
    } else if (position === 'cart') {
      mascotElement.classList.add('hoshi-mascot--cart');
    } else if (position === 'reading') {
      mascotElement.classList.add('hoshi-mascot--reading');
    }
  };

  const show = (state, options = {}) => {
    if (!canAppear()) {
      return false;
    }

    clearTimers();
    place(options.position, options.card);
    activeState = state;
    mascotElement.dataset.mascotState = state;
    setPose(options.pose || state);
    mascotElement.hidden = false;
    mascotElement.setAttribute('aria-hidden', 'false');
    mascotElement.classList.remove('is-reacting');
    mascotMessage.hidden = !options.message;
    if (options.message) {
      mascotMessage.textContent = options.message;
    }

    window.requestAnimationFrame(() => mascotElement.classList.add('is-visible'));
    schedule(() => hide(), options.duration || 2000);
    return true;
  };

  const greet = () => {
    if (!show('peeking', { pose: 'peeking', position: 'greeting', duration: 3400 })) {
      return;
    }
    schedule(() => {
      activeState = 'greeting';
      mascotElement.dataset.mascotState = 'greeting';
      setPose('greeting');
    }, 700);
    schedule(() => setPose('hiding'), 2470);
  };

  const showDeco = () => {
    if (played.deco || !canAppear()) {
      return;
    }
    const card = document.querySelector('#catalog-products-grid .product-card');
    if (show('curious', { pose: 'curious', position: 'deco', card, duration: 2300 })) {
      played.deco = true;
      schedule(() => setPose('hiding'), 1760);
    }
  };

  const showReaders = () => {
    if (played.readers || !canAppear()) {
      return;
    }
    if (show('reading', { pose: 'reading', position: 'reading', duration: 2300 })) {
      played.readers = true;
      schedule(() => setPose('hiding'), 1760);
    }
  };

  const react = () => {
    if (activeState === 'hidden' || disabled || reducedMotion.matches || isSelectionOpen) {
      return;
    }
    clearTimers();
    const reactions = ['reacting', 'jumping', 'surprised', 'approving', 'excited'];
    setPose(reactions[Math.floor(Math.random() * reactions.length)]);
    activeState = 'reacting';
    mascotElement.dataset.mascotState = 'reacting';
    mascotElement.classList.add('is-reacting');
    schedule(() => hide(), 1500);
  };

  const celebrate = () => {
    show('celebrating', {
      pose: 'celebrating',
      position: 'cart',
      message: '¡Qué buena elección!',
      duration: 2050,
    });
  };

  mascotButton.addEventListener('click', react);
  mascotToggle.addEventListener('click', () => {
    disabled = !disabled;
    try {
      window.localStorage.setItem(MASCOT_DISABLED_STORAGE_KEY, String(disabled));
    } catch {
      // Si no hay almacenamiento disponible, se conserva la preferencia durante esta visita.
    }
    updateToggle();
    if (disabled) {
      hide(true);
    }
  });
  reducedMotion.addEventListener?.('change', () => {
    if (reducedMotion.matches) {
      hide(true);
    }
  });

  return {
    init() {
      updateToggle();
      if (disabled || reducedMotion.matches) {
        return;
      }
      try {
        if (window.sessionStorage.getItem(MASCOT_GREETING_SESSION_KEY)) {
          return;
        }
        window.sessionStorage.setItem(MASCOT_GREETING_SESSION_KEY, 'true');
      } catch {
        // La sesión actual mantiene la protección de ejecuciones repetidas si storage no está disponible.
      }
      schedule(greet, 650);
    },
    hide,
    onCategory(category) {
      if (category === 'deco') {
        schedule(showDeco, 220);
      } else if (category === 'lectores') {
        schedule(showReaders, 220);
      }
    },
    celebrate,
  };
}

const mascot = createMascot();

function saveSelection() {
  try {
    window.localStorage.setItem(SELECTION_STORAGE_KEY, JSON.stringify(selection));
  } catch {
    // La selección sigue funcionando durante esta visita si localStorage no está disponible.
  }
}

function selectionTotalValue() {
  return selection.reduce((total, item) => {
    const product = getProduct(item.id);
    return product ? total + priceValue(product.precio) * item.quantity : total;
  }, 0);
}

function hasVariantToCoordinate(product) {
  return product.informacion.some((info) => /distintos personajes|colores personalizados/i.test(info));
}

function renderSelection() {
  const itemCount = selection.reduce((total, item) => total + item.quantity, 0);
  const total = selectionTotalValue();

  if (selectionCount) {
    selectionCount.textContent = itemCount;
  }

  if (selectionToggle) {
    selectionToggle.setAttribute('aria-label', `Abrir selección: ${itemCount} ${itemCount === 1 ? 'cosa' : 'cosas'}`);
  }

  if (!selectionItems || !selectionEmpty || !selectionSummary || !selectionSubtotal || !selectionTotal) {
    return;
  }

  selectionItems.innerHTML = selection.map((item) => {
    const product = getProduct(item.id);

    if (!product) {
      return '';
    }

    const variant = getVariant(product, item.variantId);
    const productImage = variant?.imagen || product.imagen;
    const colorDetail = variant
      ? `<p class="selection-item__variant"><span style="--variant-color: ${variant.color}" aria-hidden="true"></span>Color: ${variant.nombre}</p>`
      : '';
    const actionAttributes = selectionActionAttributes(product.id, variant?.id);

    return `
      <li class="selection-item">
        <img src="${productImage}" alt="" />
        <div class="selection-item__details">
          <h3>${product.nombre}</h3>
          <p>${product.precio}</p>
          ${colorDetail}
          <div class="selection-item__controls" aria-label="Cantidad de ${product.nombre}${variant ? `, color ${variant.nombre}` : ''}">
            <button type="button" data-selection-action="decrease" ${actionAttributes} aria-label="Quitar una unidad de ${product.nombre}${variant ? `, color ${variant.nombre}` : ''}">−</button>
            <span>${item.quantity}</span>
            <button type="button" data-selection-action="increase" ${actionAttributes} aria-label="Agregar una unidad de ${product.nombre}${variant ? `, color ${variant.nombre}` : ''}">+</button>
          </div>
        </div>
        <button class="selection-item__remove" type="button" data-selection-action="remove" ${actionAttributes}>Eliminar</button>
      </li>
    `;
  }).join('');

  const isEmpty = selection.length === 0;
  selectionEmpty.hidden = !isEmpty;
  selectionItems.hidden = isEmpty;
  selectionSummary.hidden = isEmpty;
  selectionSubtotal.textContent = formatTotal(total);
  selectionTotal.textContent = formatTotal(total);
}

function updateSelection(productId, variantId, amount) {
  const item = selection.find((selectionItem) => selectionMatches(selectionItem, productId, variantId));

  if (item) {
    item.quantity += amount;
  } else if (amount > 0) {
    selection.push({ id: productId, variantId: variantId || null, quantity: amount });
  }

  selection = selection.filter(({ quantity }) => quantity > 0);
  saveSelection();
  renderSelection();
}

function showSelectionToast() {
  if (!selectionToast) {
    return;
  }

  window.clearTimeout(selectionToastTimeout);
  selectionToast.hidden = false;

  selectionToastTimeout = window.setTimeout(() => {
    selectionToast.hidden = true;
  }, 1800);
}

function renderSelectionVisibility() {
  if (selectionPanel) {
    selectionPanel.hidden = !isSelectionOpen;
  }

  if (selectionBackdrop) {
    selectionBackdrop.hidden = !isSelectionOpen;
  }

  selectionToggle?.setAttribute('aria-expanded', String(isSelectionOpen));
  document.body.classList.toggle('is-selection-open', isSelectionOpen);

  if (isSelectionOpen) {
    mascot.hide(true);
  }
}

function openSelection(trigger) {
  if (trigger !== selectionToggle) {
    return;
  }

  isSelectionOpen = true;
  renderSelectionVisibility();
}

function closeSelection() {
  isSelectionOpen = false;
  renderSelectionVisibility();
}

function sendSelectionToWhatsApp() {
  if (isTestStore) return;
  const orderLines = selection.map((item) => {
    const product = getProduct(item.id);
    const variant = getVariant(product, item.variantId);
    const variantNote = variant
      ? ` — ${variant.nombre}`
      : hasVariantToCoordinate(product) ? '\n  Variante/color: a coordinar' : '';
    return `• ${item.quantity} × ${product.nombre} — ${product.precio}${variantNote}`;
  });
  if (!WHATSAPP_NUMBER) return;
  const delivery = document.querySelector('[name="delivery"]:checked')?.value === 'cadeteria' ? 'Envío por cadetería (costo a coordinar)' : 'Retiro en Tres Cruces (sin costo)';
  const message = `Hola! 💌 Quiero hacer este pedido en Hoshi:\n\n${orderLines.join('\n')}\n\nTotal de productos: ${formatTotal(selectionTotalValue())}\nEntrega: ${delivery}\n\n¿Coordinamos? ✨`;

  window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
}

const selectedVariants = new Map();

function selectedVariantFor(product) {
  const variants = getAvailableVariants(product);
  const selectedVariant = getVariant(product, selectedVariants.get(product.id));

  return selectedVariant || variants[0] || null;
}

function colorOptionsMarkup(product, selectedVariant) {
  const variants = getAvailableVariants(product);

  if (!variants.length) {
    return '';
  }

  return `
    <div class="product-card__colors" role="radiogroup" aria-label="Elegí el color de ${product.nombre}">
      ${variants.map((variant) => `
        <button
          class="product-card__color${variant.id === selectedVariant?.id ? ' is-selected' : ''}"
          type="button"
          role="radio"
          aria-checked="${String(variant.id === selectedVariant?.id)}"
          aria-label="${variant.nombre}${variant.id === selectedVariant?.id ? ', seleccionado' : ''}"
          data-select-variant="${variant.id}"
          data-product-id="${product.id}"
          style="--variant-color: ${variant.color}"
        ><span aria-hidden="true"></span></button>
      `).join('')}
    </div>
  `;
}

function productMarkup(product, type = 'catalog') {
  const variant = featuredVariants[product.id] || 'brick';
  const extraClass = type === 'featured' ? ` product-card--${variant}` : '';
  const selectedVariant = selectedVariantFor(product);
  const productImage = selectedVariant?.imagen || product.imagen;
  const information = product.informacion.length
    ? `<p class="product-card__description">${product.informacion.join('<br>')}</p>`
    : '';

  return `
    <article class="product-card${extraClass}" data-product-id="${product.id}">
      <div class="product-card__image" data-image-path="${productImage}">
        <img class="product-card__photo" src="${productImage}" alt="${product.nombre}${selectedVariant ? `, color ${selectedVariant.nombre}` : ''}" />
        <span class="product-card__shape" aria-hidden="true"></span>
      </div>
      <div class="product-card__info">
        <h3><button class="product-detail-link" type="button" data-product-detail="${product.id}">${product.nombre}</button></h3>
        <p class="product-card__price">${formatPrice(product.precio)}</p>
        ${information}
        ${colorOptionsMarkup(product, selectedVariant)}
        <div class="product-card__actions">
          <button class="product-card__button product-card__button--want" type="button" data-product-detail="${product.id}">Lo quiero +</button>
        </div>
      </div>
    </article>
  `;
}

function renderProducts(selector, products, type) {
  const container = document.querySelector(selector);

  if (container) {
    container.innerHTML = products.map((product) => productMarkup(product, type)).join('');

    container.querySelectorAll('.product-card__photo').forEach((image) => {
      image.addEventListener('error', () => image.classList.add('is-unavailable'));
    });
  }
}

renderProducts('#featured-products-grid', productos.filter((product) => product.destacado), 'featured');
renderProducts('#catalog-products-grid', productos, 'catalog');
renderSelection();
renderSelectionVisibility();

document.addEventListener('click', (event) => {
  const detailButton = event.target.closest('[data-product-detail]');
  if (detailButton) {
    showProductDetail(detailButton.dataset.productDetail);
    return;
  }
  const addButton = event.target.closest('[data-add-product]');
  const variantButton = event.target.closest('[data-select-variant]');
  const selectionAction = event.target.closest('[data-selection-action]');

  if (variantButton) {
    const product = getProduct(variantButton.dataset.productId);
    const variant = getVariant(product, variantButton.dataset.selectVariant);

    if (variant) {
      selectedVariants.set(product.id, variant.id);
      if (productDetail.open && productDetail.dataset.productId === product.id) {
        showProductDetail(product.id, detailQuantity, false);
      }
      document.querySelectorAll(`.product-card[data-product-id="${product.id}"]`).forEach((card) => {
        const image = card.querySelector('.product-card__photo');
        const addToSelectionButton = card.querySelector('[data-add-product]');

        if (image) {
          image.classList.remove('is-unavailable');
          image.classList.add('is-changing');
          window.setTimeout(() => {
            const revealImage = () => image.classList.remove('is-changing');
            image.addEventListener('load', revealImage, { once: true });
            image.addEventListener('error', revealImage, { once: true });
            image.src = variant.imagen;
            image.alt = `${product.nombre}, color ${variant.nombre}`;
          }, 40);
        }

        card.querySelector('.product-card__image')?.setAttribute('data-image-path', variant.imagen);
        addToSelectionButton?.setAttribute('data-variant-id', variant.id);
        card.querySelectorAll('[data-select-variant]').forEach((button) => {
          const isSelected = button.dataset.selectVariant === variant.id;
          button.classList.toggle('is-selected', isSelected);
          button.setAttribute('aria-checked', String(isSelected));
          button.setAttribute('aria-label', `${button.dataset.selectVariant === variant.id ? variant.nombre : getVariant(product, button.dataset.selectVariant)?.nombre}${isSelected ? ', seleccionado' : ''}`);
        });
      });
    }

    return;
  }

  if (addButton) {
    event.preventDefault();
    updateSelection(addButton.dataset.addProduct, addButton.dataset.variantId || null, Number(addButton.dataset.quantity || 1));
    showSelectionToast();
    mascot.celebrate();
    if (productDetail.open) {
      productDetail.close();
      openSelection(selectionToggle);
      selectionClose?.focus();
    }
    return;
  }

  if (!selectionAction) {
    return;
  }

  const productId = selectionAction.dataset.productId;
  const variantId = selectionAction.dataset.variantId || null;

  if (selectionAction.dataset.selectionAction === 'increase') {
    updateSelection(productId, variantId, 1);
  } else if (selectionAction.dataset.selectionAction === 'decrease') {
    updateSelection(productId, variantId, -1);
  } else if (selectionAction.dataset.selectionAction === 'remove') {
    selection = selection.filter((item) => !selectionMatches(item, productId, variantId));
    saveSelection();
    renderSelection();
  }
});

const productDetail = document.querySelector('#product-detail');
const imageZoom = document.querySelector('#image-zoom');
let detailQuantity = 1;
let detailImageIndex = 0;

function showProductDetail(id, quantity = 1, updateUrl = true) {
  const product = getProduct(id);
  if (!product || !productDetail) return;
  detailQuantity = quantity;
  detailImageIndex = 0;
  productDetail.dataset.productId = id;
  if (updateUrl) {
    const url = new URL(window.location.href);
    url.searchParams.set('producto', id);
    window.history.pushState({ product: id }, '', url);
  }
  const related = productos.filter((item) => item.id !== id && item.categoria === product.categoria).slice(0, 3);
  const variant = selectedVariantFor(product);
  const images = variant ? [variant.imagen, ...(variant.imagenes || [])] : [product.imagen, ...(product.imagenes || [])];
  document.querySelector('#product-detail-content').innerHTML = `
    <button class="detail-close" type="button" data-detail-close aria-label="Cerrar ficha">×</button>
    <div class="detail-layout">
      <div><button class="detail-photo" type="button" data-zoom-image aria-label="Ampliar fotografía de ${product.nombre}"><img src="${images[0]}" alt="${product.nombre}${variant ? `, ${variant.nombre}` : ''}" /><span>⌕ Ampliar foto</span></button>
      ${images.length > 1 ? `<div class="detail-gallery" aria-label="Galería de fotografías"><button type="button" data-gallery-step="-1" aria-label="Foto anterior">‹</button>${images.map((image, index) => `<button type="button" data-gallery-index="${index}" aria-label="Ver foto ${index + 1}" aria-pressed="${index === 0}"><img src="${image}" alt="" /></button>`).join('')}<button type="button" data-gallery-step="1" aria-label="Foto siguiente">›</button></div>` : ''}</div>
      <div class="detail-copy"><p class="detail-kicker">HOSHI DECO · OBJETOS CON PERSONALIDAD</p>
        <h2 id="product-detail-title">${product.nombre}</h2><p class="detail-price">${product.precio}</p>
        <p>${product.descripcion}</p>
        ${colorOptionsMarkup(product, variant)}
        ${variant ? `<p class="detail-color">Color: <strong>${variant.nombre}</strong></p>` : ''}
        ${hasVariantToCoordinate(product) && !variant ? '<p>Color o personaje a coordinar al hacer tu pedido.</p>' : ''}
        <div class="detail-quantity"><span>Cantidad</span><button type="button" data-detail-quantity="-1" aria-label="Quitar una unidad" ${quantity === 1 ? 'disabled' : ''}>−</button><output aria-live="polite">${quantity}</output><button type="button" data-detail-quantity="1" aria-label="Agregar una unidad">+</button></div>
        <p>Total: <strong class="detail-total" aria-live="polite">${formatTotal(priceValue(product.precio) * quantity)}</strong></p>
        <button class="product-card__button" type="button" data-add-product="${product.id}" data-quantity="${quantity}"${variant ? ` data-variant-id="${variant.id}"` : ''}>Agregar al carrito +</button>
        ${product.informacion.length ? `<div class="detail-delivery"><strong>Características</strong><p>${product.informacion.join(' ')}</p></div>` : ''}
        <div class="detail-delivery"><strong>¿Cómo lo recibís?</strong><p>Retiro en Tres Cruces o envío por cadetería. Coordinamos los detalles por WhatsApp.</p></div>
      </div>
    </div>
    <div class="detail-related"><h3>También te puede gustar ✦</h3><div class="detail-related__grid">${related.map((item) => `<button type="button" data-product-detail="${item.id}"><img src="${item.imagen}" alt="" /><strong>${item.nombre}</strong><span>${item.precio}</span></button>`).join('')}</div></div>`;
  if (!productDetail.open) productDetail.showModal();
}

productDetail.addEventListener('close', () => {
  const url = new URL(window.location.href);
  if (url.searchParams.has('producto')) {
    url.searchParams.delete('producto');
    window.history.replaceState(null, '', url);
  }
});
window.addEventListener('popstate', () => {
  const id = new URL(window.location.href).searchParams.get('producto');
  if (getProduct(id)) showProductDetail(id, 1, false);
  else if (productDetail.open) productDetail.close();
});
const initialProductId = new URL(window.location.href).searchParams.get('producto');
if (getProduct(initialProductId)) showProductDetail(initialProductId, 1, false);

document.addEventListener('click', (event) => {
  const quantityButton = event.target.closest('[data-detail-quantity]');
  if (quantityButton) {
    detailQuantity = Math.max(1, detailQuantity + Number(quantityButton.dataset.detailQuantity));
    const product = getProduct(productDetail.dataset.productId);
    productDetail.querySelector('.detail-quantity output').textContent = detailQuantity;
    productDetail.querySelector('[data-detail-quantity="-1"]').disabled = detailQuantity === 1;
    productDetail.querySelector('.detail-total').textContent = formatTotal(priceValue(product.precio) * detailQuantity);
    productDetail.querySelector('[data-add-product]').dataset.quantity = detailQuantity;
  }
  const galleryButton = event.target.closest('[data-gallery-index], [data-gallery-step]');
  if (galleryButton) {
    const buttons = [...productDetail.querySelectorAll('[data-gallery-index]')];
    detailImageIndex = galleryButton.dataset.galleryIndex !== undefined ? Number(galleryButton.dataset.galleryIndex) : (detailImageIndex + Number(galleryButton.dataset.galleryStep) + buttons.length) % buttons.length;
    productDetail.querySelector('.detail-photo img').src = buttons[detailImageIndex].querySelector('img').src;
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === detailImageIndex)));
  }
  if (event.target.closest('[data-detail-close]')) productDetail.close();
  if (event.target.closest('[data-zoom-close]')) imageZoom.close();
  const zoom = event.target.closest('[data-zoom-image] img');
  const zoomButton = event.target.closest('[data-zoom-image]');
  if (zoomButton) {
    const source = zoom || zoomButton.querySelector('img');
    const target = imageZoom.querySelector('img');
    target.src = source.src;
    target.alt = source.alt;
    imageZoom.showModal();
  }
});

selectionToggle?.addEventListener('click', (event) => {
  event.preventDefault();
  openSelection(event.currentTarget);
});
selectionClose?.addEventListener('click', (event) => {
  event.preventDefault();
  event.stopPropagation();
  closeSelection();
});

selectionBackdrop?.addEventListener('click', (event) => {
  if (event.target === selectionBackdrop) {
    closeSelection();
  }
});
selectionWhatsApp?.addEventListener('click', sendSelectionToWhatsApp);
if (isTestStore && selectionWhatsApp) {
  selectionWhatsApp.disabled = true;
  selectionWhatsApp.textContent = 'WhatsApp deshabilitado en pruebas';
}
const paymentOrderId = new URL(window.location.href).searchParams.get('pedido');
async function checkPaymentStatus() {
  const message = document.querySelector('#payment-result-message');
  message.textContent = 'Consultando el estado directamente con Mercado Pago…';
  try {
    const response = await fetch(`${apiBase}/api/order-status?id=${encodeURIComponent(paymentOrderId)}`, { cache: 'no-store' });
    if (!response.ok) throw new Error('No se pudo verificar el estado.');
    const result = await response.json();
    message.textContent = { approved: 'Pago de prueba aprobado.', rejected: 'Pago de prueba rechazado o cancelado.', pending: 'Pago de prueba pendiente. Podés consultar nuevamente más tarde.' }[result.status] || 'Estado no disponible.';
  } catch {
    message.textContent = 'No pudimos verificar el estado. Intentá nuevamente más tarde.';
  }
}
if (paymentOrderId) {
  document.querySelector('#payment-result').hidden = false;
  document.querySelector('#payment-check-again').addEventListener('click', checkPaymentStatus);
  checkPaymentStatus();
}
document.querySelector('#checkout-test-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const message = document.querySelector('#checkout-message');
  const button = form.querySelector('button');
  if (document.querySelector('[name="delivery"]:checked')?.value !== 'retiro') {
    message.textContent = 'La cadetería necesita una cotización antes de pagar. Podés coordinarla por WhatsApp.';
    return;
  }
  button.disabled = true;
  message.textContent = 'Preparando el checkout de prueba…';
  try {
    const response = await fetch(`${apiBase}/api/checkout`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: selection, delivery: 'retiro', email: new FormData(form).get('email') }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'No se pudo iniciar el pago.');
    const checkout = new URL(result.checkout_url);
    if (checkout.protocol !== 'https:' || checkout.hostname !== 'www.mercadopago.com.uy') throw new Error('Dirección de checkout inválida.');
    window.location.assign(checkout.href);
  } catch (error) {
    message.textContent = error instanceof TypeError ? 'No se pudo conectar con el servidor de prueba. Revisá tu conexión e intentá nuevamente.' : (error.message || 'El checkout de prueba no está disponible.');
    button.disabled = false;
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && isSelectionOpen) {
    closeSelection();
  }
});

const catalogFilters = document.querySelector('.catalog-filters');
const catalogEmpty = document.querySelector('#catalog-empty');
const catalogSearchInput = document.querySelector('#catalog-search-input');
const priceMin = document.querySelector('#price-min');
const priceMax = document.querySelector('#price-max');
const colorFilter = document.querySelector('#color-filter');
const catalogSort = document.querySelector('#catalog-sort');
const availableColors = [...new Map(productos.flatMap(getAvailableVariants).map((variant) => [variant.nombre, variant.nombre])).values()];
availableColors.forEach((color) => colorFilter.add(new Option(color, color)));
colorFilter.disabled = availableColors.length === 0;
catalogSort.querySelector('[value="newest"]').disabled = !productos.some((product) => product.fechaAlta);
let activeCatalogCategory = 'todos';

function setCatalogCategory(category) {
  mascot.hide(true);
  activeCatalogCategory = category;
  const productsInCategory = category === 'todos'
    ? productos
    : productos.filter((product) => product.categoria === category);
  const searchTerm = catalogSearchInput?.value.trim().toLocaleLowerCase() || '';
  let filteredProducts = searchTerm
    ? productsInCategory.filter((product) => [product.nombre, product.subcategoria, ...product.informacion]
      .join(' ')
      .toLocaleLowerCase()
      .includes(searchTerm))
    : productsInCategory;
  filteredProducts = filteredProducts.filter((product) => {
    const price = priceValue(product.precio);
    return (!priceMin.value || price >= Number(priceMin.value))
      && (!priceMax.value || price <= Number(priceMax.value))
      && (!colorFilter.value || getAvailableVariants(product).some((variant) => variant.nombre === colorFilter.value));
  });
  if (catalogSort.value === 'price-asc') filteredProducts.sort((a, b) => priceValue(a.precio) - priceValue(b.precio));
  if (catalogSort.value === 'price-desc') filteredProducts.sort((a, b) => priceValue(b.precio) - priceValue(a.precio));
  if (catalogSort.value === 'newest') filteredProducts.sort((a, b) => (b.fechaAlta || '').localeCompare(a.fechaAlta || ''));

  catalogFilters?.querySelectorAll('.catalog-filter').forEach((button) => {
    const isActive = button.dataset.category === category;
    button.classList.toggle('is-active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  });

  renderProducts('#catalog-products-grid', filteredProducts, 'catalog');

  if (catalogEmpty) {
    catalogEmpty.hidden = filteredProducts.length > 0;
    catalogEmpty.querySelector('h3').textContent = 'No encontramos productos';
    catalogEmpty.querySelector('p').textContent = 'Probá con otra búsqueda o quitá algunos filtros.';
  }

  mascot.onCategory(category);
}

if (catalogFilters) {
  catalogFilters.addEventListener('click', (event) => {
    const filterButton = event.target.closest('.catalog-filter');

    if (!filterButton) {
      return;
    }

    setCatalogCategory(filterButton.dataset.category);
  });
}

catalogSearchInput?.addEventListener('input', () => {
  setCatalogCategory(activeCatalogCategory);
});
[priceMin, priceMax, colorFilter, catalogSort].forEach((control) => control.addEventListener('input', () => setCatalogCategory(activeCatalogCategory)));

document.querySelectorAll('[data-catalog-category]').forEach((categoryLink) => {
  categoryLink.addEventListener('click', () => {
    setCatalogCategory(categoryLink.dataset.catalogCategory);
  });
});

document.querySelector('[data-catalog-reset]')?.addEventListener('click', () => {
  catalogSearchInput.value = '';
  priceMin.value = '';
  priceMax.value = '';
  colorFilter.value = '';
  catalogSort.value = 'default';
  setCatalogCategory('todos');
  document.querySelector('#catalogo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

mascot.init();

if (menuToggle && mainNavigation && menuToggleLabel) {
  menuToggle.addEventListener('click', () => {
    const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';

    menuToggle.setAttribute('aria-expanded', String(!isOpen));
    menuToggleLabel.textContent = isOpen ? 'Abrir menú' : 'Cerrar menú';
    mainNavigation.classList.toggle('is-open', !isOpen);
  });

  mainNavigation.addEventListener('click', (event) => {
    if (event.target.closest('a')) {
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggleLabel.textContent = 'Abrir menú';
      mainNavigation.classList.remove('is-open');
    }
  });
}

if (scrollStar) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let animationFrame;
  let currentPosition = 0;
  let targetPosition = 0;
  let currentRotation = 0;
  let targetRotation = 0;

  const setStarPosition = () => {
    scrollStar.style.setProperty('--scroll-star-y', `${currentPosition}px`);
    scrollStar.style.setProperty('--scroll-star-rotation', `${currentRotation}deg`);
  };

  const updateTargetPosition = (isInitialPosition = false) => {
    const maximumScroll = Math.max(
      document.documentElement.scrollHeight - window.innerHeight,
      1,
    );
    const scrollProgress = Math.min(Math.max(window.scrollY / maximumScroll, 0), 1);

    targetPosition = window.innerHeight * (0.13 + scrollProgress * 0.63);
    targetRotation = -5 + scrollProgress * 10;

    if (isInitialPosition) {
      currentPosition = targetPosition;
      currentRotation = targetRotation;
      setStarPosition();
      return;
    }

    if (!animationFrame) {
      animationFrame = window.requestAnimationFrame(animateStar);
    }
  };

  const animateStar = () => {
    currentPosition += (targetPosition - currentPosition) * 0.1;
    currentRotation += (targetRotation - currentRotation) * 0.1;
    setStarPosition();

    if (
      Math.abs(targetPosition - currentPosition) > 0.2
      || Math.abs(targetRotation - currentRotation) > 0.05
    ) {
      animationFrame = window.requestAnimationFrame(animateStar);
    } else {
      currentPosition = targetPosition;
      currentRotation = targetRotation;
      setStarPosition();
      animationFrame = undefined;
    }
  };

  const enableStarMotion = () => {
    updateTargetPosition(true);
    window.addEventListener('scroll', updateTargetPosition, { passive: true });
    window.addEventListener('resize', updateTargetPosition);

    if ('ResizeObserver' in window) {
      new ResizeObserver(() => updateTargetPosition()).observe(document.body);
    }
  };

  if (!reducedMotion.matches) {
    enableStarMotion();
  }
}
