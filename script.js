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
var POS_SEARCH = '';
var POS_SORT = localStorage.getItem('pos_menu_sort') || 'price-desc';
var CUSTOM_ORDER_KEY = 'pos_menu_custom_order';
var HELD_BILLS_KEY = 'pos_held_bills';
var HELD_BILLS = (function () {
  try {
    var raw = localStorage.getItem(HELD_BILLS_KEY);
    var arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
})();
var NOTE_EDIT_IDX = -1;
var CUSTOM_ORDER = (function () {
  try {
    var raw = localStorage.getItem(CUSTOM_ORDER_KEY);
    var arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch (e) { return []; }
})();
var DRAG_SRC_ID = null;
var DID_DRAG = false;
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
var TAB_TITLE = { pos: 'ຂາຍໜ້າຮ້ານ', dashboard: 'ພາບລວມ (Dashboard)', orders: 'ປະຫວັດການຂາຍ', menu: 'ເມນູແລະລາຄາ', settings: 'ການຕັ້ງຄ່າ' };
var SEARCH_HINT = { dashboard: '', orders: 'ຄົ້ນຫາເລກທີບິນ / ໂຕະ', menu: 'ຄົ້ນຫາຊື່ເມນູ / ໝວດໝູ່', settings: '' };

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

function normalizeRole(r) {
  var v = String(r || '').toLowerCase();
  if (v === 'administrator' || v === 'superadmin') return 'administrator';
  if (v === 'admin') return 'admin';
  return 'staff';
}

function isSuperAdmin(u) {
  return !!(u && normalizeRole(u.role) === 'administrator');
}

function isAdminOrAbove(u) {
  var r = u ? normalizeRole(u.role) : '';
  return r === 'administrator' || r === 'admin';
}

function roleLabel(role) {
  var r = normalizeRole(role);
  if (r === 'administrator') return 'Administrator';
  if (r === 'admin') return 'ຜູ້ດູແລລະບົບ';
  return 'ພະນັກງານ';
}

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
    { username: 'superadmin', name: 'Administrator', password: '1234', role: 'administrator' },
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
          role: normalizeRole(r.role)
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
  var canManage = isAdminOrAbove(ME);
  document.querySelectorAll('.side-nav button[data-tab]').forEach(function (b) {
    var t = b.dataset.tab;
    if (t === 'dashboard' || t === 'menu' || t === 'settings') {
      b.hidden = !canManage;
      b.style.display = canManage ? '' : 'none';
    } else {
      b.hidden = false;
      b.style.display = '';
    }
  });

  var optSuper = $('opt-role-administrator');
  if (optSuper) {
    var superAllowed = isSuperAdmin(ME);
    optSuper.hidden = !superAllowed;
    optSuper.disabled = !superAllowed;
    if (!superAllowed && $('usr-role') && $('usr-role').value === 'administrator') {
      $('usr-role').value = 'staff';
    }
  }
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
    ME = { username: found.username, name: found.name || found.username, role: normalizeRole(found.role) };
    saveSession();
    enterApp(false);
  }, 350);
});

function enterApp(silent) {
  document.body.classList.remove('guest');
  var displayName = ME.name || ME.username;
  $('me-name').textContent = displayName;
  $('me-role').textContent = roleLabel(ME.role);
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

  var meIsSuper = isSuperAdmin(ME);
  var optSuper = $('opt-role-administrator');
  if (optSuper) {
    optSuper.hidden = !meIsSuper;
    optSuper.disabled = !meIsSuper;
  }

  body.innerHTML = USERS.map(function (u) {
    var r = normalizeRole(u.role);
    var isSuper = r === 'administrator';
    var isAdmin = r === 'admin';
    var isMe = ME && ME.username.toLowerCase() === u.username.toLowerCase();
    var pillCls = isSuper ? 'p-super' : (isAdmin ? 'p-admin' : 'p-staff');
    var canEdit = meIsSuper || !isSuper;
    var canDel = !isMe && (meIsSuper || !isSuper);
    var actionsHtml = canEdit
      ? '<button type="button" class="mini" data-uact="edit" data-u="' + esc(u.username) + '">ແກ້ໄຂ</button>'
        + (canDel ? '<button type="button" class="mini danger" data-uact="del" data-u="' + esc(u.username) + '">ລົບ</button>' : '')
      : '<span style="color:var(--muted); font-size:12px;">🔒 ຈຳກັດສິດ</span>';
    return '<tr>'
      + '<td class="l t-name">' + esc(u.username) + (isMe ? ' <small style="color:var(--muted)">(ທ່ານ)</small>' : '') + '</td>'
      + '<td class="l">' + esc(u.name || u.username) + '</td>'
      + '<td><span class="pill ' + pillCls + '">' + roleLabel(r) + '</span></td>'
      + '<td><span class="acts">' + actionsHtml + '</span></td></tr>';
  }).join('');

  body.querySelectorAll('button[data-uact]').forEach(function (b) {
    b.addEventListener('click', function () {
      var targetU = b.dataset.u;
      var item = USERS.filter(function (x) { return x.username === targetU; })[0];
      if (!item) return;

      var itemRole = normalizeRole(item.role);
      if (itemRole === 'administrator' && !isSuperAdmin(ME)) {
        toast('Admin ບໍ່ສາມາດແກ້ໄຂ ຫຼື ລົບບັນຊີ Administrator ໄດ້', 'err');
        return;
      }

      if (b.dataset.uact === 'edit') {
        $('usr-edit-orig').value = item.username;
        $('usr-username').value = item.username;
        $('usr-username').disabled = true;
        $('usr-fullname').value = item.name || item.username;
        $('usr-password').value = item.password;
        $('usr-role').value = itemRole;
        $('usr-save-btn').textContent = 'ບັນທຶກການແກ້ໄຂ';
        $('usr-cancel-btn').hidden = false;
        $('usr-fullname').focus();
      } else if (b.dataset.uact === 'del') {
        var supers = USERS.filter(function (x) { return normalizeRole(x.role) === 'administrator'; });
        if (itemRole === 'administrator' && supers.length <= 1) {
          toast('ບໍ່ສາມາດລົບ Administrator ຄົນສຸດທ້າຍໄດ້', 'err');
          return;
        }
        var admins = USERS.filter(function (x) { return isAdminOrAbove(x); });
        if (isAdminOrAbove(item) && admins.length <= 1) {
          toast('ບໍ່ສາມາດລົບຜູ້ດູແລລະບົບຄົນສຸດທ້າຍໄດ້', 'err');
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
    var role = normalizeRole($('usr-role').value);

    if (!username || !password) {
      toast('ກະລຸນາປ້ອນ Username ແລະ ລະຫັດຜ່ານ', 'err');
      return;
    }

    if (role === 'administrator' && !isSuperAdmin(ME)) {
      toast('ສະເພາະ Administrator ເທົ່ານັ້ນທີ່ສາມາດກຳນົດສິດ Administrator ໄດ້', 'err');
      return;
    }

    if (orig) {
      var target = USERS.filter(function (x) { return x.username === orig; })[0];
      if (target) {
        var targetRole = normalizeRole(target.role);
        if (targetRole === 'administrator' && !isSuperAdmin(ME)) {
          toast('Admin ບໍ່ສາມາດແກ້ໄຂບັນຊີ Administrator ໄດ້', 'err');
          return;
        }
        var supers = USERS.filter(function (x) { return normalizeRole(x.role) === 'administrator'; });
        if (targetRole === 'administrator' && role !== 'administrator' && supers.length <= 1) {
          toast('ຕ້ອງມີ Administrator ຢ່າງໜ້ອຍ 1 ຄົນ', 'err');
          return;
        }
        var admins = USERS.filter(function (x) { return isAdminOrAbove(x); });
        if (isAdminOrAbove(target) && role === 'staff' && admins.length <= 1) {
          toast('ຕ້ອງມີຜູ້ດູແລລະບົບຢ່າງໜ້ອຍ 1 ຄົນ', 'err');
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
          $('me-role').textContent = roleLabel(ME.role);
          $('me-initial').textContent = ME.name.charAt(0).toUpperCase();
          applyRolePermissions();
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
  if (ME && !isAdminOrAbove(ME) && (tab === 'dashboard' || tab === 'menu' || tab === 'settings')) {
    tab = 'pos';
  }
  TAB = tab;
  document.querySelectorAll('.side-nav button').forEach(function (b) {
    b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  });
  ['pos', 'dashboard', 'orders', 'menu', 'settings'].forEach(function (t) {
    if ($('view-' + t)) $('view-' + t).hidden = t !== tab;
  });

  document.body.classList.toggle('no-bill', tab !== 'pos');

  $('cats').hidden = tab !== 'pos';
  if ($('pos-subbar')) $('pos-subbar').hidden = tab !== 'pos';
  if ($('pos-search-box')) $('pos-search-box').hidden = tab !== 'pos';
  if ($('pos-sort')) $('pos-sort').hidden = tab !== 'pos';
  $('bar-tools').hidden = tab === 'pos';
  $('page-title').textContent = TAB_TITLE[tab];
  $('search-box').hidden = tab === 'settings' || tab === 'dashboard';
  $('add-menu-btn').hidden = tab !== 'menu';

  if (tab === 'dashboard') {
    loadDashboard(DASH_RANGE);
  } else if (tab !== 'pos' && tab !== 'settings') {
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
  return CART.reduce(function (sum, c) {
    return sum + (String(c.id) === String(id) ? Number(c.qty || 0) : 0);
  }, 0);
}

function renderGrid() {
  var grid = $('grid');

  if (LOADING_MENU && !MENU.length) {
    grid.innerHTML = spinnerBox('ກຳລັງໂຫລດເມນູ…');
    return;
  }

  var canDrag = POS_SORT === 'custom' && isAdminOrAbove(ME);
  var sq = (POS_SEARCH || '').trim().toLowerCase();

  var list = MENU.filter(function (m) {
    if (!m.active) return false;
    if (CATEGORY !== 'all' && m.category !== CATEGORY) return false;
    if (sq && (String(m.name || '') + ' ' + String(m.category || '')).toLowerCase().indexOf(sq) < 0) return false;
    return true;
  }).sort(function (a, b) {
    if (POS_SORT === 'custom') {
      var ia = CUSTOM_ORDER.indexOf(String(a.id));
      var ib = CUSTOM_ORDER.indexOf(String(b.id));
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return (b.price - a.price) || String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true });
    }
    if (POS_SORT === 'price-asc') {
      return (a.price - b.price) || String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true });
    }
    if (POS_SORT === 'name-asc') {
      return String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true });
    }
    if (POS_SORT === 'img-first') {
      var hasA = a.image ? 1 : 0;
      var hasB = b.image ? 1 : 0;
      if (hasB !== hasA) return hasB - hasA;
      return String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true });
    }
    return (b.price - a.price) || String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true });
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
    return '<button type="button" class="card' + (canDrag ? ' is-draggable' : '') + '" data-id="' + esc(m.id) + '"' + (canDrag ? ' draggable="true"' : '') + '>'
      + (canDrag ? '<span class="card-grip" title="ລາກເພື່ອຍ້າຍຕຳແໜ່ງ">⋮⋮</span>' : '')
      + '<span class="card-pic">' + pic + '</span>'
      + (q ? '<span class="card-qty">' + q + '</span>' : '')
      + '<span class="card-body">'
      + '<span class="card-name">' + esc(m.name) + '</span>'
      + '<span class="card-price">' + kip(m.price) + '</span>'
      + '</span></button>';
  }).join('');

  grid.querySelectorAll('.card').forEach(function (card) {
    card.addEventListener('click', function () {
      if (DID_DRAG) { DID_DRAG = false; return; }
      addToCart(card.dataset.id);
    });

    if (canDrag) {
      card.addEventListener('dragstart', function (e) {
        DRAG_SRC_ID = String(card.dataset.id);
        DID_DRAG = true;
        card.classList.add('dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', DRAG_SRC_ID);
        }
      });
      card.addEventListener('dragover', function (e) {
        e.preventDefault();
        if (String(card.dataset.id) !== DRAG_SRC_ID) {
          card.classList.add('drag-over');
        }
      });
      card.addEventListener('dragleave', function () {
        card.classList.remove('drag-over');
      });
      card.addEventListener('drop', function (e) {
        e.preventDefault();
        card.classList.remove('drag-over');
        var targetId = String(card.dataset.id);
        if (!DRAG_SRC_ID || DRAG_SRC_ID === targetId) return;

        // Build full current ID order (visible items + any remaining items)
        var orderIds = list.map(function (m) { return String(m.id); });
        MENU.forEach(function (m) {
          var sid = String(m.id);
          if (orderIds.indexOf(sid) < 0) orderIds.push(sid);
        });

        var fromIdx = orderIds.indexOf(DRAG_SRC_ID);
        var toIdx = orderIds.indexOf(targetId);
        if (fromIdx < 0 || toIdx < 0) return;

        orderIds.splice(fromIdx, 1);
        orderIds.splice(toIdx, 0, DRAG_SRC_ID);

        CUSTOM_ORDER = orderIds;
        try { localStorage.setItem(CUSTOM_ORDER_KEY, JSON.stringify(CUSTOM_ORDER)); } catch (err) {}
        renderGrid();
        toast('ບັນທຶກລຳດັບເມນູແລ້ວ');
      });
      card.addEventListener('dragend', function () {
        card.classList.remove('dragging');
        grid.querySelectorAll('.card.drag-over').forEach(function (c) { c.classList.remove('drag-over'); });
        DRAG_SRC_ID = null;
        setTimeout(function () { DID_DRAG = false; }, 60);
      });
    }
  });
}

if ($('pos-search')) {
  $('pos-search').addEventListener('input', function () {
    POS_SEARCH = this.value || '';
    if ($('pos-search-clear')) $('pos-search-clear').hidden = !POS_SEARCH;
    renderGrid();
  });
}

if ($('pos-search-clear')) {
  $('pos-search-clear').addEventListener('click', function () {
    POS_SEARCH = '';
    if ($('pos-search')) {
      $('pos-search').value = '';
      $('pos-search').focus();
    }
    this.hidden = true;
    renderGrid();
  });
}

if ($('pos-sort')) {
  $('pos-sort').value = POS_SORT;
  $('pos-sort').addEventListener('change', function () {
    POS_SORT = this.value || 'price-desc';
    try { localStorage.setItem('pos_menu_sort', POS_SORT); } catch (e) {}
    renderGrid();
  });
}

/* ---------- ແຜງບິນ (Cart), ໝາຍເຫດ (Item Note) & ພັກບິນ (Hold Bill) ---------- */
function saveHeldBills() {
  try { localStorage.setItem(HELD_BILLS_KEY, JSON.stringify(HELD_BILLS)); } catch (e) {}
}

function updateHeldBadge() {
  var badge = $('held-count');
  if (badge) {
    badge.textContent = HELD_BILLS.length;
    badge.hidden = HELD_BILLS.length === 0;
  }
  if ($('hold-bill-btn')) {
    $('hold-bill-btn').disabled = !CART.length;
  }
}

function addToCart(id) {
  var item = MENU.filter(function (m) { return String(m.id) === String(id); })[0];
  if (!item) return;

  var line = CART.filter(function (c) { return String(c.id) === String(id) && !c.note; })[0];
  if (line) line.qty++;
  else CART.push({ id: item.id, name: item.name, price: item.price, qty: 1, note: '' });

  renderBill();
  renderGrid();
}

function cartTotal() {
  return CART.reduce(function (s, c) { return s + c.price * c.qty; }, 0);
}

function syncNoteChips() {
  var val = ($('item-note-input') ? $('item-note-input').value : '').trim();
  var parts = val ? val.split(',').map(function (s) { return s.trim(); }) : [];
  if (!$('note-chips')) return;
  $('note-chips').querySelectorAll('button[data-chip]').forEach(function (btn) {
    btn.classList.toggle('on', parts.indexOf(btn.dataset.chip) >= 0);
  });
}

function openItemNoteModal(idx) {
  var line = CART[idx];
  if (!line) return;
  NOTE_EDIT_IDX = idx;
  if ($('item-note-title')) $('item-note-title').textContent = 'ໝາຍເຫດ — ' + line.name;
  if ($('item-note-input')) $('item-note-input').value = line.note || '';
  syncNoteChips();
  openModal('item-note-modal');
  if ($('item-note-input')) $('item-note-input').focus();
}

if ($('note-chips')) {
  $('note-chips').querySelectorAll('button[data-chip]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var input = $('item-note-input');
      if (!input) return;
      var chip = btn.dataset.chip;
      var parts = input.value.trim() ? input.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean) : [];
      var idx = parts.indexOf(chip);
      if (idx >= 0) parts.splice(idx, 1);
      else parts.push(chip);
      input.value = parts.join(', ');
      syncNoteChips();
    });
  });
}

if ($('item-note-input')) {
  $('item-note-input').addEventListener('input', syncNoteChips);
}

if ($('item-note-clear')) {
  $('item-note-clear').addEventListener('click', function () {
    if ($('item-note-input')) $('item-note-input').value = '';
    syncNoteChips();
  });
}

if ($('item-note-form')) {
  $('item-note-form').addEventListener('submit', function (e) {
    e.preventDefault();
    if (NOTE_EDIT_IDX >= 0 && CART[NOTE_EDIT_IDX]) {
      CART[NOTE_EDIT_IDX].note = ($('item-note-input') ? $('item-note-input').value : '').trim();
      renderBill();
    }
    NOTE_EDIT_IDX = -1;
    closeModal('item-note-modal');
  });
}

function holdCurrentBill() {
  if (!CART.length) return;
  var label = $('table-no').value.trim() || ('ໂຕະ / ບິນຄ້າງ #' + (HELD_BILLS.length + 1));
  var total = cartTotal();
  HELD_BILLS.unshift({
    id: 'hold-' + Date.now(),
    label: label,
    time: new Date().toISOString(),
    payment: PAYMENT,
    total: total,
    items: CART.map(function (c) {
      return { id: c.id, name: c.name, price: c.price, qty: c.qty, note: c.note || '' };
    })
  });
  saveHeldBills();
  CART = [];
  $('table-no').value = '';
  renderBill();
  renderGrid();
  toast('ພັກບິນ "' + label + '" ແລ້ວ');
}

function renderHeldBillsModal() {
  var listEl = $('held-bills-list');
  if (!listEl) return;
  if (!HELD_BILLS.length) {
    listEl.innerHTML = '<div class="empty">ຍັງບໍ່ມີບິນຄ້າງ / ໂຕະທີ່ພັກໄວ້</div>';
    return;
  }
  listEl.innerHTML = HELD_BILLS.map(function (hb, idx) {
    var itemsSummary = (hb.items || []).map(function (it) {
      return it.name + (it.note ? ' (' + it.note + ')' : '') + ' ×' + it.qty;
    }).join(', ');
    var sum = (hb.items || []).reduce(function (s, it) { return s + Number(it.price || 0) * Number(it.qty || 1); }, 0);
    return '<div class="held-card">'
      + '<div class="held-info">'
      + '<div class="held-head"><b>' + esc(hb.label) + '</b><small>' + esc(clockOf(hb.time)) + '</small></div>'
      + '<div class="held-items-txt">' + esc(itemsSummary) + '</div>'
      + '<div class="held-total">' + kip(sum) + '</div>'
      + '</div>'
      + '<div class="held-acts">'
      + '<button type="button" class="mini go" data-hact="resume" data-hi="' + idx + '">ເປີດບິນ</button>'
      + '<button type="button" class="mini danger" data-hact="del" data-hi="' + idx + '">ລົບ</button>'
      + '</div></div>';
  }).join('');

  listEl.querySelectorAll('button[data-hact]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var idx = Number(btn.dataset.hi);
      var hb = HELD_BILLS[idx];
      if (!hb) return;
      if (btn.dataset.hact === 'del') {
        HELD_BILLS.splice(idx, 1);
        saveHeldBills();
        updateHeldBadge();
        renderHeldBillsModal();
        toast('ລົບບິນຄ້າງ "' + hb.label + '" ແລ້ວ');
      } else if (btn.dataset.hact === 'resume') {
        HELD_BILLS.splice(idx, 1);
        // If current cart already has items, auto-hold it so nothing is lost
        if (CART.length) {
          var curLabel = $('table-no').value.trim() || ('ບິນຄ້າງ #' + (HELD_BILLS.length + 1));
          HELD_BILLS.push({
            id: 'hold-' + Date.now(),
            label: curLabel,
            time: new Date().toISOString(),
            payment: PAYMENT,
            total: cartTotal(),
            items: CART.map(function (c) {
              return { id: c.id, name: c.name, price: c.price, qty: c.qty, note: c.note || '' };
            })
          });
        }
        saveHeldBills();
        CART = (hb.items || []).map(function (it) {
          return { id: it.id, name: it.name, price: it.price, qty: it.qty, note: it.note || '' };
        });
        $('table-no').value = hb.label || '';
        setPayment(hb.payment || 'ເງິນສົດ');
        closeModal('held-bills-modal');
        renderBill();
        renderGrid();
        toast('ເປີດບິນ "' + hb.label + '" ແລ້ວ');
      }
    });
  });
}

if ($('hold-bill-btn')) {
  $('hold-bill-btn').addEventListener('click', holdCurrentBill);
}

if ($('held-bills-btn')) {
  $('held-bills-btn').addEventListener('click', function () {
    renderHeldBillsModal();
    openModal('held-bills-modal');
  });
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
  updateHeldBadge();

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
    var noteHtml = c.note
      ? '<button type="button" class="bi-note-tag has-note" data-act="note" data-i="' + i + '">✎ ' + esc(c.note) + '</button>'
      : '<button type="button" class="bi-note-tag" data-act="note" data-i="' + i + '">+ ໝາຍເຫດ</button>';
    return '<div class="bi">'
      + '<span class="bi-name">' + esc(c.name) + ' <i>×' + c.qty + '</i></span>'
      + '<span class="bi-total">' + kip(c.price * c.qty) + '</span>'
      + '<span class="bi-unit">' + kip(c.price) + ' / ໜ່ວຍ</span>'
      + '<span class="bi-qty">'
      + '<button type="button" data-act="minus" data-i="' + i + '" aria-label="ຫຼຸດຈຳນວນ"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg></button>'
      + '<b>' + c.qty + '</b>'
      + '<button type="button" data-act="plus" data-i="' + i + '" aria-label="ເພີ່ມຈຳນວນ"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>'
      + '<button type="button" class="rm" data-act="remove" data-i="' + i + '" aria-label="ເອົາອອກ"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>'
      + '</span>'
      + '<div class="bi-note-row">' + noteHtml + '</div>'
      + '</div>';
  }).join('');

  box.querySelectorAll('button[data-act]').forEach(function (b) {
    b.addEventListener('click', function () {
      var i = Number(b.dataset.i);
      var act = b.dataset.act;
      if (act === 'note') {
        openItemNoteModal(i);
        return;
      }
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

var PENDING_PRINT_ORDER = null;

function buildPendingOrder() {
  if (!CART.length) return null;
  var total = cartTotal();
  var net = total / (1 + VAT_RATE);
  var vatAmt = total - net;
  var isCash = PAYMENT === 'ເງິນສົດ';
  var received = isCash ? parseFormattedNumber($('chk-received').value) : total;

  if (isCash && received < total) {
    toast('ຈຳນວນເງິນທີ່ຮັບມາບໍ່ພໍ', 'err');
    return null;
  }

  var change = Math.max(0, received - total);
  var table = $('table-no').value.trim() || 'ຝາກກັບບ້ານ / ບໍ່ລະບຸ';
  var nowIso = new Date().toISOString();
  var orderNo = 'INV-' + Date.now().toString().slice(-6);
  var itemsCopy = CART.map(function (c) {
    var displayName = c.note ? (c.name + ' [' + c.note + ']') : c.name;
    return { id: c.id, name: displayName, baseName: c.name, note: c.note || '', price: c.price, qty: c.qty };
  });

  return {
    orderId: orderNo,
    time: nowIso,
    table: table,
    payment: PAYMENT,
    isCash: isCash,
    total: total,
    net: net,
    vatAmt: vatAmt,
    received: received,
    change: change,
    cashier: ME ? (ME.name || ME.username) : 'admin',
    items: itemsCopy
  };
}

function persistOrderToDb(ord, activeBtn, otherBtn, onAfterSave) {
  setBtnLoading(activeBtn, true, 'ກຳລັງບັນທຶກບິນ…');
  if (otherBtn) otherBtn.disabled = true;

  var finalizeUI = function () {
    setBtnLoading(activeBtn, false);
    if (otherBtn) otherBtn.disabled = false;
    if (onAfterSave) onAfterSave();

    toast('ບັນທຶກບິນ ' + ord.orderId + ' ສຳເລັດແລ້ວ');
    CART = [];
    $('table-no').value = '';
    renderBill();
    renderGrid();
    loadOrders(ymd(new Date()));
  };

  if (!IS_ONLINE || !SUPABASE_CLIENT) {
    DEMO_ORDERS.unshift({
      orderId: ord.orderId,
      time: ord.time,
      dateYmd: ymd(new Date()),
      table: ord.table,
      payment: ord.payment,
      total: ord.total,
      received: ord.received,
      change: ord.change,
      cashier: ord.cashier,
      items: ord.items
    });
    finalizeUI();
    return;
  }

  var orderPayload = {
    order_number: ord.orderId,
    subtotal: ord.total,
    discount: 0,
    vat_rate: SHOP_INFO.vatRate,
    vat_amount: Number(ord.vatAmt.toFixed(2)),
    total_amount: ord.total,
    received_amount: ord.received,
    change_amount: ord.change,
    payment_method: ord.isCash ? 'cash' : 'transfer',
    cashier_name: ord.cashier,
    notes: ord.table,
    created_at: ord.time
  };

  SUPABASE_CLIENT.from('orders').insert([orderPayload]).select().single()
    .then(function (ordRes) {
      if (ordRes.error) throw ordRes.error;
      var newOrdId = ordRes.data.id;
      var lineItems = ord.items.map(function (it) {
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
      setBtnLoading(activeBtn, false);
      if (otherBtn) otherBtn.disabled = false;
      toast('ບັນທຶກບິນລົ້ມເຫຼວ: ' + (err.message || err), 'err');
    });
}

function openPrintConfirmModal(ord) {
  if (!ord) return;
  if ($('pc-order-no')) $('pc-order-no').textContent = '#' + ord.orderId;
  if ($('pc-total')) $('pc-total').textContent = kip(ord.total);
  openModal('print-confirm-modal');
}

function startPrintBeforeSave() {
  var ord = buildPendingOrder();
  if (!ord) return;
  PENDING_PRINT_ORDER = ord;
  closeModal('checkout-modal');

  // Print FIRST without saving; once print dialog closes, ask user to confirm Save or Cancel
  var shown = false;
  var showConfirm = function () {
    if (shown) return;
    shown = true;
    window.removeEventListener('afterprint', showConfirm);
    if (PENDING_PRINT_ORDER) openPrintConfirmModal(PENDING_PRINT_ORDER);
  };
  window.addEventListener('afterprint', showConfirm);
  printReceipt(ord);
  // Fallback for browsers where window.print() is synchronous
  setTimeout(showConfirm, 250);
}

$('chk-confirm-print').addEventListener('click', startPrintBeforeSave);
$('chk-confirm-no-print').addEventListener('click', function () {
  var ord = buildPendingOrder();
  if (!ord) return;
  persistOrderToDb(ord, $('chk-confirm-no-print'), $('chk-confirm-print'), function () {
    closeModal('checkout-modal');
  });
});

if ($('pc-save-btn')) {
  $('pc-save-btn').addEventListener('click', function () {
    if (!PENDING_PRINT_ORDER) return;
    var ord = PENDING_PRINT_ORDER;
    persistOrderToDb(ord, $('pc-save-btn'), $('pc-cancel-btn'), function () {
      PENDING_PRINT_ORDER = null;
      closeModal('print-confirm-modal');
    });
  });
}

if ($('pc-cancel-btn')) {
  $('pc-cancel-btn').addEventListener('click', function () {
    PENDING_PRINT_ORDER = null;
    closeModal('print-confirm-modal');
    toast('ຍົກເລີກແລ້ວ — ຍັງບໍ່ໄດ້ບັນທຶກບິນລົງຖານຂໍ້ມູນ');
  });
}

if ($('pc-reprint-btn')) {
  $('pc-reprint-btn').addEventListener('click', function () {
    if (PENDING_PRINT_ORDER) printReceipt(PENDING_PRINT_ORDER);
  });
}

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
    var rawName = String(it.name || '');
    var itemName = (it.baseName || rawName).replace(/\s*\[[^\]]+\]$/, '').trim() || rawName;
    return '<div class="p-item">'
      + '<div class="p-item-name">- ' + esc(itemName) + '</div>'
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

  var filenameBase = 'POS_Orders_' + (ORDERS_DATE || 'all');

  if (window.XLSX) {
    var sumNet = 0;
    var sumVat = 0;
    var sumTotal = 0;

    var rows = ORDERS.map(function (o) {
      var total = Number(o.total || 0);
      var net = total / (1 + VAT_RATE);
      var vat = total - net;
      sumNet += net;
      sumVat += vat;
      sumTotal += total;
      var itemsStr = (o.items || []).map(function (it) { return it.name + ' x' + it.qty; }).join(', ');
      return {
        'ເລກທີບິນ': o.orderId,
        'ວັນທີ-ເວລາ': fullDateTime(o.time),
        'ໂຕະ/ລູກຄ້າ': o.table || '',
        'ລາຍການສິນຄ້າ': itemsStr,
        'ພະນັກງານ': o.cashier || 'Admin',
        'ວິທີຊຳລະ': o.payment,
        'ຍອດກ່ອນພາສີ': Number(net.toFixed(2)),
        'ພາສີ VAT': Number(vat.toFixed(2)),
        'ຍອດລວມ (ກີບ)': total
      };
    });

    // Summary row at the bottom
    rows.push({
      'ເລກທີບິນ': 'ລວມທັງໝົດ (' + ORDERS.length + ' ບິນ)',
      'ວັນທີ-ເວລາ': '',
      'ໂຕະ/ລູກຄ້າ': '',
      'ລາຍການສິນຄ້າ': '',
      'ພະນັກງານ': '',
      'ວິທີຊຳລະ': '',
      'ຍອດກ່ອນພາສີ': Number(sumNet.toFixed(2)),
      'ພາສີ VAT': Number(sumVat.toFixed(2)),
      'ຍອດລວມ (ກີບ)': sumTotal
    });

    var ws = window.XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 22 }, // ເລກທີບິນ
      { wch: 20 }, // ວັນທີ-ເວລາ
      { wch: 20 }, // ໂຕະ/ລູກຄ້າ
      { wch: 38 }, // ລາຍການສິນຄ້າ
      { wch: 16 }, // ພະນັກງານ
      { wch: 16 }, // ວິທີຊຳລະ
      { wch: 18 }, // ຍອດກ່ອນພາສີ
      { wch: 16 }, // ພາສີ VAT
      { wch: 18 }  // ຍອດລວມ
    ];

    // Apply Phetsarath OT font, borders, header fill & number formatting to every cell
    var range = window.XLSX.utils.decode_range(ws['!ref']);
    var borderThin = {
      top:    { style: 'thin', color: { rgb: 'D9D0C0' } },
      bottom: { style: 'thin', color: { rgb: 'D9D0C0' } },
      left:   { style: 'thin', color: { rgb: 'D9D0C0' } },
      right:  { style: 'thin', color: { rgb: 'D9D0C0' } }
    };

    for (var R = range.s.r; R <= range.e.r; R++) {
      var isHeader = (R === 0);
      var isTotalRow = (R === range.e.r);
      for (var C = range.s.c; C <= range.e.c; C++) {
        var addr = window.XLSX.utils.encode_cell({ r: R, c: C });
        if (!ws[addr]) ws[addr] = { t: 's', v: '' };

        var style = {
          font: {
            name: 'Phetsarath OT',
            sz: 11,
            bold: isHeader || isTotalRow,
            color: { rgb: isHeader ? 'FFFFFF' : '2B1810' }
          },
          border: borderThin,
          alignment: {
            vertical: 'center',
            horizontal: isHeader ? 'center' : (C >= 6 ? 'right' : 'left')
          }
        };

        if (isHeader) {
          style.fill = { fgColor: { rgb: '5C2219' } };
        } else if (isTotalRow) {
          style.fill = { fgColor: { rgb: 'FAF3E3' } };
        }

        if (!isHeader && (C === 6 || C === 7)) {
          ws[addr].z = '#,##0.00';
        } else if (!isHeader && C === 8) {
          ws[addr].z = '#,##0';
        }

        ws[addr].s = style;
      }
    }

    var wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, 'ປະຫວັດການຂາຍ');
    window.XLSX.writeFile(wb, filenameBase + '.xlsx');
    toast('ສົ່ງອອກໄຟລ໌ ' + filenameBase + '.xlsx ສຳເລັດ');
    return;
  }

  // Fallback to CSV if offline without SheetJS CDN
  var csv = '\uFEFFເລກທີບິນ,ວັນທີ-ເວລາ,ໂຕະ/ລູກຄ້າ,ວິທີຊຳລະ,ຍອດກ່ອນພາສີ,ພາສີ VAT,ຍອດລວມ\n';
  ORDERS.forEach(function (o) {
    var net = o.total / (1 + VAT_RATE);
    var vat = o.total - net;
    csv += '"' + o.orderId + '","' + fullDateTime(o.time) + '","' + (o.table || '') + '","' + o.payment + '",' + net.toFixed(2) + ',' + vat.toFixed(2) + ',' + o.total + '\n';
  });
  var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filenameBase + '.csv';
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

  var isAdmin = isAdminOrAbove(ME);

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
      + (isAdmin ? '<button class="mini danger" data-delete-order="' + esc(o.orderId) + '">ລົບ</button>' : '')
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
  body.querySelectorAll('[data-delete-order]').forEach(function (el) {
    el.addEventListener('click', function () {
      var ord = ORDERS.filter(function (o) { return o.orderId === el.dataset.deleteOrder; })[0];
      if (ord) askDeleteOrder(ord);
    });
  });
}

var DELETE_ORDER_TARGET = null;

function askDeleteOrder(ord) {
  if (!isAdminOrAbove(ME)) {
    toast('ສະເພາະ Administrator ຫຼື Admin ເທົ່ານັ້ນທີ່ສາມາດລົບບິນໄດ້', 'err');
    return;
  }
  DELETE_ORDER_TARGET = ord;
  if ($('delete-order-no')) $('delete-order-no').textContent = ord.orderId;
  openModal('delete-order-modal');
}

if ($('delete-order-confirm-btn')) {
  $('delete-order-confirm-btn').addEventListener('click', function () {
    if (!DELETE_ORDER_TARGET) return;
    var ord = DELETE_ORDER_TARGET;
    var btn = this;
    setBtnLoading(btn, true, 'ກຳລັງລົບ…');

    var done = function () {
      setBtnLoading(btn, false);
      DELETE_ORDER_TARGET = null;
      closeModal('delete-order-modal');
      renderOrders();
    };

    if (!IS_ONLINE || !SUPABASE_CLIENT) {
      DEMO_ORDERS = DEMO_ORDERS.filter(function (o) { return o.orderId !== ord.orderId; });
      ORDERS = ORDERS.filter(function (o) { return o.orderId !== ord.orderId; });
      toast('ລົບບິນ "' + ord.orderId + '" ແລ້ວ');
      done();
      return;
    }

    var delQuery = ord.id
      ? SUPABASE_CLIENT.from('orders').delete().eq('id', ord.id)
      : SUPABASE_CLIENT.from('orders').delete().eq('order_number', ord.orderId);

    delQuery
      .then(function (res) {
        if (res.error) throw res.error;
        ORDERS = ORDERS.filter(function (o) { return o.orderId !== ord.orderId; });
        toast('ລົບບິນ "' + ord.orderId + '" ອອກຈາກລະບົບແລ້ວ');
        done();
      })
      .catch(function (err) {
        console.error(err);
        toast('ລົບບິນບໍ່ສຳເລັດ: ' + (err.message || err), 'err');
        done();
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

/* ---------- ພາບລວມ (Dashboard Analytics) ---------- */
var DASH_RANGE = '7d';
var DASH_DATE = ymd(new Date());
var DASH_ORDERS = [];
var LOADING_DASH = false;

function dmyOf(ymdStr) {
  if (!ymdStr || ymdStr.length < 10) return ymdStr || '';
  return ymdStr.slice(8, 10) + '/' + ymdStr.slice(5, 7) + '/' + ymdStr.slice(0, 4);
}

function syncDashRangeUI() {
  var todayStr = ymd(new Date());
  if ($('dash-ranges')) {
    $('dash-ranges').querySelectorAll('button[data-range]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.range === DASH_RANGE);
    });
  }
  if ($('dash-date')) {
    $('dash-date').max = todayStr;
    $('dash-date').value = DASH_DATE || todayStr;
  }
  if ($('dash-next')) {
    var cur = DASH_DATE || todayStr;
    $('dash-next').disabled = (DASH_RANGE !== 'day' && DASH_RANGE !== 'today') || cur >= todayStr;
  }
}

if ($('dash-ranges')) {
  $('dash-ranges').querySelectorAll('button[data-range]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      DASH_RANGE = btn.dataset.range;
      if (DASH_RANGE === 'today') DASH_DATE = ymd(new Date());
      loadDashboard(DASH_RANGE);
    });
  });
}

if ($('dash-date')) {
  $('dash-date').addEventListener('change', function () {
    if (!this.value) return;
    DASH_DATE = this.value;
    DASH_RANGE = (DASH_DATE === ymd(new Date())) ? 'today' : 'day';
    loadDashboard(DASH_RANGE);
  });
}

if ($('dash-prev')) {
  $('dash-prev').addEventListener('click', function () {
    var base = (DASH_RANGE === 'day' || DASH_RANGE === 'today') && DASH_DATE ? DASH_DATE : ymd(new Date());
    DASH_DATE = shiftYmd(base, -1);
    DASH_RANGE = 'day';
    loadDashboard('day');
  });
}

if ($('dash-next')) {
  $('dash-next').addEventListener('click', function () {
    var todayStr = ymd(new Date());
    var base = (DASH_RANGE === 'day' || DASH_RANGE === 'today') && DASH_DATE ? DASH_DATE : todayStr;
    var nextDay = shiftYmd(base, 1);
    if (nextDay > todayStr) nextDay = todayStr;
    DASH_DATE = nextDay;
    DASH_RANGE = (DASH_DATE === todayStr) ? 'today' : 'day';
    loadDashboard(DASH_RANGE);
  });
}

function getDashRangeBounds(range) {
  var todayStr = ymd(new Date());
  if (range === 'today') {
    DASH_DATE = todayStr;
    return { startYmd: todayStr, endYmd: todayStr, label: 'ມື້ນີ້ • ' + dmyOf(todayStr) + ' (' + laoDate(todayStr) + ')' };
  }
  if (range === 'day') {
    var d = DASH_DATE || todayStr;
    return { startYmd: d, endYmd: d, label: 'ວັນທີ ' + dmyOf(d) + ' (' + laoDate(d) + ')' };
  }
  if (range === '7d') {
    var s7 = shiftYmd(todayStr, -6);
    return { startYmd: s7, endYmd: todayStr, label: '7 ມື້ຫຼ້າສຸດ (' + dmyOf(s7) + ' ຫາ ' + dmyOf(todayStr) + ')' };
  }
  if (range === '30d') {
    var s30 = shiftYmd(todayStr, -29);
    return { startYmd: s30, endYmd: todayStr, label: '30 ມື້ຫຼ້າສຸດ (' + dmyOf(s30) + ' ຫາ ' + dmyOf(todayStr) + ')' };
  }
  return { startYmd: '', endYmd: todayStr, label: 'ຂໍ້ມູນທັງໝົດໃນລະບົບ' };
}

function loadDashboard(range) {
  DASH_RANGE = range || DASH_RANGE || '7d';
  var bounds = getDashRangeBounds(DASH_RANGE);
  syncDashRangeUI();
  if ($('dash-range-label')) $('dash-range-label').textContent = bounds.label;

  if (!IS_ONLINE || !SUPABASE_CLIENT) {
    DASH_ORDERS = DEMO_ORDERS.filter(function (o) {
      if (!bounds.startYmd) return true;
      return o.dateYmd >= bounds.startYmd && o.dateYmd <= bounds.endYmd;
    });
    renderDashboard();
    return Promise.resolve();
  }

  LOADING_DASH = true;
  renderDashboard();

  var query = SUPABASE_CLIENT.from('orders').select('*, order_items(*)').order('created_at', { ascending: false });
  if (bounds.startYmd) {
    var startIso = new Date(bounds.startYmd + 'T00:00:00').toISOString();
    var endIso = new Date(bounds.endYmd + 'T23:59:59.999').toISOString();
    query = query.gte('created_at', startIso).lte('created_at', endIso);
  } else {
    query = query.limit(1000);
  }

  var wantKey = DASH_RANGE + ':' + (DASH_DATE || '');
  return query.then(function (res) {
    if (wantKey !== DASH_RANGE + ':' + (DASH_DATE || '')) return;
    if (res.error) throw res.error;
    DASH_ORDERS = (res.data || []).map(mapSupabaseOrder);
  }).catch(function (err) {
    console.error(err);
    if (wantKey === DASH_RANGE + ':' + (DASH_DATE || '')) toast('ໂຫຼດຂໍ້ມູນ Dashboard ບໍ່ສຳເລັດ', 'err');
  }).finally(function () {
    if (wantKey !== DASH_RANGE + ':' + (DASH_DATE || '')) return;
    LOADING_DASH = false;
    renderDashboard();
  });
}

function shortKip(n) {
  var v = Number(n || 0);
  if (v >= 1000000) return (v / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (v >= 1000) return Math.round(v / 1000) + 'k';
  return String(v);
}

function renderDashboard() {
  if (!$('view-dashboard')) return;
  if (LOADING_DASH) {
    if ($('dash-trend-chart')) $('dash-trend-chart').innerHTML = spinnerBox('ກຳລັງວິເຄາະຂໍ້ມູນ…');
    if ($('dash-pay-donut')) $('dash-pay-donut').innerHTML = spinnerBox('ກຳລັງໂຫຼດ…');
    if ($('dash-top-products')) $('dash-top-products').innerHTML = spinnerBox('ກຳລັງໂຫຼດ…');
    if ($('dash-categories')) $('dash-categories').innerHTML = spinnerBox('ກຳລັງໂຫຼດ…');
    if ($('dash-cashiers')) $('dash-cashiers').innerHTML = spinnerBox('ກຳລັງໂຫຼດ…');
    return;
  }

  var list = DASH_ORDERS || [];
  var totalRev = 0;
  var totalItems = 0;
  var cashTotal = 0, cashCount = 0;
  var transTotal = 0, transCount = 0;

  var byDay = {};
  var byProduct = {};
  var byCategory = {};
  var byCashier = {};

  // Build product -> category lookup from MENU
  var prodCatMap = {};
  (MENU || []).forEach(function (m) {
    if (m && m.name) prodCatMap[m.name.toLowerCase()] = m.category || 'ອື່ນໆ';
  });

  list.forEach(function (o) {
    var amt = Number(o.total || 0);
    totalRev += amt;

    var isCash = String(o.payment || '').indexOf('ສົດ') >= 0;
    if (isCash) { cashTotal += amt; cashCount++; }
    else { transTotal += amt; transCount++; }

    var dayKey = o.dateYmd || (o.time ? ymd(new Date(o.time)) : '');
    if (dayKey) {
      if (!byDay[dayKey]) byDay[dayKey] = { total: 0, count: 0 };
      byDay[dayKey].total += amt;
      byDay[dayKey].count += 1;
    }

    var cashierKey = o.cashier || 'Admin';
    if (!byCashier[cashierKey]) byCashier[cashierKey] = { name: cashierKey, total: 0, count: 0 };
    byCashier[cashierKey].total += amt;
    byCashier[cashierKey].count += 1;

    (o.items || []).forEach(function (it) {
      var qty = Number(it.qty || 1);
      var line = Number(it.price || 0) * qty;
      totalItems += qty;

      var rawPName = String(it.name || 'ບໍ່ລະບຸ');
      var pName = rawPName.replace(/\s*\[[^\]]+\]$/, '').trim() || rawPName;
      if (!byProduct[pName]) byProduct[pName] = { name: pName, qty: 0, total: 0 };
      byProduct[pName].qty += qty;
      byProduct[pName].total += line;

      var catName = prodCatMap[pName.toLowerCase()] || 'ອື່ນໆ';
      if (!byCategory[catName]) byCategory[catName] = { name: catName, qty: 0, total: 0 };
      byCategory[catName].qty += qty;
      byCategory[catName].total += line;
    });
  });

  var netRev = totalRev / (1 + VAT_RATE);
  var avgOrder = list.length ? (totalRev / list.length) : 0;

  var topProducts = Object.keys(byProduct).map(function (k) { return byProduct[k]; })
    .sort(function (a, b) { return b.qty - a.qty || b.total - a.total; });

  // 1. Update KPI Cards
  $('dash-revenue').textContent = kip(totalRev);
  $('dash-vat-sub').textContent = 'ຍອດກ່ອນພາສີ ' + kip(netRev);
  $('dash-orders').textContent = list.length.toLocaleString('en-US') + ' ບິນ';
  $('dash-orders-sub').textContent = 'ເງິນສົດ ' + cashCount + ' • ໂອນເງິນ ' + transCount;
  $('dash-avg').textContent = kip(avgOrder);
  $('dash-items').textContent = totalItems.toLocaleString('en-US') + ' ລາຍການ';
  $('dash-top-item-sub').textContent = topProducts.length
    ? ('ຂາຍດີສຸດ: ' + topProducts[0].name + ' (×' + topProducts[0].qty + ')')
    : 'ຍັງບໍ່ມີຂໍ້ມູນການຂາຍ';

  // 2. Daily Sales Trend Bar Chart
  var dayKeys = [];
  if (DASH_RANGE === '7d' || DASH_RANGE === '30d') {
    var daysBack = DASH_RANGE === '7d' ? 6 : 13; // Show last 7 or 14 days cleanly, or all active days for 30d
    if (DASH_RANGE === '7d') {
      var t = ymd(new Date());
      for (var i = daysBack; i >= 0; i--) dayKeys.push(shiftYmd(t, -i));
    } else {
      dayKeys = Object.keys(byDay).sort();
    }
  } else {
    dayKeys = Object.keys(byDay).sort();
  }

  if ($('dash-trend-count')) {
    $('dash-trend-count').textContent = dayKeys.length ? (dayKeys.length + ' ວັນ') : '';
  }

  var trendEl = $('dash-trend-chart');
  if (!list.length || !dayKeys.length) {
    trendEl.innerHTML = '<div class="empty">ຍັງບໍ່ມີຍອດຂາຍໃນຊ່ວງເວລານີ້</div>';
  } else {
    var maxDay = Math.max.apply(null, dayKeys.map(function (k) { return (byDay[k] ? byDay[k].total : 0); })) || 1;
    trendEl.innerHTML = '<div class="dash-bars-wrap">' + dayKeys.map(function (k) {
      var d = byDay[k] || { total: 0, count: 0 };
      var pct = Math.max(d.total > 0 ? 6 : 0, Math.round((d.total / maxDay) * 100));
      var shortLbl = k.slice(8, 10) + '/' + k.slice(5, 7);
      var tip = dmyOf(k) + ': ' + kip(d.total) + ' (' + d.count + ' ບິນ) — ຄລິກເພື່ອເບິ່ງສະເພາະມື້ນີ້';
      return '<div class="dash-bar-col" data-day="' + esc(k) + '" title="' + esc(tip) + '">'
        + '<span class="dash-bar-val">' + (d.total > 0 ? shortKip(d.total) : '') + '</span>'
        + '<div class="dash-bar-track"><div class="dash-bar-fill" style="height:' + pct + '%"></div></div>'
        + '<span class="dash-bar-lbl">' + esc(shortLbl) + '</span>'
        + '</div>';
    }).join('') + '</div>';
    trendEl.querySelectorAll('.dash-bar-col[data-day]').forEach(function (col) {
      col.addEventListener('click', function () {
        DASH_DATE = col.dataset.day;
        DASH_RANGE = (DASH_DATE === ymd(new Date())) ? 'today' : 'day';
        loadDashboard(DASH_RANGE);
      });
    });
  }

  // 3. Payment Method Donut Chart
  var payEl = $('dash-pay-donut');
  if (!totalRev) {
    payEl.innerHTML = '<div class="empty">ຍັງບໍ່ມີຂໍ້ມູນການຊຳລະເງິນ</div>';
  } else {
    var cashPct = Math.round((cashTotal / totalRev) * 100);
    var transPct = 100 - cashPct;
    var r = 62;
    var circ = 2 * Math.PI * r;
    var cashDash = (cashTotal / totalRev) * circ;
    var transDash = circ - cashDash;

    payEl.innerHTML = '<div class="dash-donut-box">'
      + '<div class="dash-donut-svg">'
      + '<svg viewBox="0 0 160 160">'
      + '<circle cx="80" cy="80" r="' + r + '" fill="none" stroke="#efe6d5" stroke-width="20"/>'
      + '<circle cx="80" cy="80" r="' + r + '" fill="none" stroke="#2f7d57" stroke-width="20" stroke-dasharray="' + cashDash.toFixed(1) + ' ' + circ.toFixed(1) + '"/>'
      + '<circle cx="80" cy="80" r="' + r + '" fill="none" stroke="#c49541" stroke-width="20" stroke-dasharray="' + transDash.toFixed(1) + ' ' + circ.toFixed(1) + '" stroke-dashoffset="-' + cashDash.toFixed(1) + '"/>'
      + '</svg>'
      + '<div class="dash-donut-center"><small>ລວມທັງໝົດ</small><b>' + shortKip(totalRev) + ' ₭</b></div>'
      + '</div>'
      + '<div class="dash-legend">'
      + '<div class="dash-legend-row"><div class="dash-legend-left"><span class="dash-dot" style="background:#2f7d57"></span>ເງິນສົດ</div><div class="dash-legend-right"><b>' + kip(cashTotal) + '</b><small>' + cashPct + '% (' + cashCount + ' ບິນ)</small></div></div>'
      + '<div class="dash-legend-row"><div class="dash-legend-left"><span class="dash-dot" style="background:#c49541"></span>ໂອນເງິນ</div><div class="dash-legend-right"><b>' + kip(transTotal) + '</b><small>' + transPct + '% (' + transCount + ' ບິນ)</small></div></div>'
      + '</div></div>';
  }

  // 4. Top 5 Products
  var prodEl = $('dash-top-products');
  if (!topProducts.length) {
    prodEl.innerHTML = '<div class="empty">ຍັງບໍ່ມີລາຍການສິນຄ້າທີ່ຂາຍໄດ້</div>';
  } else {
    var top5 = topProducts.slice(0, 5);
    var maxQty = top5[0].qty || 1;
    prodEl.innerHTML = '<div class="dash-rank-list">' + top5.map(function (p, idx) {
      var w = Math.max(8, Math.round((p.qty / maxQty) * 100));
      return '<div class="dash-rank-item">'
        + '<div class="dash-rank-top">'
        + '<div class="dash-rank-name"><span class="dash-rank-num ' + (idx === 0 ? 'top1' : '') + '">' + (idx + 1) + '</span><span class="txt">' + esc(p.name) + '</span></div>'
        + '<div class="dash-rank-meta">×' + p.qty + ' • <b>' + kip(p.total) + '</b></div>'
        + '</div>'
        + '<div class="dash-prog"><i style="width:' + w + '%"></i></div>'
        + '</div>';
    }).join('') + '</div>';
  }

  // 5. Sales by Category
  var catList = Object.keys(byCategory).map(function (k) { return byCategory[k]; })
    .sort(function (a, b) { return b.total - a.total; });
  var catEl = $('dash-categories');
  if (!catList.length) {
    catEl.innerHTML = '<div class="empty">ຍັງບໍ່ມີຂໍ້ມູນໝວດໝູ່</div>';
  } else {
    var maxCat = catList[0].total || 1;
    catEl.innerHTML = '<div class="dash-rank-list">' + catList.map(function (c) {
      var w = Math.max(8, Math.round((c.total / maxCat) * 100));
      return '<div class="dash-rank-item">'
        + '<div class="dash-rank-top">'
        + '<div class="dash-rank-name"><span class="txt">' + esc(c.name) + '</span></div>'
        + '<div class="dash-rank-meta">' + c.qty + ' ລາຍການ • <b>' + kip(c.total) + '</b></div>'
        + '</div>'
        + '<div class="dash-prog"><i style="width:' + w + '%"></i></div>'
        + '</div>';
    }).join('') + '</div>';
  }

  // 6. Sales by Cashier
  var cashiers = Object.keys(byCashier).map(function (k) { return byCashier[k]; })
    .sort(function (a, b) { return b.total - a.total; });
  var cashEl = $('dash-cashiers');
  if (!cashiers.length) {
    cashEl.innerHTML = '<div class="empty">ຍັງບໍ່ມີຂໍ້ມູນພະນັກງານ</div>';
  } else {
    cashEl.innerHTML = '<div class="dash-cashier-list">' + cashiers.map(function (c) {
      return '<div class="dash-cashier-row">'
        + '<div><b>' + esc(c.name) + '</b> <small>(' + c.count + ' ບິນ)</small></div>'
        + '<b>' + kip(c.total) + '</b>'
        + '</div>';
    }).join('') + '</div>';
  }
}

/* ---------- ປຸ່ມ Refresh / ໂຫຼດຂໍ້ມູນໃໝ່ ---------- */
if ($('refresh-btn')) {
  $('refresh-btn').addEventListener('click', function () {
    var btn = this;
    if (btn.disabled) return;
    btn.disabled = true;
    btn.classList.add('is-busy');

    var jobs = [loadMenu()];
    if (TAB === 'dashboard') jobs.push(loadDashboard(DASH_RANGE));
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
                role: normalizeRole(r.role)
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

/* ---------- ທີມເທດສະການ (Christmas, Happy New Year & ບຸນປີໃໝ່ລາວ) ---------- */
(function initFestiveThemes() {
  var xmasChk = $('cfg-xmas-theme');
  var nyChk = $('cfg-ny-theme');
  var pimaiChk = $('cfg-pimai-theme');

  var pimaiOn = localStorage.getItem('pos_pimai_theme') === 'true';
  var nyOn = pimaiOn ? false : (localStorage.getItem('pos_ny_theme') === 'true');
  var xmasOn = (pimaiOn || nyOn) ? false : (localStorage.getItem('pos_xmas_theme') !== 'false');

  function saveThemes() {
    try {
      localStorage.setItem('pos_xmas_theme', String(xmasOn));
      localStorage.setItem('pos_ny_theme', String(nyOn));
      localStorage.setItem('pos_pimai_theme', String(pimaiOn));
    } catch (e) {}
  }

  function applyThemes() {
    document.body.classList.toggle('xmas-theme', xmasOn);
    document.body.classList.toggle('ny-theme', nyOn);
    document.body.classList.toggle('pimai-theme', pimaiOn);
    if (xmasChk) xmasChk.checked = xmasOn;
    if (nyChk) nyChk.checked = nyOn;
    if (pimaiChk) pimaiChk.checked = pimaiOn;
  }

  if (xmasChk) {
    xmasChk.addEventListener('change', function () {
      xmasOn = !!this.checked;
      if (xmasOn) { nyOn = false; pimaiOn = false; }
      saveThemes();
      applyThemes();
      toast(xmasOn ? 'ເປີດທີມ Christmas 🎄 Merry Christmas!' : 'ປິດທີມ Christmas ແລ້ວ');
    });
  }

  if (nyChk) {
    nyChk.addEventListener('change', function () {
      nyOn = !!this.checked;
      if (nyOn) { xmasOn = false; pimaiOn = false; }
      saveThemes();
      applyThemes();
      toast(nyOn ? 'ເປີດທີມປີໃໝ່ 🎆 Happy New Year!' : 'ປິດທີມປີໃໝ່ແລ້ວ');
    });
  }

  if (pimaiChk) {
    pimaiChk.addEventListener('change', function () {
      pimaiOn = !!this.checked;
      if (pimaiOn) { xmasOn = false; nyOn = false; }
      saveThemes();
      applyThemes();
      toast(pimaiOn ? 'ເປີດທີມບຸນປີໃໝ່ລາວ 🌼 ສະບາຍດີປີໃໝ່ລາວ!' : 'ປິດທີມບຸນປີໃໝ່ລາວແລ້ວ');
    });
  }

  applyThemes();
})();

/* ---------- ດອກຈຳປາ & ດອກຄູນປິວ (Lao New Year Dok Champa Effect) ---------- */
(function initLaoNewYearFlowers() {
  var canvas = $('pimai-canvas');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var fxChk = $('cfg-pimai-fx');

  var enabled = localStorage.getItem('pos_pimai_fx') === 'true';
  var rafId = null;
  var items = [];
  var W = 0, H = 0;

  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  function createItem(randomY) {
    var roll = Math.random();
    var kind = roll < 0.42 ? 'champa' : (roll < 0.80 ? 'khoun' : 'drop');
    return {
      kind: kind,
      x: Math.random() * (W || window.innerWidth),
      y: randomY ? Math.random() * (H || window.innerHeight) : -24,
      size: kind === 'champa' ? (8 + Math.random() * 6.5) : (kind === 'khoun' ? (4.5 + Math.random() * 4) : (2.6 + Math.random() * 2.5)),
      vy: kind === 'drop' ? (1.1 + Math.random() * 1.4) : (0.48 + Math.random() * 0.85),
      vx: (Math.random() - 0.5) * 0.5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.025,
      sway: Math.random() * Math.PI * 2,
      swaySpeed: 0.01 + Math.random() * 0.018,
      alpha: kind === 'drop' ? (0.45 + Math.random() * 0.35) : (0.78 + Math.random() * 0.22)
    };
  }

  function initItems() {
    var count = Math.min(46, Math.max(24, Math.floor((window.innerWidth || 1200) / 34)));
    items = [];
    for (var i = 0; i < count; i++) items.push(createItem(true));
  }

  function drawDokChampa(s) {
    // 5 creamy-white petals with warm golden-yellow center (Authentic Lao Dok Champa)
    ctx.shadowColor = 'rgba(13, 74, 79, 0.24)';
    ctx.shadowBlur = 4;
    for (var p = 0; p < 5; p++) {
      ctx.save();
      ctx.rotate((Math.PI * 2 * p) / 5);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-s * 0.42, -s * 0.25, -s * 0.52, -s * 0.92, 0, -s * 1.05);
      ctx.bezierCurveTo(s * 0.48, -s * 0.92, s * 0.38, -s * 0.28, 0, 0);
      var grad = ctx.createRadialGradient(0, -s * 0.12, s * 0.05, 0, -s * 0.55, s * 0.95);
      grad.addColorStop(0, '#f7c831');
      grad.addColorStop(0.32, '#fff0a8');
      grad.addColorStop(0.65, '#fffdf7');
      grad.addColorStop(1, '#ffffff');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    }
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#e89d0c';
    ctx.fill();
  }

  function drawDokKhounPetal(s) {
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.62, s, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#f5c428';
    ctx.fill();
  }

  function drawWaterDrop(s) {
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.4);
    ctx.bezierCurveTo(s, -s * 0.2, s, s, 0, s);
    ctx.bezierCurveTo(-s, s, -s, -s * 0.2, 0, -s * 1.4);
    ctx.fillStyle = 'rgba(72, 198, 224, 0.78)';
    ctx.fill();
  }

  function tick() {
    if (!enabled) {
      ctx.clearRect(0, 0, W, H);
      rafId = null;
      return;
    }
    if (!document.hidden) {
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        it.sway += it.swaySpeed;
        it.x += it.vx + Math.sin(it.sway) * (it.kind === 'drop' ? 0.15 : 0.65);
        it.y += it.vy;
        it.rot += it.vrot;

        if (it.y > H + 26) {
          it.y = -22;
          it.x = Math.random() * W;
        }
        if (it.x > W + 26) it.x = -22;
        if (it.x < -26) it.x = W + 22;

        ctx.save();
        ctx.translate(it.x, it.y);
        if (it.kind !== 'drop') ctx.rotate(it.rot);
        ctx.globalAlpha = it.alpha;
        if (it.kind === 'champa') drawDokChampa(it.size);
        else if (it.kind === 'khoun') drawDokKhounPetal(it.size);
        else drawWaterDrop(it.size);
        ctx.restore();
      }
    }
    rafId = window.requestAnimationFrame(tick);
  }

  function start() {
    resize();
    if (!items.length) initItems();
    if (!rafId && enabled) rafId = window.requestAnimationFrame(tick);
  }

  if (fxChk) {
    fxChk.checked = enabled;
    fxChk.addEventListener('change', function () {
      enabled = !!this.checked;
      try { localStorage.setItem('pos_pimai_fx', String(enabled)); } catch (e) {}
      if (enabled) {
        start();
        toast('ເປີດດອກຈຳປາ & ດອກຄູນປິວ 🌸🌼 ສະບາຍດີປີໃໝ່ລາວ!');
      } else {
        ctx.clearRect(0, 0, W, H);
        toast('ປິດເອັບເຟັກດອກຈຳປາແລ້ວ');
      }
    });
  }

  window.addEventListener('resize', resize);
  if (enabled) start();
})();

/* ---------- ດອກໄມ້ໄຟ & ກະດາດສີສະຫຼອງປີໃໝ່ (New Year Fireworks) ---------- */
(function initNewYearFireworks() {
  var canvas = $('ny-canvas');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var nyFxChk = $('cfg-ny-fx');

  var enabled = localStorage.getItem('pos_ny_fx') === 'true';
  var rafId = null;
  var W = 0, H = 0;
  var particles = [];
  var lastBurst = 0;
  var colors = ['#f4c95d', '#ffd166', '#ff6b6b', '#4cc9f0', '#c77dff', '#ffffff', '#ff9f1c'];

  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  function spawnBurst() {
    var cx = W * (0.12 + Math.random() * 0.76);
    var cy = H * (0.10 + Math.random() * 0.42);
    var col = colors[Math.floor(Math.random() * colors.length)];
    var count = 24 + Math.floor(Math.random() * 14);
    for (var i = 0; i < count; i++) {
      var ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      var spd = 1.2 + Math.random() * 2.8;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 1.5 + Math.random() * 2.1,
        color: Math.random() > 0.25 ? col : '#fff6d6',
        alpha: 1,
        decay: 0.012 + Math.random() * 0.012
      });
    }
  }

  function tick(ts) {
    if (!enabled) {
      ctx.clearRect(0, 0, W, H);
      particles = [];
      rafId = null;
      return;
    }
    if (!document.hidden) {
      ctx.clearRect(0, 0, W, H);
      if (!lastBurst || ts - lastBurst > 1350) {
        spawnBurst();
        lastBurst = ts;
      }
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.032; // gentle gravity
        p.vx *= 0.985;
        p.alpha -= p.decay;
        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    rafId = window.requestAnimationFrame(tick);
  }

  function start() {
    resize();
    lastBurst = 0;
    if (!rafId && enabled) rafId = window.requestAnimationFrame(tick);
  }

  if (nyFxChk) {
    nyFxChk.checked = enabled;
    nyFxChk.addEventListener('change', function () {
      enabled = !!this.checked;
      try { localStorage.setItem('pos_ny_fx', String(enabled)); } catch (e) {}
      if (enabled) {
        start();
        toast('ເປີດດອກໄມ້ໄຟປີໃໝ່ 🎇 Happy New Year!');
      } else {
        ctx.clearRect(0, 0, W, H);
        particles = [];
        toast('ປິດດອກໄມ້ໄຟແລ້ວ');
      }
    });
  }

  window.addEventListener('resize', resize);
  if (enabled) start();
})();

/* ---------- ຫິມະຕົກເທດສະການ Christmas (Snowfall Effect) ---------- */
(function initChristmasSnow() {
  var canvas = $('snow-canvas');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var snowChk = $('cfg-snow-enabled');

  var enabled = localStorage.getItem('pos_snow_enabled') !== 'false';
  var rafId = null;
  var flakes = [];
  var W = 0, H = 0;

  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  function createFlake(randomY) {
    return {
      x: Math.random() * (W || window.innerWidth),
      y: randomY ? Math.random() * (H || window.innerHeight) : -10,
      r: 1.6 + Math.random() * 3.4,
      vy: 0.55 + Math.random() * 1.15,
      vx: (Math.random() - 0.5) * 0.45,
      sway: Math.random() * Math.PI * 2,
      swaySpeed: 0.008 + Math.random() * 0.018,
      alpha: 0.55 + Math.random() * 0.42
    };
  }

  function initFlakes() {
    var count = Math.min(70, Math.max(36, Math.floor((window.innerWidth || 1200) / 24)));
    flakes = [];
    for (var i = 0; i < count; i++) flakes.push(createFlake(true));
  }

  function draw() {
    if (!enabled) {
      ctx.clearRect(0, 0, W, H);
      rafId = null;
      return;
    }
    if (!document.hidden) {
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.shadowColor = 'rgba(115, 165, 210, 0.55)';
      ctx.shadowBlur = 4;
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.sway += f.swaySpeed;
        f.x += f.vx + Math.sin(f.sway) * 0.45;
        f.y += f.vy;

        if (f.y > H + 10) {
          f.y = -8;
          f.x = Math.random() * W;
        }
        if (f.x > W + 10) f.x = -8;
        if (f.x < -10) f.x = W + 8;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, ' + f.alpha.toFixed(2) + ')';
        ctx.fill();
      }
      ctx.restore();
    }
    rafId = window.requestAnimationFrame(draw);
  }

  function updateBtn() {
    if (snowChk) snowChk.checked = enabled;
  }

  function start() {
    resize();
    if (!flakes.length) initFlakes();
    if (!rafId && enabled) rafId = window.requestAnimationFrame(draw);
  }

  if (snowChk) {
    snowChk.addEventListener('change', function () {
      enabled = !!this.checked;
      try { localStorage.setItem('pos_snow_enabled', String(enabled)); } catch (e) {}
      updateBtn();
      if (enabled) {
        start();
        toast('ເປີດຫິມະຕົກ ❄️ Merry Christmas!');
      } else {
        ctx.clearRect(0, 0, W, H);
        toast('ປິດຫິມະຕົກແລ້ວ');
      }
    });
  }

  window.addEventListener('resize', resize);
  updateBtn();
  if (enabled) start();
})();
