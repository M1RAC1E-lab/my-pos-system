/* ============================================================
   ລະບົບ POS ຮ້ານຄ້າ — ເຊື່ອມຕໍ່ Supabase (ຫຼື Demo Mode)
   ============================================================ */

var VAT_RATE = 0.10; /* ລາຄາເມນູລວມພາສີແລ້ວ (VAT 10%) */

/* ---------- ຢູທິລິຕີ້ (Utilities) ---------- */
function $(id) { return document.getElementById(id); }

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function kip(n, digits) {
  var v = Number(n || 0);
  var d = digits == null ? (v % 1 === 0 ? 0 : 2) : digits;
  return v.toLocaleString('en-US', {
    minimumFractionDigits: d,
    maximumFractionDigits: d
  }) + ' ກີບ';
}

var toastTimer = null;
function toast(msg, kind) {
  var el = $('toast');
  el.textContent = msg;
  el.className = 'toast show' + (kind === 'err' ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
}

function openModal(id) { $(id).classList.add('open'); }
function closeModal(id) { $(id).classList.remove('open'); }

function setBtnLoading(btn, busy, label) {
  if (!btn) return;
  if (busy) {
    if (!btn.dataset.origHtml) btn.dataset.origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.classList.add('is-busy');
    btn.innerHTML = '<span class="spinner spinner-sm"></span><span>' + esc(label || 'ກຳລັງໂຫຼດ…') + '</span>';
  } else {
    btn.disabled = false;
    btn.classList.remove('is-busy');
    if (btn.dataset.origHtml !== undefined) {
      btn.innerHTML = btn.dataset.origHtml;
      delete btn.dataset.origHtml;
    }
  }
}

document.querySelectorAll('[data-close]').forEach(function (b) {
  b.addEventListener('click', function () { closeModal(b.dataset.close); });
});
document.querySelectorAll('.scrim').forEach(function (s) {
  s.addEventListener('click', function (e) { if (e.target === s) s.classList.remove('open'); });
});
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  document.querySelectorAll('.scrim.open').forEach(function (s) { s.classList.remove('open'); });
  setNav(false);
});

/* ---------- ເມນູດ້ານຂ້າງ (Sidebar) ສຳລັບໜ້າຈໍນ້ອຍ ---------- */
function setNav(open) {
  document.body.classList.toggle('nav-open', open);
  $('nav-toggle').setAttribute('aria-expanded', String(open));
}
$('nav-toggle').addEventListener('click', function () {
  setNav(!document.body.classList.contains('nav-open'));
});
$('nav-scrim').addEventListener('click', function () { setNav(false); });

var WIDE = matchMedia('(min-width: 901px)');
var onWide = function (e) { if (e.matches) setNav(false); };
if (WIDE.addEventListener) WIDE.addEventListener('change', onWide);
else if (WIDE.addListener) WIDE.addListener(onWide);

/* ---------- ສະຖານະຂອງແອັບ (App State) ---------- */
var SUPABASE_CLIENT = null;
var IS_ONLINE = false;

var ME = null;
var CATEGORIES = [
  { id: 'cat-1', name: 'ເຄື່ອງດື່ມ (Beverages)' },
  { id: 'cat-2', name: 'ອາຫານ (Food)' },
  { id: 'cat-4', name: 'ອາຫານຫວ່າງ (Snacks)' },
  { id: 'cat-3', name: 'ຂອງໃຊ້ທົ່ວໄປ (General)' }
];

var DEMO_MENU = [
  { id: 'p-0', name: 'ໝີ່ເຫຼືອງ', category: 'ອາຫານ (Food)', category_id: 'cat-2', price: 50000, active: true, image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300' },
  { id: 'p-1', name: 'ກາເຟເຢັນ (Iced Coffee)', category: 'ເຄື່ອງດື່ມ (Beverages)', category_id: 'cat-1', price: 25000, active: true, image: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?w=300' },
  { id: 'p-2', name: 'ຊານົມໄຂ່ມຸກ (Bubble Tea)', category: 'ເຄື່ອງດື່ມ (Beverages)', category_id: 'cat-1', price: 22000, active: true, image: 'https://images.unsplash.com/photo-1558857563-b37df2dd4c23?w=300' },
  { id: 'p-3', name: 'ນ້ຳດື່ມບໍລິສຸດ 500ml', category: 'ເຄື່ອງດື່ມ (Beverages)', category_id: 'cat-1', price: 5000, active: true, image: 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?w=300' },
  { id: 'p-4', name: 'ເຂົ້າໜົມປັງ ປາເຕ້', category: 'ອາຫານຫວ່າງ (Snacks)', category_id: 'cat-4', price: 30000, active: true, image: 'https://images.unsplash.com/photo-1509722747041-616f39b57569?w=300' },
  { id: 'p-5', name: 'ມັນຝຣັ່ງທອດ Lay\'s', category: 'ອາຫານຫວ່າງ (Snacks)', category_id: 'cat-4', price: 15000, active: true, image: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=300' },
  { id: 'p-6', name: 'ມາມ່າ ຕົ້ມຍຳກຸ້ງ', category: 'ອາຫານ (Food)', category_id: 'cat-2', price: 8000, active: true, image: 'https://images.unsplash.com/photo-1612927601601-6638404737ce?w=300' },
  { id: 'p-7', name: 'ເຈ້ຍທິຊຊູ (Tissue)', category: 'ຂອງໃຊ້ທົ່ວໄປ (General)', category_id: 'cat-3', price: 7000, active: true, image: 'https://images.unsplash.com/photo-1584556812952-905ffd0c611a?w=300' }
];

var MENU = [];
var ORDERS = [];
var DEMO_ORDERS = [];
var CART = [];
var CATEGORY = 'all';
var PAYMENT = 'ເງິນສົດ';
var PENDING_IMAGE = null;
var CLEAR_IMAGE = false;
var LOADING_MENU = false;
var LOADING_ORDERS = false;
var ORDERS_DATE = '';
var DETAIL_ORDER = null;

var SHOP_INFO = {
  name: 'Café Phasouk',
  phone: '020 5555 9999',
  address: 'ນະຄອນຫຼວງວຽງຈັນ, ສປປ ລາວ',
  vatRate: 10,
  bankQr: ''
};

var DEFAULT_QR_URL = 'https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=LAO_ONEPAY_POS_DEMO';

var TAB = 'pos';
var TAB_TITLE = { pos: 'ຂາຍໜ້າຮ້ານ', orders: 'ປະຫວັດການຂາຍ', menu: 'ເມນູແລະລາຄາ', settings: 'ການຕັ້ງຄ່າ' };
var SEARCH_HINT = { orders: 'ຄົ້ນຫາເລກທີບິນ / ໂຕະ', menu: 'ຄົ້ນຫາຊື່ເມນູ / ໝວດໝູ່', settings: '' };

var NO_PIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 16-5-5L5 20"/></svg>';

function spinnerBox(text) {
  return '<div class="loading"><span class="spinner"></span>' + esc(text) + '</div>';
}

/* ---------- ວັນທີ (ຮູບແບບ yyyy-MM-dd ແບບເວລາທ້ອງຖິ່ນ) ---------- */
function ymd(d) {
  return d.getFullYear()
    + '-' + ('0' + (d.getMonth() + 1)).slice(-2)
    + '-' + ('0' + d.getDate()).slice(-2);
}

function parseYmd(s) {
  var p = String(s).split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}

function shiftYmd(s, days) {
  var d = parseYmd(s);
  if (isNaN(d.getTime())) d = new Date();
  d.setDate(d.getDate() + days);
  return ymd(d);
}

function clockOf(s) {
  if (!s) return '';
  var d = new Date(s);
  if (!isNaN(d.getTime())) {
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  var m = /(\d{1,2}:\d{2})/.exec(String(s));
  return m ? m[1] : String(s);
}

function fullDateTime(s) {
  if (!s) return '-';
  var d = new Date(s);
  if (isNaN(d.getTime())) return String(s);
  return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear()
    + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
}

function laoDate(s) {
  if (s === 'all') return 'ທຸກວັນທີ';
  return parseYmd(s).toLocaleDateString('lo-LA', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });
}

function picTag(src, alt) {
  if (!src) return NO_PIC;
  return '<img src="' + esc(src) + '" alt="' + esc(alt || '') + '" loading="lazy" onerror="this.parentNode.innerHTML=NO_PIC">';
}

/* ---------- ສ້າງຂໍ້ມູນບິນຕົວຢ່າງ (Demo Orders) ---------- */
function initDemoOrders() {
  var now = new Date();
  var dToday = new Date(now.getTime() - 2 * 3600 * 1000);
  var dYesterday = new Date(now); dYesterday.setDate(now.getDate() - 1); dYesterday.setHours(15, 30, 0, 0);
  var d3Days = new Date(now); d3Days.setDate(now.getDate() - 3); d3Days.setHours(11, 20, 0, 0);

  DEMO_ORDERS = [
    {
      orderId: 'INV-' + ymd(dToday).replace(/-/g, '') + '-001',
      time: dToday.toISOString(),
      dateYmd: ymd(dToday),
      table: 'ໂຕະ 01',
      payment: 'ເງິນສົດ',
      total: 50000,
      received: 50000,
      change: 0,
      cashier: 'admin',
      items: [{ name: 'ໝີ່ເຫຼືອງ', price: 50000, qty: 1 }]
    },
    {
      orderId: 'INV-' + ymd(dYesterday).replace(/-/g, '') + '-002',
      time: dYesterday.toISOString(),
      dateYmd: ymd(dYesterday),
      table: 'ໂຕະ 03',
      payment: 'ໂອນເງິນ',
      total: 80000,
      received: 80000,
      change: 0,
      cashier: 'admin',
      items: [
        { name: 'ກາເຟເຢັນ (Iced Coffee)', price: 25000, qty: 2 },
        { name: 'ເຂົ້າໜົມປັງ ປາເຕ້', price: 30000, qty: 1 }
      ]
    },
    {
      orderId: 'INV-' + ymd(d3Days).replace(/-/g, '') + '-003',
      time: d3Days.toISOString(),
      dateYmd: ymd(d3Days),
      table: 'ຝາກກັບບ້ານ',
      payment: 'ເງິນສົດ',
      total: 54000,
      received: 100000,
      change: 46000,
      cashier: 'admin',
      items: [
        { name: 'ຊານົມໄຂ່ມຸກ (Bubble Tea)', price: 22000, qty: 2 },
        { name: 'ນ້ຳດື່ມບໍລິສຸດ 500ml', price: 5000, qty: 2 }
      ]
    }
  ];
}

/* ---------- ເຂົ້າສູ່ລະບົບ / ອອກຈາກລະບົບ (Admin & Staff) ---------- */
var SESSION_KEY = 'pos.session';
var AUTH_KEY = 'pos.auth';
var USERS_KEY = 'pos.users';
var USERS = [];

function getDefaultUsers() {
  var adminUser = 'admin';
  var adminPass = '1234';
  try {
    var oldRaw = localStorage.getItem(AUTH_KEY);
    var oldObj = oldRaw ? JSON.parse(oldRaw) : null;
    if (oldObj && oldObj.user && oldObj.pass) {
      adminUser = oldObj.user;
      adminPass = oldObj.pass;
    }
  } catch (e) {}
  return [
    { username: adminUser, name: 'Admin', password: adminPass, role: 'admin' },
    { username: 'staff', name: 'ພະນັກງານ 1', password: '1234', role: 'staff' }
  ];
}

function loadUsers() {
  try {
    var raw = localStorage.getItem(USERS_KEY);
    var arr = raw ? JSON.parse(raw) : null;
    if (Array.isArray(arr) && arr.length > 0) {
      USERS = arr;
      return USERS;
    }
  } catch (e) {}
  USERS = getDefaultUsers();
  saveUsers();
  return USERS;
}

function saveUsers() {
  try { localStorage.setItem(USERS_KEY, JSON.stringify(USERS)); } catch (e) {}
}

function syncUsersFromSupabase() {
  if (!IS_ONLINE || !SUPABASE_CLIENT) return;
  SUPABASE_CLIENT.from('staff_users').select('*').order('created_at', { ascending: true })
    .then(function (res) {
      if (res.error || !res.data || !res.data.length) return;
      var remoteUsers = res.data.map(function (r) {
        return {
          username: r.username,
          name: r.display_name || r.username,
          password: r.password,
          role: r.role === 'admin' ? 'admin' : 'staff'
        };
      });

      // Keep any locally-created unsynced users and push them up to Supabase so nothing is ever lost
      var unsynced = (USERS || []).filter(function (localU) {
        return localU._unsynced && !remoteUsers.some(function (ru) {
          return ru.username.toLowerCase() === localU.username.toLowerCase();
        });
      });

      unsynced.forEach(function (u) {
        remoteUsers.push(u);
        upsertUserToSupabase(u);
      });

      USERS = remoteUsers;
      saveUsers();
      renderUsersTable();
    })
    .catch(function (err) {
      console.error('syncUsersFromSupabase error:', err);
    });
}

function upsertUserToSupabase(u) {
  if (!IS_ONLINE || !SUPABASE_CLIENT) return Promise.resolve(false);
  return SUPABASE_CLIENT.from('staff_users').upsert([{
    username: u.username,
    display_name: u.name,
    password: u.password,
    role: u.role
  }], { onConflict: 'username' })
    .then(function (res) {
      if (res.error) {
        console.error('Supabase staff_users upsert error:', res.error);
        toast('ບັນທຶກໃນເຄື່ອງແລ້ວ ແຕ່ຊິ້ງຂຶ້ນ Supabase ບໍ່ສຳເລັດ: ' + res.error.message, 'err');
        return false;
      }
      if (u._unsynced) {
        delete u._unsynced;
        saveUsers();
      }
      return true;
    })
    .catch(function (err) {
      console.error('Supabase staff_users upsert exception:', err);
      return false;
    });
}

function deleteUserFromSupabase(username) {
  if (!IS_ONLINE || !SUPABASE_CLIENT) return Promise.resolve(false);
  return SUPABASE_CLIENT.from('staff_users').delete().eq('username', username)
    .then(function (res) {
      if (res.error) {
        console.error('Supabase staff_users delete error:', res.error);
        return false;
      }
      return true;
    })
    .catch(function () { return false; });
}

function saveSession() {
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(ME)); } catch (e) { }
}

function loadSession() {
  try {
    var raw = localStorage.getItem(SESSION_KEY);
    var s = raw ? JSON.parse(raw) : null;
    return s && s.username ? s : null;
  } catch (e) { return null; }
}

function clearSession() {
  try { localStorage.removeItem(SESSION_KEY); } catch (e) { }
}

function applyRolePermissions() {
  var isAdmin = ME && ME.role === 'admin';
  document.querySelectorAll('.side-nav button[data-tab]').forEach(function (b) {
    var t = b.dataset.tab;
    if (t === 'menu' || t === 'settings') {
      b.hidden = !isAdmin;
      b.style.display = isAdmin ? '' : 'none';
    } else {
      b.hidden = false;
      b.style.display = '';
    }
  });
}

$('login-password-toggle').addEventListener('click', function () {
  var input = $('login-password');
  var show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  this.setAttribute('aria-pressed', show ? 'true' : 'false');
  this.setAttribute('aria-label', show ? 'ເຊື່ອງລະຫັດຜ່ານ' : 'ສະແດງລະຫັດຜ່ານ');
  input.focus();
});

$('login-form').addEventListener('submit', function (e) {
  e.preventDefault();
  var err = $('login-error');
  err.textContent = '';

  var u = $('login-username').value.trim();
  var p = $('login-password').value;

  if (!u || !p) {
    err.textContent = 'ກະລຸນາປ້ອນຊື່ຜູ້ໃຊ້ ແລະ ລະຫັດຜ່ານ';
    return;
  }

  if (!USERS.length) loadUsers();
  var found = USERS.filter(function (acc) {
    return acc.username.toLowerCase() === u.toLowerCase() && acc.password === p;
  })[0];

  if (!found) {
    err.textContent = 'ຊື່ຜູ້ໃຊ້ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ';
    return;
  }

  var loginBtn = $('login-btn');
  setBtnLoading(loginBtn, true, 'ກຳລັງເຂົ້າສູ່ລະບົບ…');
  setTimeout(function () {
    setBtnLoading(loginBtn, false);
    ME = { username: found.username, name: found.name || found.username, role: found.role || 'staff' };
    saveSession();
    enterApp(false);
  }, 350);
});

function enterApp(silent) {
  document.body.classList.remove('guest');
  var displayName = ME.name || ME.username;
  $('me-name').textContent = displayName;
  $('me-role').textContent = ME.role === 'admin' ? 'ຜູ້ດູແລລະບົບ' : 'ພະນັກງານ';
  $('me-initial').textContent = String(displayName || '?').charAt(0).toUpperCase();

  applyRolePermissions();
  showTab('pos');

  $('login-error').textContent = '';
  if ($('login-form')) $('login-form').reset();
  if (!silent) toast('ເຂົ້າສູ່ລະບົບສຳເລັດ (' + displayName + ')');

  initSupabaseFromStorage();
  renderUsersTable();
}

$('logout-btn').addEventListener('click', function () {
  clearSession();
  ME = null;
  CART = [];
  ORDERS = [];
  ORDERS_DATE = '';
  CATEGORY = 'all';
  setPayment('ເງິນສົດ');
  $('table-no').value = '';
  if ($('login-form')) $('login-form').reset();
  $('login-username').value = '';
  $('login-password').value = '';
  $('login-password').type = 'password';
  $('login-password-toggle').setAttribute('aria-pressed', 'false');
  $('login-error').textContent = '';
  document.body.classList.add('guest');
  showTab('pos');
  renderCats();
  renderBill();
  renderGrid();
});

/* ---------- ການເຊື່ອມຕໍ່ Supabase & Settings ---------- */
function showSettingsPane(paneId) {
  document.querySelectorAll('#settings-nav button[data-spane]').forEach(function (b) {
    b.classList.toggle('on', b.dataset.spane === paneId);
  });
  document.querySelectorAll('.settings-pane').forEach(function (p) {
    p.hidden = p.id !== 'spane-' + paneId;
  });
}

document.querySelectorAll('#settings-nav button[data-spane]').forEach(function (b) {
  b.addEventListener('click', function () { showSettingsPane(b.dataset.spane); });
});

function loadShopSettings() {
  try {
    var saved = localStorage.getItem('pos_shop_info');
    if (saved) {
      var parsed = JSON.parse(saved);
      SHOP_INFO = Object.assign({}, SHOP_INFO, parsed);
    }
    var savedVat = localStorage.getItem('pos_vat_rate');
    if (savedVat !== null) {
      SHOP_INFO.vatRate = Number(savedVat);
    }
    var savedVatOn = localStorage.getItem('pos_vat_enabled');
    if (savedVatOn !== null) {
      SHOP_INFO.vatEnabled = savedVatOn === 'true';
    } else if (SHOP_INFO.vatEnabled === undefined) {
      SHOP_INFO.vatEnabled = true;
    }
    var savedQr = localStorage.getItem('pos_bank_qr');
    if (savedQr) SHOP_INFO.bankQr = savedQr;
  } catch (e) {}

  VAT_RATE = SHOP_INFO.vatEnabled ? ((Number(SHOP_INFO.vatRate) || 0) / 100) : 0;

  if ($('cfg-shop-name')) $('cfg-shop-name').value = SHOP_INFO.name || '';
  if ($('cfg-shop-phone')) $('cfg-shop-phone').value = SHOP_INFO.phone || '';
  if ($('cfg-shop-address')) $('cfg-shop-address').value = SHOP_INFO.address || '';
  if ($('cfg-shop-tin')) $('cfg-shop-tin').value = SHOP_INFO.tin || '';
  if ($('cfg-vat-rate')) $('cfg-vat-rate').value = SHOP_INFO.vatRate;
  if ($('cfg-vat-enabled')) $('cfg-vat-enabled').checked = SHOP_INFO.vatEnabled !== false;
  if ($('cfg-paper-size')) $('cfg-paper-size').value = SHOP_INFO.paperSize || '80mm';
  if ($('cfg-receipt-footer')) $('cfg-receipt-footer').value = SHOP_INFO.receiptFooter || 'ຂໍຂອບໃຈ ທີ່ມາໃຊ້ບໍລິການ';
  if ($('cfg-shop-hours')) $('cfg-shop-hours').value = SHOP_INFO.hours || 'ເປີດບໍລິການທຸກໆມື້ ເລີ່ມເວລາ 07:30 - 21:00 ໂມງ';

  applyReceiptSettings();
  updateSettingsQrUI();
  updateVatLabels();
}

function applyReceiptSettings() {
  var area = $('receipt-print-area');
  if (area) area.style.width = SHOP_INFO.paperSize === '58mm' ? '58mm' : '80mm';
  var footerEl = $('p-footer');
  if (footerEl) footerEl.textContent = SHOP_INFO.receiptFooter || 'ຂໍຂອບໃຈ ທີ່ມາໃຊ້ບໍລິການ';
  var hoursEl = $('p-hours');
  if (hoursEl) hoursEl.textContent = SHOP_INFO.hours || 'ເປີດບໍລິການທຸກໆມື້ ເລີ່ມເວລາ 07:30 - 21:00 ໂມງ';
}

function updateVatLabels() {
  var pct = SHOP_INFO.vatEnabled ? SHOP_INFO.vatRate : 0;
  if ($('sum-vat-label')) $('sum-vat-label').textContent = 'ພາສີມູນຄ່າເພີ່ມ (' + pct + '%)';
}

function updateSettingsQrUI() {
  var box = $('cfg-qr-preview');
  var clearBtn = $('clear-qr-btn');
  if (!box) return;
  if (SHOP_INFO.bankQr) {
    box.innerHTML = '<img src="' + esc(SHOP_INFO.bankQr) + '" alt="Bank QR">';
    if (clearBtn) clearBtn.hidden = false;
  } else {
    box.innerHTML = 'ບໍ່ມີຮູບ QR';
    if (clearBtn) clearBtn.hidden = true;
  }
}

function updateDbStatusUI(connected) {
  IS_ONLINE = connected;
  var dot = $('db-status-dot');
  var txt = $('db-status-text');
  if (dot) dot.className = 'status-dot' + (connected ? ' online' : '');
  if (txt) txt.textContent = connected ? 'Supabase Cloud (ອອນລາຍ)' : 'ໂໝດທົດລອງ (Demo)';
}

var DEFAULT_SUPABASE_URL = 'https://ywregdnjroribpjkoklh.supabase.co';
var DEFAULT_SUPABASE_KEY = 'sb_publishable_sNKgcdfvh6ONal9QPO9XmA_SXE2pvSt';

function initSupabaseFromStorage() {
  var isDemoForced = localStorage.getItem('pos_demo_mode') === 'true';
  var savedUrl = localStorage.getItem('supabase_url') || '';
  var savedKey = localStorage.getItem('supabase_key') || '';

  // Auto-migrate from old Sydney project to new Singapore project
  if (savedUrl === 'https://smwardpgisbuoddawfqu.supabase.co') {
    savedUrl = DEFAULT_SUPABASE_URL;
    savedKey = DEFAULT_SUPABASE_KEY;
    localStorage.setItem('supabase_url', savedUrl);
    localStorage.setItem('supabase_key', savedKey);
  }

  var url = savedUrl || (isDemoForced ? '' : DEFAULT_SUPABASE_URL);
  var key = savedKey || (isDemoForced ? '' : DEFAULT_SUPABASE_KEY);
  if ($('cfg-supabase-url')) $('cfg-supabase-url').value = url;
  if ($('cfg-supabase-key')) $('cfg-supabase-key').value = key;

  if (!isDemoForced && url && key && window.supabase) {
    connectToSupabase(url, key, false);
  } else {
    updateDbStatusUI(false);
    loadMenu();
  }
}

function connectToSupabase(url, key, showNotify) {
  if (!url || !key) {
    toast('ກະລຸນາໃສ່ URL ແລະ Key ໃຫ້ຄົບຖ້ວນ', 'err');
    return;
  }
  var saveSupBtn = $('save-supabase-btn');
  if (showNotify) setBtnLoading(saveSupBtn, true, 'ກຳລັງເຊື່ອມຕໍ່…');
  try {
    SUPABASE_CLIENT = window.supabase.createClient(url, key);
    SUPABASE_CLIENT.from('products').select('id').limit(1).then(function (res) {
      if (res.error) throw res.error;
      localStorage.removeItem('pos_demo_mode');
      localStorage.setItem('supabase_url', url);
      localStorage.setItem('supabase_key', key);
      updateDbStatusUI(true);
      if (showNotify) {
        setBtnLoading(saveSupBtn, false);
        toast('ເຊື່ອມຕໍ່ Supabase ສຳເລັດ!');
      }
      loadMenu();
      syncUsersFromSupabase();
    }).catch(function (err) {
      console.error(err);
      updateDbStatusUI(false);
      if (showNotify) {
        setBtnLoading(saveSupBtn, false);
        toast('ເຊື່ອມຕໍ່ Supabase ລົ້ມເຫຼວ: ' + (err.message || err), 'err');
      }
      loadMenu();
    });
  } catch (err) {
    updateDbStatusUI(false);
    if (showNotify) {
      setBtnLoading(saveSupBtn, false);
      toast('URL ຫຼື Key ບໍ່ຖືກຕ້ອງ', 'err');
    }
    loadMenu();
  }
}

$('supabase-form').addEventListener('submit', function (e) {
  e.preventDefault();
  connectToSupabase($('cfg-supabase-url').value.trim(), $('cfg-supabase-key').value.trim(), true);
});

$('demo-mode-btn').addEventListener('click', function () {
  localStorage.setItem('pos_demo_mode', 'true');
  localStorage.removeItem('supabase_url');
  localStorage.removeItem('supabase_key');
  SUPABASE_CLIENT = null;
  updateDbStatusUI(false);
  toast('ປ່ຽນເປັນໂໝດທົດລອງ (Demo) ແລ້ວ');
  loadMenu();
});

$('shop-form').addEventListener('submit', function (e) {
  e.preventDefault();
  SHOP_INFO.name = $('cfg-shop-name').value.trim() || 'Café Phasouk';
  SHOP_INFO.phone = $('cfg-shop-phone').value.trim() || '';
  SHOP_INFO.address = $('cfg-shop-address').value.trim() || '';
  SHOP_INFO.tin = $('cfg-shop-tin') ? $('cfg-shop-tin').value.trim() : '';
  localStorage.setItem('pos_shop_info', JSON.stringify(SHOP_INFO));
  toast('ບັນທຶກຂໍ້ມູນຮ້ານສຳເລັດ');
});

if ($('save-tax-btn')) {
  $('save-tax-btn').addEventListener('click', function () {
    SHOP_INFO.vatEnabled = $('cfg-vat-enabled') ? $('cfg-vat-enabled').checked : true;
    SHOP_INFO.vatRate = Math.max(0, Math.min(100, Number($('cfg-vat-rate').value || 0)));
    VAT_RATE = SHOP_INFO.vatEnabled ? (SHOP_INFO.vatRate / 100) : 0;

    localStorage.setItem('pos_vat_rate', String(SHOP_INFO.vatRate));
    localStorage.setItem('pos_vat_enabled', String(SHOP_INFO.vatEnabled));
    localStorage.setItem('pos_shop_info', JSON.stringify(SHOP_INFO));

    updateVatLabels();
    renderBill();
    toast('ບັນທຶກການຕັ້ງຄ່າພາສີ VAT ສຳເລັດ');
  });
}

/* ---------- ຈັດການບັນຊີພະນັກງານ (Admin / Staff Management) ---------- */
function resetUserForm() {
  if (!$('user-form')) return;
  $('user-form').reset();
  $('usr-edit-orig').value = '';
  $('usr-username').disabled = false;
  if ($('usr-password')) $('usr-password').type = 'password';
  if ($('usr-password-toggle')) {
    $('usr-password-toggle').setAttribute('aria-pressed', 'false');
    $('usr-password-toggle').setAttribute('aria-label', 'ສະແດງລະຫັດຜ່ານ');
  }
  $('usr-save-btn').textContent = '+ ເພີ່ມພະນັກງານ';
  $('usr-cancel-btn').hidden = true;
}

if ($('usr-password-toggle')) {
  $('usr-password-toggle').addEventListener('click', function () {
    var input = $('usr-password');
    if (!input) return;
    var show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    this.setAttribute('aria-pressed', show ? 'true' : 'false');
    this.setAttribute('aria-label', show ? 'ເຊື່ອງລະຫັດຜ່ານ' : 'ສະແດງລະຫັດຜ່ານ');
    input.focus();
  });
}

function renderUsersTable() {
  var body = $('users-rows');
  if (!body) return;
  if (!USERS.length) loadUsers();

  if ($('users-count')) $('users-count').textContent = USERS.length + ' ບັນຊີ';

  body.innerHTML = USERS.map(function (u) {
    var isAdmin = u.role === 'admin';
    var isMe = ME && ME.username.toLowerCase() === u.username.toLowerCase();
    return '<tr>'
      + '<td class="l t-name">' + esc(u.username) + (isMe ? ' <small style="color:var(--muted)">(ທ່ານ)</small>' : '') + '</td>'
      + '<td class="l">' + esc(u.name || u.username) + '</td>'
      + '<td><span class="pill ' + (isAdmin ? 'p-admin' : 'p-staff') + '">' + (isAdmin ? 'ຜູ້ດູແລລະບົບ' : 'ພະນັກງານ') + '</span></td>'
      + '<td><span class="acts">'
      + '<button type="button" class="mini" data-uact="edit" data-u="' + esc(u.username) + '">ແກ້ໄຂ</button>'
      + (!isMe ? '<button type="button" class="mini danger" data-uact="del" data-u="' + esc(u.username) + '">ລົບ</button>' : '')
      + '</span></td></tr>';
  }).join('');

  body.querySelectorAll('button[data-uact]').forEach(function (b) {
    b.addEventListener('click', function () {
      var targetU = b.dataset.u;
      var item = USERS.filter(function (x) { return x.username === targetU; })[0];
      if (!item) return;

      if (b.dataset.uact === 'edit') {
        $('usr-edit-orig').value = item.username;
        $('usr-username').value = item.username;
        $('usr-username').disabled = true;
        $('usr-fullname').value = item.name || item.username;
        $('usr-password').value = item.password;
        $('usr-role').value = item.role || 'staff';
        $('usr-save-btn').textContent = 'ບັນທຶກການແກ້ໄຂ';
        $('usr-cancel-btn').hidden = false;
        $('usr-fullname').focus();
      } else if (b.dataset.uact === 'del') {
        var admins = USERS.filter(function (x) { return x.role === 'admin'; });
        if (item.role === 'admin' && admins.length <= 1) {
          toast('ບໍ່ສາມາດລົບຜູ້ດູແລລະບົບ (Admin) ຄົນສຸດທ້າຍໄດ້', 'err');
          return;
        }
        USERS = USERS.filter(function (x) { return x.username !== targetU; });
        saveUsers();
        deleteUserFromSupabase(targetU);
        renderUsersTable();
        toast('ລົບບັນຊີ "' + targetU + '" ແລ້ວ');
      }
    });
  });
}

if ($('usr-cancel-btn')) {
  $('usr-cancel-btn').addEventListener('click', resetUserForm);
}

if ($('user-form')) {
  $('user-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var orig = $('usr-edit-orig').value.trim();
    var username = $('usr-username').value.trim();
    var fullname = $('usr-fullname').value.trim() || username;
    var password = $('usr-password').value;
    var role = $('usr-role').value === 'admin' ? 'admin' : 'staff';

    if (!username || !password) {
      toast('ກະລຸນາປ້ອນ Username ແລະ ລະຫັດຜ່ານ', 'err');
      return;
    }

    if (orig) {
      var target = USERS.filter(function (x) { return x.username === orig; })[0];
      if (target) {
        var admins = USERS.filter(function (x) { return x.role === 'admin'; });
        if (target.role === 'admin' && role !== 'admin' && admins.length <= 1) {
          toast('ຕ້ອງມີຜູ້ດູແລລະບົບ (Admin) ຢ່າງໜ້ອຍ 1 ຄົນ', 'err');
          return;
        }
        target.name = fullname;
        target.password = password;
        target.role = role;
        saveUsers();
        upsertUserToSupabase(target);
        if (ME && ME.username === target.username) {
          ME.name = target.name;
          ME.role = target.role;
          saveSession();
          $('me-name').textContent = ME.name;
          $('me-role').textContent = ME.role === 'admin' ? 'ຜູ້ດູແລລະບົບ' : 'ພະນັກງານ';
          $('me-initial').textContent = ME.name.charAt(0).toUpperCase();
        }
        toast('ອັບເດດຂໍ້ມູນ "' + target.username + '" ສຳເລັດ');
      }
    } else {
      var dup = USERS.some(function (x) { return x.username.toLowerCase() === username.toLowerCase(); });
      if (dup) {
        toast('Username "' + username + '" ມີຢູ່ໃນລະບົບແລ້ວ', 'err');
        return;
      }
      var newUser = { username: username, name: fullname, password: password, role: role, _unsynced: true };
      USERS.push(newUser);
      saveUsers();
      upsertUserToSupabase(newUser).then(function (synced) {
        if (synced) toast('ເພີ່ມພະນັກງານ "' + fullname + '" ແລະ ບັນທຶກຂຶ້ນ Cloud ສຳເລັດ');
      });
      if (!IS_ONLINE) toast('ເພີ່ມພະນັກງານ "' + fullname + '" ສຳເລັດ (ໂໝດ Demo)');
    }

    resetUserForm();
    renderUsersTable();
  });
}

if ($('save-receipt-btn')) {
  $('save-receipt-btn').addEventListener('click', function () {
    SHOP_INFO.paperSize = $('cfg-paper-size') ? $('cfg-paper-size').value : '80mm';
    SHOP_INFO.receiptFooter = $('cfg-receipt-footer') ? $('cfg-receipt-footer').value.trim() : 'ຂໍຂອບໃຈ ທີ່ມາໃຊ້ບໍລິການ';
    SHOP_INFO.hours = $('cfg-shop-hours') ? $('cfg-shop-hours').value.trim() : 'ເປີດບໍລິການທຸກໆມື້ ເລີ່ມເວລາ 07:30 - 21:00 ໂມງ';
    localStorage.setItem('pos_shop_info', JSON.stringify(SHOP_INFO));
    applyReceiptSettings();
    toast('ບັນທຶກຮູບແບບໃບບິນສຳເລັດ');
  });
}

if ($('test-print-btn')) {
  $('test-print-btn').addEventListener('click', function () {
    printReceipt({
      orderId: 'TEST-001',
      time: new Date().toISOString(),
      table: 'ທົດສອບເຄື່ອງພິມ',
      payment: 'ເງິນສົດ',
      total: 50000,
      received: 50000,
      change: 0,
      items: [{ name: 'ກາເຟເຢັນ (Iced Coffee)', price: 25000, qty: 2 }]
    });
  });
}

$('pick-qr-btn').addEventListener('click', function () { $('cfg-qr-input').click(); });
$('cfg-qr-input').addEventListener('change', function (e) {
  var file = e.target.files[0];
  if (!file) return;
  compressImage(file, 800, 0.9).then(function (dataUrl) {
    SHOP_INFO.bankQr = dataUrl;
    localStorage.setItem('pos_bank_qr', dataUrl);
    updateSettingsQrUI();
    toast('ອັບໂຫຼດຮູບ QR ທະນາຄານສຳເລັດ');
  }).catch(function (err) {
    toast(err.message, 'err');
  });
});

$('clear-qr-btn').addEventListener('click', function () {
  SHOP_INFO.bankQr = '';
  localStorage.removeItem('pos_bank_qr');
  $('cfg-qr-input').value = '';
  updateSettingsQrUI();
  toast('ລົບຮູບ QR ແລ້ວ');
});

/* ---------- ສະຫຼັບໜ້າ (Tab Navigation) ---------- */
function showTab(tab) {
  if (ME && ME.role !== 'admin' && (tab === 'menu' || tab === 'settings')) {
    tab = 'pos';
  }
  TAB = tab;
  document.querySelectorAll('.side-nav button').forEach(function (b) {
    b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  });
  ['pos', 'orders', 'menu', 'settings'].forEach(function (t) {
    $('view-' + t).hidden = t !== tab;
  });

  document.body.classList.toggle('no-bill', tab !== 'pos');

  $('cats').hidden = tab !== 'pos';
  $('bar-tools').hidden = tab === 'pos';
  $('page-title').textContent = TAB_TITLE[tab];
  $('search-box').hidden = tab === 'settings';
  $('add-menu-btn').hidden = tab !== 'menu';

  if (tab !== 'pos' && tab !== 'settings') {
    $('admin-search').placeholder = SEARCH_HINT[tab];
    $('admin-search').value = '';
    if (tab === 'orders') {
      if (ORDERS_DATE) renderOrders();
      else loadOrders(ymd(new Date()));
    } else {
      renderMenuTable();
    }
  }
}

document.querySelectorAll('.side-nav button').forEach(function (b) {
  b.addEventListener('click', function () {
    showTab(b.dataset.tab);
    setNav(false);
  });
});

/* ---------- ໂຫລດຂໍ້ມູນ (Data Fetching) ---------- */
function loadMenu() {
  if (!IS_ONLINE || !SUPABASE_CLIENT) {
    if (!MENU.length) MENU = DEMO_MENU.slice();
    renderCats();
    renderGrid();
    renderMenuTable();
    renderCatOptions();
    return Promise.resolve();
  }

  LOADING_MENU = true;
  renderGrid();
  renderMenuTable();

  return Promise.all([
    SUPABASE_CLIENT.from('categories').select('*'),
    SUPABASE_CLIENT.from('products').select('*').order('name')
  ]).then(function (results) {
    var catRes = results[0];
    var prodRes = results[1];
    if (catRes.data && catRes.data.length) CATEGORIES = catRes.data;

    var catMap = {};
    CATEGORIES.forEach(function (c) { catMap[c.id] = c.name; });

    MENU = (prodRes.data || []).map(function (p) {
      return {
        id: p.id,
        name: p.name,
        category_id: p.category_id,
        category: catMap[p.category_id] || 'ທົ່ວໄປ',
        price: Number(p.selling_price || 0),
        active: p.is_active !== false,
        image: p.image_url || ''
      };
    });
  }).catch(function (err) {
    console.error(err);
    toast('ໂຫຼດເມນູຈາກ Supabase ບໍ່ສຳເລັດ', 'err');
  }).finally(function () {
    LOADING_MENU = false;
    renderCats();
    renderGrid();
    renderMenuTable();
    renderCatOptions();
  });
}

function mapSupabaseOrder(o) {
  var items = (o.order_items || o.items || []).map(function (it) {
    return {
      name: it.product_name || it.name,
      price: Number(it.unit_price || it.price || 0),
      qty: Number(it.quantity || it.qty || 1)
    };
  });
  var pm = o.payment_method === 'cash' ? 'ເງິນສົດ' : (o.payment_method === 'qr_code' || o.payment_method === 'transfer' ? 'ໂອນເງິນ' : (o.payment_method || 'ເງິນສົດ'));
  return {
    id: o.id,
    orderId: o.order_number,
    time: o.created_at,
    dateYmd: o.created_at ? ymd(new Date(o.created_at)) : '',
    table: o.notes || 'ໃນຮ້ານ',
    payment: pm,
    total: Number(o.total_amount || 0),
    received: Number(o.received_amount || o.total_amount || 0),
    change: Number(o.change_amount || 0),
    cashier: o.cashier_name || 'Admin',
    items: items
  };
}

function loadOrders(date) {
  var next = date || ORDERS_DATE || ymd(new Date());
  ORDERS_DATE = next;
  if ($('day-date')) $('day-date').value = next === 'all' ? '' : next;

  if (!IS_ONLINE || !SUPABASE_CLIENT) {
    if (next === 'all') {
      ORDERS = DEMO_ORDERS.slice();
    } else {
      ORDERS = DEMO_ORDERS.filter(function (o) { return o.dateYmd === next; });
    }
    renderOrders();
    return Promise.resolve();
  }

  LOADING_ORDERS = true;
  renderOrders();

  var query = SUPABASE_CLIENT.from('orders').select('*, order_items(*)').order('created_at', { ascending: false });
  if (next !== 'all') {
    var startLocal = new Date(next + 'T00:00:00').toISOString();
    var endLocal = new Date(next + 'T23:59:59.999').toISOString();
    query = query.gte('created_at', startLocal).lte('created_at', endLocal);
  } else {
    query = query.limit(200);
  }

  var want = ORDERS_DATE;
  return query.then(function (res) {
    if (want !== ORDERS_DATE) return;
    if (res.error) throw res.error;
    ORDERS = (res.data || []).map(mapSupabaseOrder);
  }).catch(function (err) {
    console.error(err);
    if (want === ORDERS_DATE) toast('ໂຫຼດປະຫວັດບິນບໍ່ສຳເລັດ', 'err');
  }).finally(function () {
    if (want !== ORDERS_DATE) return;
    LOADING_ORDERS = false;
    renderOrders();
  });
}

/* ---------- ໜ້າຂາຍ (POS View) ---------- */
function renderCats() {
  var cats = [];
  MENU.forEach(function (m) {
    if (m.active && m.category && cats.indexOf(m.category) < 0) cats.push(m.category);
  });
  if (CATEGORY !== 'all' && cats.indexOf(CATEGORY) < 0) CATEGORY = 'all';

  var box = $('cats');
  box.innerHTML = '';
  ['all'].concat(cats).forEach(function (c) {
    var b = document.createElement('button');
    b.className = CATEGORY === c ? 'on' : '';
    b.textContent = c === 'all' ? 'ທັງໝົດ' : c;
    b.addEventListener('click', function () {
      CATEGORY = c;
      renderCats();
      renderGrid();
    });
    box.appendChild(b);
  });
}

function cartQty(id) {
  var line = CART.filter(function (c) { return String(c.id) === String(id); })[0];
  return line ? line.qty : 0;
}

function renderGrid() {
  var grid = $('grid');

  if (LOADING_MENU && !MENU.length) {
    grid.innerHTML = spinnerBox('ກຳລັງໂຫລດເມນູ…');
    return;
  }

  var list = MENU.filter(function (m) {
    if (!m.active) return false;
    return CATEGORY === 'all' || m.category === CATEGORY;
  }).sort(function (a, b) {
    return b.price - a.price;
  });

  if (!list.length) {
    grid.innerHTML = '<div class="empty">'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3h11a3 3 0 0 1 3 3v15H7a3 3 0 0 1-3-3z"/><path d="M18 8h2v13H7"/></svg>'
      + (MENU.length ? 'ບໍ່ມີເມນູໃນໝວດນີ້' : 'ຍັງບໍ່ມີເມນູໃນລະບົບ — ສາມາດເພີ່ມໄດ້ທີ່ໜ້າເມນູແລະລາຄາ')
      + '</div>';
    return;
  }

  grid.innerHTML = list.map(function (m) {
    var q = cartQty(m.id);
    var pic = picTag(m.image, m.name);
    return '<button type="button" class="card" data-id="' + esc(m.id) + '">'
      + '<span class="card-pic">' + pic + '</span>'
      + (q ? '<span class="card-qty">' + q + '</span>' : '')
      + '<span class="card-body">'
      + '<span class="card-name">' + esc(m.name) + '</span>'
      + '<span class="card-price">' + kip(m.price) + '</span>'
      + '</span></button>';
  }).join('');

  grid.querySelectorAll('.card').forEach(function (card) {
    card.addEventListener('click', function () { addToCart(card.dataset.id); });
  });
}

/* ---------- ແຜງບິນ (Cart) ---------- */
function addToCart(id) {
  var item = MENU.filter(function (m) { return String(m.id) === String(id); })[0];
  if (!item) return;

  var line = CART.filter(function (c) { return String(c.id) === String(id); })[0];
  if (line) line.qty++;
  else CART.push({ id: item.id, name: item.name, price: item.price, qty: 1 });

  renderBill();
  renderGrid();
}

function cartTotal() {
  return CART.reduce(function (s, c) { return s + c.price * c.qty; }, 0);
}

function renderBill() {
  var total = cartTotal();
  var pieces = CART.reduce(function (s, c) { return s + c.qty; }, 0);
  var net = total / (1 + VAT_RATE);

  $('sum-net').textContent = kip(net, 2);
  $('sum-vat').textContent = kip(total - net, 2);
  $('bill-sum').hidden = !CART.length;

  $('checkout-btn').disabled = !CART.length;
  $('checkout-btn').textContent = 'ຊຳລະເງິນ ' + kip(total);
  $('clear-cart-btn').disabled = !CART.length;

  var tag = $('cart-tag');
  tag.textContent = pieces;
  tag.classList.toggle('on', pieces > 0);

  var box = $('bill-items');
  if (!CART.length) {
    box.innerHTML = '<div class="bill-empty">'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.4 11.2a2 2 0 0 0 2 1.6h7.9a2 2 0 0 0 2-1.6L21 7H6"/></svg>'
      + 'ຍັງບໍ່ມີລາຍການ<br>ກົດທີ່ກາດເມນູເພື່ອເພີ່ມລົງໃນບິນ</div>';
    return;
  }

  box.innerHTML = CART.map(function (c, i) {
    return '<div class="bi">'
      + '<span class="bi-name">' + esc(c.name) + ' <i>×' + c.qty + '</i></span>'
      + '<span class="bi-total">' + kip(c.price * c.qty) + '</span>'
      + '<span class="bi-unit">' + kip(c.price) + ' / ໜ່ວຍ</span>'
      + '<span class="bi-qty">'
      + '<button type="button" data-act="minus" data-i="' + i + '" aria-label="ຫຼຸດຈຳນວນ"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg></button>'
      + '<b>' + c.qty + '</b>'
      + '<button type="button" data-act="plus" data-i="' + i + '" aria-label="ເພີ່ມຈຳນວນ"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>'
      + '<button type="button" class="rm" data-act="remove" data-i="' + i + '" aria-label="ເອົາອອກ"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>'
      + '</span></div>';
  }).join('');

  box.querySelectorAll('button[data-act]').forEach(function (b) {
    b.addEventListener('click', function () {
      var i = Number(b.dataset.i);
      var act = b.dataset.act;
      if (act === 'plus') {
        CART[i].qty++;
      } else if (act === 'minus') {
        CART[i].qty--;
        if (CART[i].qty <= 0) CART.splice(i, 1);
      } else {
        CART.splice(i, 1);
      }
      renderBill();
      renderGrid();
    });
  });
}

$('clear-cart-btn').addEventListener('click', function () {
  CART = [];
  renderBill();
  renderGrid();
});

function setPayment(name) {
  PAYMENT = name;
  $('bill-pay').querySelectorAll('button').forEach(function (x) {
    x.className = x.dataset.pay === name ? 'on' : '';
  });
}

$('bill-pay').querySelectorAll('button').forEach(function (b) {
  b.addEventListener('click', function () { setPayment(b.dataset.pay); });
});

/* ---------- ຊຳລະເງິນ (Checkout Modal & Submission) ---------- */
function parseFormattedNumber(val) {
  var digits = String(val || '').replace(/[^0-9]/g, '');
  return digits ? Number(digits) : 0;
}

function formatNumberInput(el) {
  if (!el) return;
  var raw = el.value;
  var cursorPos = el.selectionStart || 0;
  var digitsBefore = raw.slice(0, cursorPos).replace(/[^0-9]/g, '').length;

  var digits = raw.replace(/[^0-9]/g, '');
  if (!digits) {
    el.value = '';
    return;
  }

  var formatted = Number(digits).toLocaleString('en-US');
  el.value = formatted;

  // Restore cursor position right after the same count of digits
  var pos = 0;
  var seenDigits = 0;
  while (pos < formatted.length && seenDigits < digitsBefore) {
    if (/[0-9]/.test(formatted.charAt(pos))) seenDigits++;
    pos++;
  }
  if (el.setSelectionRange) {
    el.setSelectionRange(pos, pos);
  }
}

function openCheckoutModal() {
  if (!CART.length) return;
  var total = cartTotal();
  $('chk-total').textContent = kip(total);
  $('chk-pay-method').textContent = PAYMENT;

  var isCash = PAYMENT === 'ເງິນສົດ';
  $('chk-cash-box').hidden = !isCash;
  $('chk-qr-box').hidden = isCash;

  if (isCash) {
    $('chk-received').value = '0';
    updateCheckoutChange();
  } else {
    $('chk-qr-img').src = SHOP_INFO.bankQr || DEFAULT_QR_URL;
  }

  openModal('checkout-modal');
  if (isCash) {
    $('chk-received').focus();
    $('chk-received').select();
  }
}

function updateCheckoutChange() {
  var total = cartTotal();
  var rec = parseFormattedNumber($('chk-received').value);
  var chg = Math.max(0, rec - total);
  $('chk-change').textContent = kip(chg);
}

$('chk-received').addEventListener('input', function () {
  formatNumberInput(this);
  updateCheckoutChange();
});

if ($('quick-cash')) {
  $('quick-cash').querySelectorAll('button[data-cash]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var val = btn.dataset.cash;
      var next = 0;
      if (val === 'clear') {
        next = 0;
      } else if (val === 'exact') {
        next = cartTotal();
      } else {
        next = parseFormattedNumber($('chk-received').value) + Number(val);
      }
      $('chk-received').value = next > 0 ? next.toLocaleString('en-US') : '0';
      updateCheckoutChange();
    });
  });
}

$('checkout-btn').addEventListener('click', openCheckoutModal);

function completeCheckout(shouldPrint) {
  if (!CART.length) return;
  var total = cartTotal();
  var net = total / (1 + VAT_RATE);
  var vatAmt = total - net;
  var isCash = PAYMENT === 'ເງິນສົດ';
  var received = isCash ? parseFormattedNumber($('chk-received').value) : total;

  if (isCash && received < total) {
    toast('ຈຳນວນເງິນທີ່ຮັບມາບໍ່ພໍ', 'err');
    return;
  }

  var change = Math.max(0, received - total);
  var table = $('table-no').value.trim() || 'ຝາກກັບບ້ານ / ບໍ່ລະບຸ';
  var nowIso = new Date().toISOString();
  var orderNo = 'INV-' + Date.now().toString().slice(-6);
  var itemsCopy = CART.map(function (c) { return { id: c.id, name: c.name, price: c.price, qty: c.qty }; });

  var activeChkBtn = shouldPrint ? $('chk-confirm-print') : $('chk-confirm-no-print');
  var otherChkBtn = shouldPrint ? $('chk-confirm-no-print') : $('chk-confirm-print');
  setBtnLoading(activeChkBtn, true, 'ກຳລັງບັນທຶກບິນ…');
  if (otherChkBtn) otherChkBtn.disabled = true;

  var finalizeUI = function () {
    closeModal('checkout-modal');
    setBtnLoading(activeChkBtn, false);
    if (otherChkBtn) otherChkBtn.disabled = false;

    if (shouldPrint) {
      printReceipt({
        orderId: orderNo,
        time: nowIso,
        table: table,
        payment: PAYMENT,
        total: total,
        received: received,
        change: change,
        items: itemsCopy
      });
    }

    toast('ບັນທຶກບິນ ' + orderNo + ' ສຳເລັດແລ້ວ');
    CART = [];
    $('table-no').value = '';
    renderBill();
    renderGrid();
    loadOrders(ymd(new Date()));
  };

  if (!IS_ONLINE || !SUPABASE_CLIENT) {
    DEMO_ORDERS.unshift({
      orderId: orderNo,
      time: nowIso,
      dateYmd: ymd(new Date()),
      table: table,
      payment: PAYMENT,
      total: total,
      received: received,
      change: change,
      cashier: ME ? (ME.name || ME.username) : 'admin',
      items: itemsCopy
    });
    finalizeUI();
    return;
  }

  var orderPayload = {
    order_number: orderNo,
    subtotal: total,
    discount: 0,
    vat_rate: SHOP_INFO.vatRate,
    vat_amount: Number(vatAmt.toFixed(2)),
    total_amount: total,
    received_amount: received,
    change_amount: change,
    payment_method: isCash ? 'cash' : 'transfer',
    cashier_name: ME ? (ME.name || ME.username) : 'admin',
    notes: table,
    created_at: nowIso
  };

  SUPABASE_CLIENT.from('orders').insert([orderPayload]).select().single()
    .then(function (ordRes) {
      if (ordRes.error) throw ordRes.error;
      var newOrdId = ordRes.data.id;
      var lineItems = itemsCopy.map(function (it) {
        return {
          order_id: newOrdId,
          product_id: String(it.id).indexOf('p-') === 0 ? null : it.id,
          product_name: it.name,
          quantity: it.qty,
          unit_price: it.price,
          subtotal: it.price * it.qty
        };
      });
      return SUPABASE_CLIENT.from('order_items').insert(lineItems);
    })
    .then(function (itemsRes) {
      if (itemsRes && itemsRes.error) throw itemsRes.error;
      finalizeUI();
    })
    .catch(function (err) {
      console.error(err);
      setBtnLoading(activeChkBtn, false);
      if (otherChkBtn) otherChkBtn.disabled = false;
      toast('ບັນທຶກບິນລົ້ມເຫຼວ: ' + (err.message || err), 'err');
    });
}

$('chk-confirm-print').addEventListener('click', function () { completeCheckout(true); });
$('chk-confirm-no-print').addEventListener('click', function () { completeCheckout(false); });

/* ---------- ພິມໃບບິນ (Lao Tax Invoice Thermal Receipt) ---------- */
function num2(n) {
  return Number(n || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function receiptDateFmt(iso) {
  if (!iso) return '-';
  var d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear()
    + ' (' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ')';
}

function printReceipt(ord) {
  var total = Number(ord.total || 0);
  var net = total / (1 + VAT_RATE);
  var vat = total - net;
  var vatPct = SHOP_INFO.vatEnabled ? Number(SHOP_INFO.vatRate || 0) : 0;
  var items = ord.items || [];
  var totalUnits = items.reduce(function (s, it) { return s + Number(it.qty || 1); }, 0);
  var cashierName = ord.cashier || (ME ? (ME.name || ME.username) : 'Admin');
  var isCash = String(ord.payment || '').indexOf('ສົດ') >= 0;
  var payLabel = isCash ? 'ເງິນສົດ (Cash)' : 'ໂອນເງິນ (Transfer)';

  $('p-shop-name').textContent = SHOP_INFO.name || 'Café Phasouk';
  $('p-shop-addr').textContent = SHOP_INFO.address || 'ນະຄອນຫຼວງວຽງຈັນ, ສປປ ລາວ';
  $('p-shop-phone').textContent = 'Tel : ' + (SHOP_INFO.phone || '');

  var tinEl = $('p-shop-tin');
  if (tinEl) {
    if (SHOP_INFO.tin) {
      tinEl.textContent = 'TIN : ' + SHOP_INFO.tin;
      tinEl.hidden = false;
    } else {
      tinEl.hidden = true;
    }
  }

  if ($('p-cashier')) $('p-cashier').textContent = 'ພະນັກງານຂາຍ : ' + cashierName;
  $('p-order-id').textContent = ord.orderId;
  $('p-date').textContent = receiptDateFmt(ord.time);
  $('p-table').textContent = ord.table || 'ໃນຮ້ານ';
  $('p-pay').textContent = payLabel;

  if ($('p-total-units')) $('p-total-units').textContent = '[Total Unit ' + totalUnits + ']';
  if ($('p-vat-label')) $('p-vat-label').textContent = 'ອມພ VAT ' + vatPct.toFixed(2) + '%';

  $('p-net').textContent = num2(net);
  $('p-vat').textContent = num2(vat);
  $('p-total').textContent = num2(total);
  $('p-received').textContent = num2(ord.received !== undefined ? ord.received : total);
  $('p-change').textContent = num2(ord.change || 0);

  $('p-items').innerHTML = items.map(function (it) {
    var lineTotal = Number(it.price || 0) * Number(it.qty || 1);
    return '<div class="p-item">'
      + '<div class="p-item-name">- ' + esc(it.name) + '</div>'
      + '<div class="p-item-calc"><span>ລາຄາ ' + num2(it.price) + ' x ' + it.qty + '</span><span>' + num2(lineTotal) + '</span></div>'
      + '</div>';
  }).join('');

  applyReceiptSettings();
  window.print();
}

/* ---------- ປະຫວັດການຂາຍ (Orders History) ---------- */
$('day-date').addEventListener('change', function () {
  if (this.value) loadOrders(this.value);
  else this.value = ORDERS_DATE === 'all' ? '' : ORDERS_DATE;
});
$('day-prev').addEventListener('click', function () {
  var base = ORDERS_DATE === 'all' || !ORDERS_DATE ? ymd(new Date()) : ORDERS_DATE;
  loadOrders(shiftYmd(base, -1));
});
$('day-next').addEventListener('click', function () {
  var base = ORDERS_DATE === 'all' || !ORDERS_DATE ? ymd(new Date()) : ORDERS_DATE;
  loadOrders(shiftYmd(base, 1));
});
$('day-today').addEventListener('click', function () { loadOrders(ymd(new Date())); });
$('day-all-btn').addEventListener('click', function () { loadOrders('all'); });

$('export-csv-btn').addEventListener('click', function () {
  if (!ORDERS.length) { toast('ບໍ່ມີຂໍ້ມູນສຳລັບສົ່ງອອກ', 'err'); return; }
  var csv = '\uFEFFເລກທີບິນ,ວັນທີ-ເວລາ,ໂຕະ/ລູກຄ້າ,ວິທີຊຳລະ,ຍອດກ່ອນພາສີ,ພາສີ VAT,ຍອດລວມ\n';
  ORDERS.forEach(function (o) {
    var net = o.total / (1 + VAT_RATE);
    var vat = o.total - net;
    csv += '"' + o.orderId + '","' + fullDateTime(o.time) + '","' + (o.table || '') + '","' + o.payment + '",' + net.toFixed(2) + ',' + vat.toFixed(2) + ',' + o.total + '\n';
  });
  var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'POS_Orders_' + (ORDERS_DATE || 'all') + '.csv';
  a.click();
});

function renderOrders() {
  var today = ymd(new Date());
  var isAll = ORDERS_DATE === 'all';
  var isToday = ORDERS_DATE === today;
  var dayWord = isAll ? 'ທັງໝົດ' : (isToday ? 'ມື້ນີ້' : 'ວັນທີເລືອກ');

  $('day-date').max = today;
  $('day-next').disabled = isAll || !ORDERS_DATE || ORDERS_DATE >= today;
  $('day-today').disabled = isToday;
  $('day-label').textContent = ORDERS_DATE ? laoDate(ORDERS_DATE) : '';

  var q = TAB === 'orders' ? $('admin-search').value.trim().toLowerCase() : '';
  var list = ORDERS.filter(function (o) {
    return !q || (o.orderId + ' ' + o.table).toLowerCase().indexOf(q) >= 0;
  });

  var total = list.reduce(function (s, o) { return s + (Number(o.total) || 0); }, 0);

  $('stat-sales-label').textContent = 'ຍອດຂາຍ' + dayWord;
  $('stat-sales').textContent = kip(total);
  $('stat-count').textContent = list.length;
  $('stat-avg').textContent = kip(list.length ? total / list.length : 0);
  $('orders-head').textContent = 'ບິນ' + (isAll ? 'ທັງໝົດ' : 'ຂອງ' + dayWord);

  var body = $('orders-rows');
  if (LOADING_ORDERS && !ORDERS.length) {
    $('orders-count').textContent = '';
    body.innerHTML = '<tr><td colspan="7">' + spinnerBox('ກຳລັງໂຫລດບິນ…') + '</td></tr>';
    return;
  }

  $('orders-count').textContent = list.length + ' ບິນ';

  if (!list.length) {
    body.innerHTML = '<tr><td colspan="7"><div class="empty">'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>'
      + (ORDERS.length ? 'ບໍ່ພົບບິນທີ່ຕົງກັບການຄົ້ນຫາ' : 'ບໍ່ມີບິນຂອງ' + dayWord) + '</div></td></tr>';
    return;
  }

  body.innerHTML = list.map(function (o) {
    var itemsText = (o.items || []).map(function (it) { return it.name + ' ×' + it.qty; }).join(', ');
    var cash = String(o.payment).indexOf('ສົດ') >= 0;
    var timeDisplay = isAll ? fullDateTime(o.time) : clockOf(o.time);
    return '<tr>'
      + '<td class="l t-time" title="' + esc(fullDateTime(o.time)) + '">' + esc(timeDisplay) + '</td>'
      + '<td class="l t-id" data-view-order="' + esc(o.orderId) + '">' + esc(o.orderId) + '</td>'
      + '<td class="l c-table">' + esc(o.table) + '</td>'
      + '<td class="l c-items t-sub">' + esc(itemsText) + '</td>'
      + '<td><span class="pill ' + (cash ? 'p-cash' : 'p-trans') + '">' + esc(o.payment) + '</span></td>'
      + '<td class="r t-money">' + kip(o.total) + '</td>'
      + '<td><span class="acts">'
      + '<button class="mini" data-view-order="' + esc(o.orderId) + '">ເບິ່ງບິນ</button>'
      + '<button class="mini" data-print-order="' + esc(o.orderId) + '">ພິມ</button>'
      + '</span></td>'
      + '</tr>';
  }).join('');

  body.querySelectorAll('[data-view-order]').forEach(function (el) {
    el.addEventListener('click', function () { openOrderDetail(el.dataset.viewOrder); });
  });
  body.querySelectorAll('[data-print-order]').forEach(function (el) {
    el.addEventListener('click', function () {
      var ord = ORDERS.filter(function (o) { return o.orderId === el.dataset.printOrder; })[0];
      if (ord) printReceipt(ord);
    });
  });
}

function openOrderDetail(orderId) {
  var ord = ORDERS.filter(function (o) { return o.orderId === orderId; })[0];
  if (!ord) return;
  DETAIL_ORDER = ord;

  $('ord-detail-title').textContent = 'ລາຍລະອຽດບິນ #' + ord.orderId;
  $('ord-detail-time').textContent = fullDateTime(ord.time);
  $('ord-detail-table').textContent = ord.table;
  $('ord-detail-pay').textContent = ord.payment;
  $('ord-detail-cashier').textContent = ord.cashier || 'Admin';

  var net = ord.total / (1 + VAT_RATE);
  var vat = ord.total - net;
  $('ord-detail-net').textContent = kip(net, 2);
  $('ord-detail-vat').textContent = kip(vat, 2);
  $('ord-detail-total').textContent = kip(ord.total);

  $('ord-detail-items').innerHTML = (ord.items || []).map(function (it) {
    return '<tr><td class="l">' + esc(it.name) + '</td><td class="r">' + kip(it.price) + '</td><td>' + it.qty + '</td><td class="r t-money">' + kip(it.price * it.qty) + '</td></tr>';
  }).join('');

  openModal('order-modal');
}

$('ord-reprint-btn').addEventListener('click', function () {
  if (DETAIL_ORDER) printReceipt(DETAIL_ORDER);
});

/* ---------- ເມນູແລະລາຄາ (Menu Management) ---------- */
function renderCatOptions(selectedCat) {
  var all = [];
  CATEGORIES.forEach(function (c) {
    if (c && c.name && all.indexOf(c.name) < 0) all.push(c.name);
  });
  MENU.forEach(function (m) {
    if (m && m.category && all.indexOf(m.category) < 0) all.push(m.category);
  });
  if (!all.length) {
    all = ['ເຄື່ອງດື່ມ', 'ອາຫານ', 'ຂອງຫວານ'];
  }

  var sel = $('menu-category-select');
  if (!sel) return;
  var html = all.map(function (c) {
    return '<option value="' + esc(c) + '">' + esc(c) + '</option>';
  }).join('') + '<option value="__new__">+ ເພີ່ມໝວດໝູ່ໃໝ່...</option>';
  sel.innerHTML = html;

  if (selectedCat && all.indexOf(selectedCat) >= 0) {
    sel.value = selectedCat;
    $('menu-category').hidden = true;
    $('menu-category').value = '';
  } else if (selectedCat) {
    sel.value = '__new__';
    $('menu-category').hidden = false;
    $('menu-category').value = selectedCat;
  } else {
    sel.value = all[0];
    $('menu-category').hidden = true;
    $('menu-category').value = '';
  }
}

if ($('menu-category-select')) {
  $('menu-category-select').addEventListener('change', function () {
    var isNew = this.value === '__new__';
    $('menu-category').hidden = !isNew;
    if (isNew) {
      $('menu-category').value = '';
      $('menu-category').focus();
    }
  });
}

var MENU_CATEGORY = 'all';

function renderMenuCats() {
  var box = $('menu-cats');
  if (!box) return;

  var cats = [];
  CATEGORIES.forEach(function (c) {
    if (c && c.name && cats.indexOf(c.name) < 0) cats.push(c.name);
  });
  MENU.forEach(function (m) {
    if (m && m.category && cats.indexOf(m.category) < 0) cats.push(m.category);
  });
  if (MENU_CATEGORY !== 'all' && cats.indexOf(MENU_CATEGORY) < 0) MENU_CATEGORY = 'all';

  box.innerHTML = '';
  ['all'].concat(cats).forEach(function (c) {
    var count = c === 'all'
      ? MENU.length
      : MENU.filter(function (m) { return m.category === c; }).length;
    if (c !== 'all' && count === 0) return;

    var b = document.createElement('button');
    b.type = 'button';
    b.className = MENU_CATEGORY === c ? 'on' : '';
    b.textContent = (c === 'all' ? 'ທັງໝົດ' : c) + ' (' + count + ')';
    b.addEventListener('click', function () {
      MENU_CATEGORY = c;
      renderMenuTable();
    });
    box.appendChild(b);
  });
}

function renderMenuTable() {
  renderMenuCats();

  var body = $('menu-rows');
  if (LOADING_MENU && !MENU.length) {
    $('menu-count').textContent = '';
    body.innerHTML = '<tr><td colspan="6">' + spinnerBox('ກຳລັງໂຫລດເມນູ…') + '</td></tr>';
    return;
  }

  var q = TAB === 'menu' ? $('admin-search').value.trim().toLowerCase() : '';
  var list = MENU.filter(function (m) {
    var matchCat = MENU_CATEGORY === 'all' || m.category === MENU_CATEGORY;
    var matchQ = !q || (m.name + ' ' + m.category).toLowerCase().indexOf(q) >= 0;
    return matchCat && matchQ;
  });

  $('menu-count').textContent = list.length + ' ລາຍການ';

  if (!list.length) {
    body.innerHTML = '<tr><td colspan="6"><div class="empty">'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3h11a3 3 0 0 1 3 3v15H7a3 3 0 0 1-3-3z"/><path d="M18 8h2v13H7"/></svg>'
      + (MENU.length ? 'ບໍ່ພົບເມນູທີ່ຕົງກັບການຄົ້ນຫາ' : 'ຍັງບໍ່ມີເມນູໃນລະບົບ') + '</div></td></tr>';
    return;
  }

  // Group items by category for clean, organized viewing
  var groupOrder = [];
  var groups = {};
  list.forEach(function (m) {
    var catName = m.category || 'ທົ່ວໄປ';
    if (!groups[catName]) {
      groups[catName] = [];
      groupOrder.push(catName);
    }
    groups[catName].push(m);
  });

  var rowsHtml = '';
  groupOrder.forEach(function (catName) {
    var items = groups[catName].slice().sort(function (a, b) { return b.price - a.price; });
    rowsHtml += '<tr class="cat-group-row"><td colspan="6">'
      + esc(catName)
      + '<span class="cat-group-badge">' + items.length + ' ລາຍການ</span>'
      + '</td></tr>';

    items.forEach(function (m) {
      var pic = picTag(m.image, m.name);
      rowsHtml += '<tr>'
        + '<td class="c-img"><span class="t-pic">' + pic + '</span></td>'
        + '<td class="l t-name">' + esc(m.name) + '</td>'
        + '<td class="l c-cat t-sub">' + esc(m.category) + '</td>'
        + '<td class="r t-money">' + kip(m.price) + '</td>'
        + '<td><span class="pill ' + (m.active ? 'p-on' : 'p-off') + '">' + (m.active ? 'ເປີດຂາຍ' : 'ປິດຂາຍ') + '</span></td>'
        + '<td><span class="acts">'
        + '<button class="mini" data-act="edit" data-id="' + esc(m.id) + '">ແກ້ໄຂ</button>'
        + '<button class="mini ' + (m.active ? 'warn' : 'go') + '" data-act="toggle" data-id="' + esc(m.id) + '">' + (m.active ? 'ປິດຂາຍ' : 'ເປີດຂາຍ') + '</button>'
        + '<button class="mini danger" data-act="delete" data-id="' + esc(m.id) + '">ລົບ</button>'
        + '</span></td></tr>';
    });
  });

  body.innerHTML = rowsHtml;

  body.querySelectorAll('button[data-act]').forEach(function (b) {
    b.addEventListener('click', function () {
      var item = MENU.filter(function (m) { return String(m.id) === b.dataset.id; })[0];
      if (!item) return;
      if (b.dataset.act === 'edit') openMenuForm(item);
      else if (b.dataset.act === 'delete') askDeleteMenu(item);
      else toggleActive(item);
    });
  });
}

$('admin-search').addEventListener('input', function () {
  if (TAB === 'orders') renderOrders();
  else if (TAB === 'menu') renderMenuTable();
});

function setPreview(src) {
  $('image-preview').innerHTML = src ? picTag(src, 'ຕົວຢ່າງຮູບເມນູ') : 'ບໍ່ມີຮູບ';
  $('clear-image-btn').hidden = !src;
}

function openMenuForm(item) {
  $('menu-form').reset();
  PENDING_IMAGE = null;
  CLEAR_IMAGE = false;

  $('menu-id').value = item ? item.id : '';
  $('menu-name').value = item ? item.name : '';
  renderCatOptions(item ? item.category : '');
  $('menu-price').value = (item && item.price !== undefined && item.price !== '') ? Number(item.price).toLocaleString('en-US') : '';
  setPreview(item ? item.image : '');

  $('menu-modal-title').textContent = item ? 'ແກ້ໄຂເມນູ — ' + item.name : 'ເພີ່ມເມນູ';

  openModal('menu-modal');
  $('menu-name').focus();
}

$('add-menu-btn').addEventListener('click', function () { openMenuForm(null); });
$('pick-image-btn').addEventListener('click', function () { $('menu-image-input').click(); });

function compressImage(file, maxPx, quality) {
  var LIMIT = maxPx || 900;
  var Q = quality || 0.82;
  return new Promise(function (resolve, reject) {
    var reader = new FileReader();
    reader.onerror = function () { reject(new Error('ອ່ານໄຟລ໌ຮູບບໍ່ສຳເລັດ')); };
    reader.onload = function (ev) {
      var img = new Image();
      img.onerror = function () { reject(new Error('ໄຟລ໌ນີ້ບໍ່ແມ່ນຮູບພາບ')); };
      img.onload = function () {
        var scale = Math.min(1, LIMIT / Math.max(img.width, img.height));
        var canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', Q));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

$('menu-image-input').addEventListener('change', function (e) {
  var file = e.target.files[0];
  if (!file) return;
  compressImage(file, 600, 0.85)
    .then(function (dataUrl) {
      PENDING_IMAGE = dataUrl;
      CLEAR_IMAGE = false;
      setPreview(PENDING_IMAGE);
    })
    .catch(function (err) {
      $('menu-image-input').value = '';
      toast(err.message, 'err');
    });
});

$('clear-image-btn').addEventListener('click', function () {
  PENDING_IMAGE = null;
  CLEAR_IMAGE = true;
  $('menu-image-input').value = '';
  setPreview('');
});

function ensureCategoryId(catName) {
  var found = CATEGORIES.filter(function (c) { return c.name === catName; })[0];
  if (found) return Promise.resolve(found.id);
  if (!IS_ONLINE || !SUPABASE_CLIENT) {
    var localId = 'cat-' + Date.now();
    CATEGORIES.push({ id: localId, name: catName });
    return Promise.resolve(localId);
  }
  return SUPABASE_CLIENT.from('categories').insert([{ name: catName }]).select().single()
    .then(function (res) {
      if (res.error) throw res.error;
      CATEGORIES.push(res.data);
      return res.data.id;
    });
}

$('menu-price').addEventListener('input', function () {
  formatNumberInput(this);
});

$('menu-form').addEventListener('submit', function (e) {
  e.preventDefault();

  var id = $('menu-id').value;
  var name = $('menu-name').value.trim();
  var selCat = $('menu-category-select') ? $('menu-category-select').value : '__new__';
  var category = (selCat === '__new__') ? $('menu-category').value.trim() : selCat;
  var priceRaw = $('menu-price').value.replace(/[^0-9]/g, '');
  var price = Number(priceRaw);

  if (!name || !category || priceRaw === '' || !(price >= 0)) {
    toast('ກະລຸນາປ້ອນຊື່ເມນູ, ໝວດໝູ່ ແລະ ລາຄາໃຫ້ຄົບຖ້ວນ', 'err');
    return;
  }

  var existing = MENU.filter(function (m) { return String(m.id) === String(id); })[0];
  var finalImg = PENDING_IMAGE ? PENDING_IMAGE : (CLEAR_IMAGE ? '' : (existing ? existing.image : ''));

  var btn = $('menu-save-btn');
  setBtnLoading(btn, true, 'ກຳລັງບັນທຶກ…');

  ensureCategoryId(category).then(function (catId) {
    if (!IS_ONLINE || !SUPABASE_CLIENT) {
      if (existing) {
        existing.name = name;
        existing.category = category;
        existing.category_id = catId;
        existing.price = price;
        existing.image = finalImg;
      } else {
        MENU.push({
          id: 'p-' + Date.now(),
          name: name,
          category: category,
          category_id: catId,
          price: price,
          active: true,
          image: finalImg
        });
      }
      return;
    }

    var row = {
      name: name,
      category_id: catId,
      selling_price: price,
      image_url: finalImg || null,
      is_active: existing ? existing.active : true,
      stock_qty: 100
    };

    if (existing) {
      return SUPABASE_CLIENT.from('products').update(row).eq('id', existing.id).then(function (r) {
        if (r.error) throw r.error;
      });
    } else {
      return SUPABASE_CLIENT.from('products').insert([row]).then(function (r) {
        if (r.error) throw r.error;
      });
    }
  }).then(function () {
    closeModal('menu-modal');
    toast((existing ? 'ແກ້ໄຂເມນູ "' : 'ເພີ່ມເມນູ "') + name + '" ສຳເລັດແລ້ວ');
    loadMenu();
  }).catch(function (err) {
    console.error(err);
    toast('ບັນທຶກບໍ່ສຳເລັດ: ' + (err.message || err), 'err');
  }).finally(function () {
    setBtnLoading(btn, false);
  });
});

function toggleActive(item) {
  var nextState = !item.active;
  if (!IS_ONLINE || !SUPABASE_CLIENT) {
    item.active = nextState;
    toast((nextState ? 'ເປີດຂາຍ "' : 'ປິດຂາຍ "') + item.name + '" ແລ້ວ');
    renderCats();
    renderGrid();
    renderMenuTable();
    return;
  }

  SUPABASE_CLIENT.from('products').update({ is_active: nextState }).eq('id', item.id)
    .then(function (res) {
      if (res.error) throw res.error;
      toast((nextState ? 'ເປີດຂາຍ "' : 'ປິດຂາຍ "') + item.name + '" ແລ້ວ');
      loadMenu();
    })
    .catch(function (err) { toast('ອັບເດດບໍ່ສຳເລັດ: ' + (err.message || err), 'err'); });
}

var DELETE_TARGET = null;

function askDeleteMenu(item) {
  DELETE_TARGET = item;
  $('delete-name').textContent = item.name;
  openModal('delete-modal');
}

$('delete-confirm-btn').addEventListener('click', function () {
  if (!DELETE_TARGET) return;
  var item = DELETE_TARGET;
  var btn = this;
  setBtnLoading(btn, true, 'ກຳລັງລົບ…');

  var done = function () {
    setBtnLoading(btn, false);
    DELETE_TARGET = null;
    closeModal('delete-modal');
    loadMenu().then(dropMissingFromCart);
  };

  if (!IS_ONLINE || !SUPABASE_CLIENT) {
    MENU = MENU.filter(function (m) { return String(m.id) !== String(item.id); });
    toast('ລົບເມນູ "' + item.name + '" ແລ້ວ');
    done();
    return;
  }

  SUPABASE_CLIENT.from('products').delete().eq('id', item.id)
    .then(function (res) {
      if (res.error) throw res.error;
      toast('ລົບເມນູ "' + item.name + '" ແລ້ວ');
      done();
    })
    .catch(function (err) {
      toast('ລົບບໍ່ສຳເລັດ: ' + (err.message || err), 'err');
      done();
    });
});

function dropMissingFromCart() {
  var before = CART.length;
  CART = CART.filter(function (c) {
    return MENU.some(function (m) { return String(m.id) === String(c.id); });
  });
  if (CART.length !== before) renderBill();
}

/* ---------- ປຸ່ມ Refresh / ໂຫຼດຂໍ້ມູນໃໝ່ ---------- */
if ($('refresh-btn')) {
  $('refresh-btn').addEventListener('click', function () {
    var btn = this;
    if (btn.disabled) return;
    btn.disabled = true;
    btn.classList.add('is-busy');

    var jobs = [loadMenu()];
    if (TAB === 'orders' || ORDERS_DATE) jobs.push(loadOrders(ORDERS_DATE || ymd(new Date())));
    syncUsersFromSupabase();

    Promise.all(jobs).finally(function () {
      setTimeout(function () {
        btn.disabled = false;
        btn.classList.remove('is-busy');
        toast('ໂຫຼດຂໍ້ມູນຫຼ້າສຸດສຳເລັດ');
      }, 300);
    });
  });
}

/* ---------- ເລີ່ມຕົ້ນເຮັດວຽກ (Initialization) ---------- */
initDemoOrders();
loadUsers();
loadShopSettings();

// ດຶງລາຍຊື່ພະນັກງານຈາກ Supabase ລ່ວງໜ້າ (ຖ້າມີຕາຕະລາງ staff_users) ເພື່ອໃຫ້ Staff ລ໋ອກອິນໄດ້ທຸກເຄື່ອງ
(function preloadStaffFromSupabase() {
  try {
    var isDemo = localStorage.getItem('pos_demo_mode') === 'true';
    var su = localStorage.getItem('supabase_url') || '';
    var sk = localStorage.getItem('supabase_key') || '';
    if (su === 'https://smwardpgisbuoddawfqu.supabase.co') {
      su = DEFAULT_SUPABASE_URL;
      sk = DEFAULT_SUPABASE_KEY;
      localStorage.setItem('supabase_url', su);
      localStorage.setItem('supabase_key', sk);
    }
    var u = su || (isDemo ? '' : DEFAULT_SUPABASE_URL);
    var k = sk || (isDemo ? '' : DEFAULT_SUPABASE_KEY);
    if (!isDemo && u && k && window.supabase) {
      var tmpClient = window.supabase.createClient(u, k);
      tmpClient.from('staff_users').select('*').order('created_at', { ascending: true })
        .then(function (res) {
          if (!res.error && res.data && res.data.length) {
            USERS = res.data.map(function (r) {
              return {
                username: r.username,
                name: r.display_name || r.username,
                password: r.password,
                role: r.role === 'admin' ? 'admin' : 'staff'
              };
            });
            saveUsers();
          }
        }).catch(function () {});
    }
  } catch (e) {}
})();

// ບັງຄັບໃຫ້ສະແດງໜ້າເຂົ້າສູ່ລະບົບ (Login) ກ່ອນທຸກຄັ້ງເມື່ອເປີດໄຟລ໌ ຫຼື ໂຫຼດໜ້າເວັບໃໝ່
clearSession();
ME = null;
document.body.classList.add('guest');
if ($('login-form')) $('login-form').reset();

showTab('pos');
renderBill();
