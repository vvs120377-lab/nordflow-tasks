/* ==========================================================================
   NordFlow Tasks — Vanilla JS application
   Данные хранятся в localStorage. Без фреймворков и сборки.
   ========================================================================== */
'use strict';

/* ============================== CONSTANTS ============================== */
const LS_STATE = 'nordflow_tasks_state_v1';
const LS_SESSION = 'nordflow_tasks_session_v1';
const LS_THEME = 'nordflow_tasks_theme_v1';
const DAY_MS = 86400000;

const STATUSES = [
  { id: 'backlog', label: 'Бэклог', color: '#7C8FA3' },
  { id: 'planned', label: 'Запланировано', color: '#3D7EA6' },
  { id: 'inprogress', label: 'В работе', color: '#00A9A5' },
  { id: 'review', label: 'На проверке', color: '#E09B3D' },
  { id: 'done', label: 'Выполнено', color: '#2E9E6B' }
];
const STATUS_MAP = Object.fromEntries(STATUSES.map((s) => [s.id, s]));

const PRIORITIES = [
  { id: 'low', label: 'Низкий', color: '#7C8FA3' },
  { id: 'medium', label: 'Средний', color: '#2F7FA8' },
  { id: 'high', label: 'Высокий', color: '#E06A47' },
  { id: 'critical', label: 'Критический', color: '#D14343' }
];
const PRIORITY_MAP = Object.fromEntries(PRIORITIES.map((p) => [p.id, p]));
const PRIORITY_RANK = { critical: 4, high: 3, medium: 2, low: 1 };

const PROJECT_STATUSES = [
  { id: 'planned', label: 'Планируется', color: '#3D7EA6' },
  { id: 'active', label: 'Активный', color: '#00A9A5' },
  { id: 'paused', label: 'Приостановлен', color: '#E09B3D' },
  { id: 'completed', label: 'Завершён', color: '#2E9E6B' },
  { id: 'archived', label: 'Архивный', color: '#7C8FA3' }
];
const PROJECT_STATUS_MAP = Object.fromEntries(PROJECT_STATUSES.map((s) => [s.id, s]));

const ROLE_LABELS = {
  admin: 'Администратор',
  manager: 'Руководитель проекта',
  employee: 'Сотрудник'
};

const AVATAR_COLORS = ['#0B2E4F', '#007C79', '#2A7299', '#B84A2E', '#1B2735', '#3E7A6C', '#4C6F9E', '#A9553E'];

/* ============================== HELPERS ============================== */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

function plural(n, forms) {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last > 1 && last < 5) return forms[1];
  if (last === 1) return forms[0];
  return forms[2];
}

function pluralize(n, one, few, many) {
  return `${n} ${plural(n, [one, few, many])}`;
}

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function capitalize(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : str;
}

function fmtShort(iso) {
  if (!iso) return 'Без срока';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Без срока';
  const now = new Date();
  const opts = { day: 'numeric', month: 'short' };
  if (d.getFullYear() !== now.getFullYear()) opts.year = 'numeric';
  return new Intl.DateTimeFormat('ru-RU', opts).format(d).replace('.', '');
}

function fmtFull(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}

function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d).replace('.', '');
}

function fmtTime(iso) {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(d);
}

function formatDue(iso) {
  if (!iso) return 'Без срока';
  const d = startOfDay(iso);
  const today = startOfDay(new Date());
  const diff = Math.round((d - today) / DAY_MS);
  if (diff === 0) return 'Сегодня';
  if (diff === 1) return 'Завтра';
  if (diff === -1) return 'Вчера';
  return fmtShort(iso);
}

function dueClass(task) {
  if (!task || !task.dueDate) return '';
  const diff = Math.round((startOfDay(task.dueDate) - startOfDay(new Date())) / DAY_MS);
  if (task.status !== 'done' && diff < 0) return 'is-overdue';
  if (diff === 0 && task.status !== 'done') return 'is-today';
  return '';
}

function isOverdue(task) {
  return !!task && task.status !== 'done' && !!task.dueDate &&
    startOfDay(task.dueDate).getTime() < startOfDay(new Date()).getTime();
}

function daysUntil(iso) {
  if (!iso) return Infinity;
  return Math.round((startOfDay(iso) - startOfDay(new Date())) / DAY_MS);
}

function relativeTime(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 45000) return 'только что';
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins} мин назад`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ч назад`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'вчера';
  if (days < 7) return `${days} дн назад`;
  return fmtShort(iso);
}

function dateInputValue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isoFromDateInput(value) {
  if (!value) return null;
  const d = new Date(`${value}T18:00:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function isThisWeek(iso) {
  if (!iso) return false;
  const today = startOfDay(new Date());
  const d = startOfDay(iso);
  if (d < today) return false;
  const toSunday = (7 - today.getDay()) % 7;
  const end = addDays(today, toSunday);
  end.setHours(23, 59, 59, 999);
  return d <= end;
}

function isThisMonth(iso) {
  if (!iso) return false;
  const d = new Date(iso);
  const now = new Date();
  return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear() && startOfDay(d) >= startOfDay(now);
}

function weekdayDate() {
  return capitalize(new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()));
}

function roleLabel(role) {
  return ROLE_LABELS[role] || role;
}

function statusLabel(id) {
  return STATUS_MAP[id]?.label || id || '—';
}
function priorityLabel(id) {
  return PRIORITY_MAP[id]?.label || id || '—';
}
function projectStatusLabel(id) {
  return PROJECT_STATUS_MAP[id]?.label || id || '—';
}

function initials(name) {
  return String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0)).join('').toUpperCase();
}

function avatarColor(id) {
  const str = String(id || '');
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function avatar(user, size = 'md', cls = '') {
  if (!user) {
    return `<span class="avatar avatar--${size} ${cls}" style="background:#94A3B2">?</span>`;
  }
  const inner = user.avatar
    ? `<img src="${esc(user.avatar)}" alt="${esc(user.name)}">`
    : esc(initials(user.name));
  return `<span class="avatar avatar--${size} ${cls}" style="background:${user.avatar ? '#E7EEF5' : avatarColor(user.id)}" title="${esc(user.name)}">${inner}</span>`;
}

function avatarStack(users, max = 4, size = 'sm') {
  const shown = users.slice(0, max);
  const rest = users.length - shown.length;
  return `<span class="avatar-stack">${shown.map((u) => avatar(u, size)).join('')}${rest > 0 ? `<span class="avatar-stack__more">+${rest}</span>` : ''}</span>`;
}

function statusBadge(status, withDot = true) {
  const s = STATUS_MAP[status] || STATUSES[0];
  return `<span class="badge badge--status badge--${s.id}">${withDot ? '<span class="dot"></span>' : ''}${esc(s.label)}</span>`;
}
function priorityBadge(priority) {
  const p = PRIORITY_MAP[priority] || PRIORITIES[1];
  return `<span class="badge badge--priority badge--${p.id}"><span class="dot"></span>${esc(p.label)}</span>`;
}
function projectStatusBadge(status) {
  const s = PROJECT_STATUS_MAP[status] || PROJECT_STATUSES[0];
  return `<span class="badge badge--project-${s.id}"><span class="dot"></span>${esc(s.label)}</span>`;
}
function roleBadge(role) {
  return `<span class="badge">${esc(roleLabel(role))}</span>`;
}

function priorityDot(priority) {
  const p = PRIORITY_MAP[priority] || PRIORITIES[1];
  return `<span class="status-dot" style="background:${p.color}"></span>`;
}

function verb(user, male, female) {
  if (!user) return male;
  return user.gender === 'f' ? female : male;
}

function loadInfo(active) {
  const pct = Math.min(100, Math.round((active / 6) * 100));
  if (pct <= 40) return { pct, label: 'Свободен', cls: 'low' };
  if (pct <= 78) return { pct, label: 'Оптимально', cls: 'mid' };
  return { pct, label: 'Высокая', cls: 'high' };
}

function guessedGender(name) {
  const first = String(name || '').trim().split(/\s+/)[0] || '';
  return /[ая]$/i.test(first) && !/[ий]$/i.test(first) ? 'f' : 'm';
}

function projectAccent(project) {
  const map = { p1: '#00A9A5', p2: '#4CC9F0', p3: '#FF7A59' };
  return map[project.id] || ['#00A9A5', '#4CC9F0', '#FF7A59', '#2F7FA8'][project.id.length % 4];
}

/* ============================== SEED DATA ============================== */
function seedState() {
  const now = new Date();
  const at = (days, hour = 18, minute = 0) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
  };
  const created = (daysAgo, hour = 10) => at(-daysAgo, hour, 0);

  const users = [
    { id: 'u1', name: 'Анна Волкова', position: 'Операционный директор', email: 'anna@nordflow.ru', role: 'admin', password: 'demo123', gender: 'f', avatar: null, createdAt: at(-420, 9) },
    { id: 'u2', name: 'Максим Орлов', position: 'Руководитель проекта', email: 'maxim@nordflow.ru', role: 'manager', password: 'demo123', gender: 'm', avatar: null, createdAt: at(-380, 9) },
    { id: 'u3', name: 'Елена Соколова', position: 'Дизайнер', email: 'elena@nordflow.ru', role: 'employee', password: 'demo123', gender: 'f', avatar: null, createdAt: at(-310, 9) },
    { id: 'u4', name: 'Илья Морозов', position: 'Frontend-разработчик', email: 'ilya@nordflow.ru', role: 'employee', password: 'demo123', gender: 'm', avatar: null, createdAt: at(-290, 9) },
    { id: 'u5', name: 'Виктор Лебедев', position: 'Backend-разработчик', email: 'viktor@nordflow.ru', role: 'employee', password: 'demo123', gender: 'm', avatar: null, createdAt: at(-265, 9) },
    { id: 'u6', name: 'Ольга Крылова', position: 'Маркетолог', email: 'olga@nordflow.ru', role: 'employee', password: 'demo123', gender: 'f', avatar: null, createdAt: at(-240, 9) },
    { id: 'u7', name: 'Дмитрий Фролов', position: 'Тестировщик', email: 'dmitry@nordflow.ru', role: 'employee', password: 'demo123', gender: 'm', avatar: null, createdAt: at(-210, 9) },
    { id: 'u8', name: 'Мария Белова', position: 'Аналитик', email: 'maria@nordflow.ru', role: 'employee', password: 'demo123', gender: 'f', avatar: null, createdAt: at(-190, 9) }
  ];

  const projects = [
    {
      id: 'p1', name: 'Сайт GreenStone', leadId: 'u2',
      description: 'Корпоративный сайт для клиента GreenStone: новый каталог натурального камня, страницы проектов и конверсионная форма заявки. Работаем в тесной связке с дизайном и клиентской командой.',
      members: ['u1', 'u2', 'u3', 'u4', 'u5', 'u7', 'u8'],
      startDate: at(-45, 10), dueDate: at(30, 18), status: 'active',
      allowEmployeeCreate: true, createdAt: at(-46, 10), createdBy: 'u1'
    },
    {
      id: 'p2', name: 'Рекламная кампания NordFlow', leadId: 'u2',
      description: 'Запуск квартальной кампании в LinkedIn и на профильных площадках: креативы, лендинг, аналитика и серия писем для B2B-аудитории.',
      members: ['u1', 'u2', 'u3', 'u6', 'u7'],
      startDate: at(-20, 10), dueDate: at(14, 18), status: 'active',
      allowEmployeeCreate: true, createdAt: at(-21, 10), createdBy: 'u1'
    },
    {
      id: 'p3', name: 'Автоматизация отдела продаж', leadId: 'u2',
      description: 'Внутренний проект по автоматизации воронки: интеграция Bitrix24 с 1С, автописьма, квалификация лидов и прозрачный дашборд по сделкам для руководителей.',
      members: ['u1', 'u2', 'u4', 'u5', 'u7', 'u8'],
      startDate: at(-60, 10), dueDate: at(45, 18), status: 'active',
      allowEmployeeCreate: true, createdAt: at(-61, 10), createdBy: 'u1'
    }
  ];

  const specs = [
    {
      n: 101, title: 'Дизайн-концепция главной страницы', projectId: 'p1', status: 'review', assigneeId: 'u3', creatorId: 'u2', priority: 'high', due: 2, age: 14,
      description: 'Собрать концепцию главной страницы сайта GreenStone: крупный каталог, истории проектов и блок с формой заявки.\n\nВ макете показать два сценария: знакомство с породой камня и быстрый переход к проектам. Учесть пожелания клиента по «воздуху» и скандинавской сдержанности.',
      tags: ['дизайн', 'UI', 'GreenStone'],
      attachments: [{ id: 'a1', name: 'Макет главной в Figma', url: 'https://figma.com' }, { id: 'a2', name: 'Бриф клиента', url: 'https://drive.google.com' }],
      comments: [
        { u: 'u2', t: 'Елена, концепция получилась спокойной и дорогой. Клиенту особенно понравился блок с фактурами камня.', age: 3 },
        { u: 'u3', t: 'Спасибо! Тогда собираю финальную версию и готовлю компоненты для передачи в вёрстку.', age: 1 },
        { u: 'u1', t: 'Не забываем про мобильную версию: на смартфоне каталог должен читаться без горизонтальной прокрутки.', age: 0 }
      ],
      by: 'u3'
    },
    {
      n: 102, title: 'Вёрстка адаптивного лендинга', projectId: 'p1', status: 'inprogress', assigneeId: 'u4', creatorId: 'u2', priority: 'high', due: 5, age: 11,
      description: 'Сверстать лендинг GreenStone по утверждённому макету. Поддержать десктоп, планшет и смартфон, проверить сетку и состояния формы заявки.\n\nОсобое внимание — блоку каталога и загрузке изображений.',
      tags: ['frontend', 'верстка', 'адаптив'],
      attachments: [{ id: 'a3', name: 'Репозиторий проекта', url: 'https://github.com' }],
      comments: [
        { u: 'u2', t: 'Илья, начни с первого экрана и каталога. Форму заявки подключим после бэкенда.', age: 4 },
        { u: 'u4', t: 'Принял. Первый экран и сетка каталога уже готовы, сегодня заканчиваю карточки.', age: 1 }
      ]
    },
    {
      n: 103, title: 'Разработать API каталога камней', projectId: 'p1', status: 'inprogress', assigneeId: 'u5', creatorId: 'u2', priority: 'critical', due: -2, age: 18,
      description: 'Реализовать API каталога: список пород, фильтры по типу и цвету, карточка камня и изображения в разных размерах.\n\nНужны понятные ошибки и базовая документация для фронтенда. Срок уже прошёл — согласовать новый этап с руководителем проекта.',
      tags: ['backend', 'API', 'каталог'],
      attachments: [{ id: 'a4', name: 'Схема данных', url: 'https://drive.google.com' }],
      comments: [
        { u: 'u2', t: 'Виктор, вижу просрочку. Что нужно, чтобы закрыть API до конца недели?', age: 2 },
        { u: 'u5', t: 'Осталась выгрузка изображений. Сегодня освобожусь и доделаю, завтра покажу на проверку.', age: 1 }
      ]
    },
    {
      n: 104, title: 'Тестирование формы заявки', projectId: 'p1', status: 'planned', assigneeId: 'u7', creatorId: 'u2', priority: 'medium', due: 7, age: 8,
      description: 'Подготовить чек-лист и прогнать форму заявки: обязательные поля, маска телефона, ошибки валидации, отправка и письмо-подтверждение.\n\nПроверить на Chrome, Safari и мобильных устройствах.',
      tags: ['QA', 'формы', 'GreenStone'],
      attachments: [],
      comments: [{ u: 'u7', t: 'Добавлю в чек-лист проверку повторной отправки и поведения при медленной сети.', age: 2 }]
    },
    {
      n: 105, title: 'Аудит требований клиента', projectId: 'p1', status: 'done', assigneeId: 'u8', creatorId: 'u1', priority: 'medium', due: -8, age: 20,
      description: 'Свести все пожелания клиента из встреч и переписки в единый документ, отметить противоречия и приоритизировать объём первой версии.',
      tags: ['аналитика', 'требования'],
      attachments: [{ id: 'a5', name: 'Итоговый документ требований', url: 'https://docs.google.com' }],
      comments: [{ u: 'u1', t: 'Спасибо, документ очень помог на встрече с клиентом. Зафиксировали первый релиз.', age: 8 }]
    },
    {
      n: 106, title: 'Прототип каталога в Figma', projectId: 'p1', status: 'done', assigneeId: 'u3', creatorId: 'u2', priority: 'high', due: -12, age: 24,
      description: 'Собрать кликабельный прототип каталога: фильтры, карточка камня, переход к проектам. Согласовать сценарий с клиентом.',
      tags: ['дизайн', 'прототип'], attachments: [], comments: []
    },
    {
      n: 107, title: 'Настроить SEO-метаданные', projectId: 'p1', status: 'backlog', assigneeId: 'u4', creatorId: 'u8', priority: 'low', due: 18, age: 6,
      description: 'Добавить title, description, Open Graph и микроразметку для страниц каталога и проектов. Подготовить карту сайта.',
      tags: ['SEO', 'frontend'], attachments: [], comments: []
    },
    {
      n: 108, title: 'Интеграция с CRM клиента', projectId: 'p1', status: 'planned', assigneeId: 'u5', creatorId: 'u2', priority: 'high', due: 12, age: 9,
      description: 'Передавать заявки с сайта в CRM клиента через webhook. Предусмотреть очередь и повторные попытки при недоступности CRM.\n\nСогласовать формат полей с аналитиком.',
      tags: ['интеграция', 'backend'], attachments: [], comments: []
    },
    {
      n: 109, title: 'Подготовить контент для карточек камней', projectId: 'p1', status: 'backlog', assigneeId: 'u8', creatorId: 'u2', priority: 'medium', due: 20, age: 5,
      description: 'Собрать описания для 12 пород камня: происхождение, характеристики, сценарии применения. Проверить факты и единый тон текста.',
      tags: ['контент', 'каталог'], attachments: [], comments: []
    },
    {
      n: 110, title: 'Кроссбраузерная проверка Safari', projectId: 'p1', status: 'review', assigneeId: 'u7', creatorId: 'u4', priority: 'low', due: 1, age: 7,
      description: 'Проверить вёрстку и интерактив в Safari на macOS и iOS. Зафиксировать расхождения с Chrome в отдельном списке.',
      tags: ['QA', 'Safari'], attachments: [], comments: [{ u: 'u4', t: 'Дмитрий, обрати внимание на залипание hover на карточках каталога.', age: 1 }]
    },
    {
      n: 111, title: 'Исправить ошибку загрузки изображений', projectId: 'p1', status: 'inprogress', assigneeId: 'u4', creatorId: 'u2', priority: 'critical', due: -1, age: 4,
      description: 'На карточке камня не подгружается второе изображение при переключении галереи. Ошибка воспроизводится в Safari и на медленной сети.\n\nНужно исправить до демонстрации клиенту.',
      tags: ['баг', 'frontend', 'срочно'],
      attachments: [{ id: 'a6', name: 'Видео с воспроизведением', url: 'https://drive.google.com' }],
      comments: [
        { u: 'u2', t: 'Илья, это блокирует демо в четверг. Подними приоритет, пожалуйста.', age: 1 },
        { u: 'u7', t: 'Воспроизвёл у себя на iOS. Похоже на гонку при смене src.', age: 1 }
      ]
    },
    {
      n: 112, title: 'Медиаплан на квартал', projectId: 'p2', status: 'done', assigneeId: 'u6', creatorId: 'u2', priority: 'high', due: -5, age: 16,
      description: 'Собрать медиаплан кампании: каналы, бюджеты, форматы, сроки запуска и ожидаемые показатели. Согласовать с операционным директором.',
      tags: ['маркетинг', 'медиаплан'], attachments: [{ id: 'a7', name: 'Медиаплан Q1', url: 'https://docs.google.com' }], comments: []
    },
    {
      n: 113, title: 'Дизайн баннеров для LinkedIn', projectId: 'p2', status: 'inprogress', assigneeId: 'u3', creatorId: 'u2', priority: 'high', due: 3, age: 10,
      description: 'Подготовить комплект баннеров под три сегмента аудитории. Все размеры для ленты и боковой колонки, с учётом безопасных зон.',
      tags: ['дизайн', 'реклама', 'LinkedIn'],
      attachments: [{ id: 'a8', name: 'Баннеры (Figma)', url: 'https://figma.com' }],
      comments: [{ u: 'u6', t: 'Елена, для второго сегмента нужен более деловой тон, меньше акцента на эмоции.', age: 2 }]
    },
    {
      n: 114, title: 'Лендинг рекламной кампании', projectId: 'p2', status: 'planned', assigneeId: 'u4', creatorId: 'u2', priority: 'high', due: 9, age: 8,
      description: 'Сверстать лендинг кампании: первый экран, преимущества, кейсы, форма заявки. Подключить UTM-метки и события аналитики.',
      tags: ['frontend', 'лендинг'], attachments: [], comments: [{ u: 'u2', t: 'Илья, макет будет в пятницу. Можно начать с каркаса и первого экрана.', age: 1 }]
    },
    {
      n: 115, title: 'Настроить аналитику UTM', projectId: 'p2', status: 'planned', assigneeId: 'u8', creatorId: 'u2', priority: 'medium', due: 4, age: 6,
      description: 'Согласовать структуру UTM-меток, настроить цели и события, проверить передачу данных в аналитику. Подготовить короткую инструкцию для маркетинга.',
      tags: ['аналитика', 'UTM'], attachments: [], comments: []
    },
    {
      n: 116, title: 'Тексты для рекламных объявлений', projectId: 'p2', status: 'review', assigneeId: 'u6', creatorId: 'u2', priority: 'medium', due: 0, age: 9,
      description: 'Написать варианты объявлений для LinkedIn и профильных площадок. Две гипотезы тона: рациональная и экспертно-партнёрская.',
      tags: ['контент', 'реклама'], attachments: [], comments: [
        { u: 'u6', t: 'Готово, добавила по три варианта на каждый сегмент. Жду комментариев.', age: 1 },
        { u: 'u2', t: 'Посмотрю сегодня до конца дня, срок как раз подходит.', age: 0 }
      ]
    },
    {
      n: 117, title: 'Согласовать бюджет кампании', projectId: 'p2', status: 'backlog', assigneeId: 'u2', creatorId: 'u1', priority: 'critical', due: 6, age: 7,
      description: 'Свести бюджеты по каналам, защитить распределение перед руководством и зафиксировать финальные суммы в медиаплане.',
      tags: ['бюджет', 'согласование'], attachments: [], comments: []
    },
    {
      n: 118, title: 'A/B тест посадочной страницы', projectId: 'p2', status: 'backlog', assigneeId: 'u7', creatorId: 'u2', priority: 'low', due: 21, age: 4,
      description: 'Подготовить план A/B теста: гипотеза, метрики, длительность, минимальная выборка. После запуска лендинга — реализовать тест.',
      tags: ['тест', 'аналитика'], attachments: [], comments: []
    },
    {
      n: 119, title: 'Подготовить email-рассылку', projectId: 'p2', status: 'inprogress', assigneeId: 'u6', creatorId: 'u2', priority: 'medium', due: -3, age: 12,
      description: 'Собрать серию из трёх писем для базы B2B-контактов. Тексты, темы, кнопки и проверка отображения в почтовых клиентах.',
      tags: ['email', 'маркетинг'], attachments: [], comments: [{ u: 'u6', t: 'Два письма готовы, третье задерживаю из-за согласования оффера.', age: 2 }]
    },
    {
      n: 120, title: 'Проверить креативы перед запуском', projectId: 'p2', status: 'review', assigneeId: 'u2', creatorId: 'u1', priority: 'high', due: 2, age: 5,
      description: 'Финальная проверка баннеров и текстов перед загрузкой в рекламный кабинет: бренд, юридические формулировки, размеры и ссылки.',
      tags: ['бренд', 'проверка'], attachments: [], comments: [{ u: 'u1', t: 'Максим, обрати внимание на дисклеймер в нижней части баннеров.', age: 0 }]
    },
    {
      n: 121, title: 'Карта процессов отдела продаж', projectId: 'p3', status: 'review', assigneeId: 'u8', creatorId: 'u2', priority: 'high', due: 1, age: 15,
      description: 'Описать текущую воронку продаж от лида до сделки, отметить ручные операции и точки для автоматизации. Согласовать с руководителем продаж.',
      tags: ['аналитика', 'процессы'],
      attachments: [{ id: 'a9', name: 'Карта процессов', url: 'https://miro.com' }],
      comments: [
        { u: 'u2', t: 'Мария, добавь, пожалуйста, этап повторной квалификации — он часто теряется.', age: 2 },
        { u: 'u8', t: 'Добавила. На схеме теперь 9 этапов и 4 точки автоматизации.', age: 1 }
      ]
    },
    {
      n: 122, title: 'Интеграция Bitrix24 и 1С', projectId: 'p3', status: 'inprogress', assigneeId: 'u5', creatorId: 'u2', priority: 'critical', due: 8, age: 19,
      description: 'Настроить двустороннюю передачу сделок и счетов между Bitrix24 и 1С. Обеспечить идемпотентность и журнал ошибок.\n\nИнтеграция критична для закрытия месяца.',
      tags: ['интеграция', 'Bitrix24', '1С'],
      attachments: [{ id: 'a10', name: 'Спецификация интеграции', url: 'https://docs.google.com' }],
      comments: [
        { u: 'u5', t: 'Основной обмен готов, остались корректировки по счетам и обработка дублей.', age: 3 },
        { u: 'u8', t: 'Со стороны аналитики маппинг полей финальный, можно тестировать.', age: 1 }
      ]
    },
    {
      n: 123, title: 'Скрипты автоматических писем', projectId: 'p3', status: 'planned', assigneeId: 'u4', creatorId: 'u8', priority: 'medium', due: 11, age: 7,
      description: 'Реализовать шаблоны писем для ключевых этапов сделки и подключить их к событиям CRM. Предусмотреть переменные и проверку пустых полей.',
      tags: ['автоматизация', 'frontend'], attachments: [], comments: []
    },
    {
      n: 124, title: 'Дашборд по сделкам', projectId: 'p3', status: 'inprogress', assigneeId: 'u8', creatorId: 'u1', priority: 'high', due: -4, age: 22,
      description: 'Собрать дашборд для руководителей: конверсия по этапам, средний чек, застрявшие сделки и нагрузка менеджеров. Срок прошёл — нужен новый план.',
      tags: ['дашборд', 'аналитика'],
      attachments: [{ id: 'a11', name: 'Прототип дашборда', url: 'https://drive.google.com' }],
      comments: [
        { u: 'u1', t: 'Мария, дашборд нужен к встрече в понедельник. Что успеваем показать?', age: 2 },
        { u: 'u8', t: 'Готовы конверсия и воронка. Блок нагрузки менеджеров доделаю завтра.', age: 1 }
      ]
    },
    {
      n: 125, title: 'Тестирование сценария сделки', projectId: 'p3', status: 'backlog', assigneeId: 'u7', creatorId: 'u2', priority: 'medium', due: 15, age: 5,
      description: 'Прогнать сквозной сценарий сделки: создание лида, квалификация, счёт, оплата и закрытие. Проверить работу роботов и уведомлений.',
      tags: ['QA', 'сделки'], attachments: [], comments: []
    },
    {
      n: 126, title: 'Инструкция для менеджеров', projectId: 'p3', status: 'backlog', assigneeId: 'u8', creatorId: 'u2', priority: 'low', due: 25, age: 3,
      description: 'Подготовить короткую инструкцию по новым автоматизациям: что изменилось, как работать с квалификацией лидов и где смотреть ошибки.',
      tags: ['документация', 'обучение'], attachments: [], comments: []
    },
    {
      n: 127, title: 'Настроить робота квалификации лидов', projectId: 'p3', status: 'done', assigneeId: 'u5', creatorId: 'u2', priority: 'high', due: -6, age: 17,
      description: 'Настроить сценарий квалификации: автоматическое обогащение лида, проверка обязательных полей и распределение по менеджерам.',
      tags: ['автоматизация', 'лиды'], attachments: [], comments: []
    },
    {
      n: 128, title: 'Аудит текущих интеграций', projectId: 'p3', status: 'done', assigneeId: 'u5', creatorId: 'u1', priority: 'medium', due: -10, age: 26,
      description: 'Проверить три существующие интеграции на устойчивость, журналирование и обработку ошибок. Собрать рекомендации по улучшению.',
      tags: ['аудит', 'интеграции'], attachments: [], comments: []
    },
    {
      n: 129, title: 'Согласовать ТЗ на доработку', projectId: 'p3', status: 'planned', assigneeId: 'u2', creatorId: 'u2', priority: 'high', due: 13, age: 8,
      description: 'Собрать замечания после демо, обновить техническое задание и согласовать объём следующей итерации с отделом продаж.',
      tags: ['ТЗ', 'планирование'], attachments: [], comments: []
    },
    {
      n: 130, title: 'Резервное копирование данных', projectId: 'p3', status: 'review', assigneeId: 'u5', creatorId: 'u8', priority: 'medium', due: 0, age: 9,
      description: 'Настроить ежедневное резервное копирование базы и файлов, проверить восстановление на тестовом окружении.',
      tags: ['инфраструктура', 'бэкап'], attachments: [], comments: [{ u: 'u5', t: 'Бэкап настроен, сегодня проверю восстановление и приложу отчёт.', age: 0 }]
    },
    {
      n: 131, title: 'Утвердить бюджет рекламной кампании', projectId: 'p2', status: 'review', assigneeId: 'u1', creatorId: 'u2', priority: 'critical', due: 3, age: 6,
      description: 'Свести финальные суммы по каналам кампании и утвердить распределение бюджета. После согласования зафиксировать версию медиаплана и передать её в закупку рекламы.',
      tags: ['бюджет', 'согласование', 'NordFlow'],
      attachments: [{ id: 'a12', name: 'Медиаплан Q1', url: 'https://docs.google.com' }],
      comments: [
        { u: 'u2', t: 'Анна, обновил суммы после встречи: предложение по LinkedIn и профильным площадкам внутри согласованного коридора.', age: 1 },
        { u: 'u1', t: 'Посмотрю сегодня. Нужно сверить резерв на тестовые размещения.', age: 0 }
      ]
    },
    {
      n: 132, title: 'Проверить отчёт по загрузке команды', projectId: 'p3', status: 'planned', assigneeId: 'u1', creatorId: 'u2', priority: 'medium', due: 8, age: 3,
      description: 'Проверить сводный отчёт по активным задачам и просрочкам команды. Отметить перегруженных сотрудников и обсудить перераспределение задач на планёрке.',
      tags: ['отчёт', 'команда'], attachments: [], comments: []
    }
  ];

  const tasks = specs.map((spec) => {
    const createdAt = created(spec.age, 10);
    const comments = (spec.comments || []).map((c, i) => ({
      id: `c_${spec.n}_${i}`,
      userId: c.u,
      text: c.t,
      createdAt: at(-c.age, 12 + (i % 5), 20),
      editedAt: null
    }));
    const history = [{ id: `h_${spec.n}_created`, type: 'created', userId: spec.creatorId, createdAt }];
    if (spec.assigneeId !== spec.creatorId) {
      history.push({
        id: `h_${spec.n}_assign`, type: 'assignee', from: null, to: spec.assigneeId,
        userId: spec.creatorId, createdAt: new Date(new Date(createdAt).getTime() + 45 * 60000).toISOString()
      });
    }
    const idx = STATUSES.findIndex((s) => s.id === spec.status);
    const startMs = new Date(createdAt).getTime();
    for (let i = 1; i <= idx; i++) {
      const t = startMs + (Date.now() - startMs) * (i / (idx + 1));
      history.push({
        id: `h_${spec.n}_s${i}`, type: 'status', from: STATUSES[i - 1].id, to: STATUSES[i].id,
        userId: spec.by || 'u2', createdAt: new Date(t).toISOString()
      });
    }
    comments.forEach((c) => {
      history.push({ id: `hc_${c.id}`, type: 'comment', userId: c.userId, createdAt: c.createdAt });
    });
    history.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    const updatedAt = history.reduce((max, h) => Math.max(max, new Date(h.createdAt).getTime()), startMs);
    return {
      id: `NDF-${spec.n}`,
      title: spec.title,
      description: spec.description,
      projectId: spec.projectId,
      status: spec.status,
      assigneeId: spec.assigneeId,
      creatorId: spec.creatorId,
      priority: spec.priority,
      createdAt,
      dueDate: at(spec.due, 18),
      tags: spec.tags,
      attachments: spec.attachments,
      comments,
      history,
      updatedAt: new Date(updatedAt).toISOString()
    };
  });

  const notifications = [
    { id: 'nt1', userId: 'u4', type: 'assigned', text: 'Вам назначена задача NDF-114 «Лендинг рекламной кампании»', taskId: 'NDF-114', projectId: 'p2', createdAt: at(0, 10, 20), read: false },
    { id: 'nt2', userId: 'u4', type: 'comment', text: 'Максим Орлов оставил комментарий к задаче NDF-111', taskId: 'NDF-111', projectId: 'p1', createdAt: at(0, 8, 40), read: false },
    { id: 'nt3', userId: 'u4', type: 'status', text: 'Задача NDF-102 переведена в статус «В работе»', taskId: 'NDF-102', projectId: 'p1', createdAt: at(-1, 16, 10), read: true },
    { id: 'nt4', userId: 'u2', type: 'comment', text: 'Елена Соколова оставила комментарий к задаче NDF-101', taskId: 'NDF-101', projectId: 'p1', createdAt: at(0, 9, 15), read: false },
    { id: 'nt5', userId: 'u2', type: 'status', text: 'Задача NDF-120 ожидает вашей проверки', taskId: 'NDF-120', projectId: 'p2', createdAt: at(-1, 12, 0), read: false },
    { id: 'nt6', userId: 'u2', type: 'assigned', text: 'Вам назначена задача NDF-129 «Согласовать ТЗ на доработку»', taskId: 'NDF-129', projectId: 'p3', createdAt: at(-2, 11, 30), read: true },
    { id: 'nt7', userId: 'u1', type: 'status', text: 'Максим Орлов перевёл задачу NDF-103 в статус «В работе»', taskId: 'NDF-103', projectId: 'p1', createdAt: at(0, 7, 50), read: false },
    { id: 'nt8', userId: 'u3', type: 'comment', text: 'Максим Орлов оставил комментарий к задаче NDF-101', taskId: 'NDF-101', projectId: 'p1', createdAt: at(0, 9, 20), read: false },
    { id: 'nt9', userId: 'u5', type: 'comment', text: 'Мария Белова оставила комментарий к задаче NDF-122', taskId: 'NDF-122', projectId: 'p3', createdAt: at(-1, 14, 5), read: false },
    { id: 'nt10', userId: 'u6', type: 'assigned', text: 'Вам назначена задача NDF-116 «Тексты для рекламных объявлений»', taskId: 'NDF-116', projectId: 'p2', createdAt: at(-1, 10, 0), read: false },
    { id: 'nt11', userId: 'u7', type: 'assigned', text: 'Вам назначена задача NDF-125 «Тестирование сценария сделки»', taskId: 'NDF-125', projectId: 'p3', createdAt: at(-2, 15, 35), read: false },
    { id: 'nt12', userId: 'u8', type: 'status', text: 'Задача NDF-124 переведена в статус «В работе»', taskId: 'NDF-124', projectId: 'p3', createdAt: at(-1, 9, 10), read: false }
  ];

  return {
    version: 1,
    users,
    projects,
    tasks,
    notifications,
    nextTaskNumber: 133
  };
}

/* ============================== STORE ============================== */
function loadState() {
  try {
    const raw = localStorage.getItem(LS_STATE);
    if (!raw) return seedState();
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.users) || !Array.isArray(parsed.projects) || !Array.isArray(parsed.tasks)) {
      return seedState();
    }
    if (!Array.isArray(parsed.notifications)) parsed.notifications = [];
    if (!parsed.nextTaskNumber) {
      const maxNum = parsed.tasks.reduce((max, task) => {
        const num = Number(String(task.id || '').replace(/\D/g, ''));
        return Number.isFinite(num) ? Math.max(max, num) : max;
      }, 100);
      parsed.nextTaskNumber = maxNum + 1;
    }
    return parsed;
  } catch (err) {
    console.warn('Не удалось прочитать данные, создаём демо-набор.', err);
    return seedState();
  }
}

let state = loadState();
let currentUserId = null;
let theme = readTheme();

const ui = {
  taskView: 'list',
  taskFilters: { q: '', status: '', project: '', priority: '', due: '', overdue: false },
  projectsFilter: 'all',
  boardTab: 'backlog',
  boardKey: '',
  taskTab: 'comments',
  editingCommentId: null,
  notificationFilter: 'all',
  usersQuery: '',
  usersRole: '',
  modal: null,
  searchQuery: '',
  confirm: null,
  lastRoute: ''
};

function saveState() {
  try {
    localStorage.setItem(LS_STATE, JSON.stringify(state));
  } catch (err) {
    console.error('Не удалось сохранить данные', err);
    toast('Не хватает места в localStorage. Удалите большое фото профиля.', 'error');
  }
}

function readTheme() {
  try {
    const saved = localStorage.getItem(LS_THEME);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch (e) { return 'light'; }
}

function saveSession() {
  try {
    if (currentUserId) localStorage.setItem(LS_SESSION, JSON.stringify({ userId: currentUserId, at: Date.now() }));
    else localStorage.removeItem(LS_SESSION);
  } catch (e) { /* noop */ }
}

function readSession() {
  try {
    const raw = localStorage.getItem(LS_SESSION);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data && data.userId ? data.userId : null;
  } catch (e) { return null; }
}

/* ============================== DOMAIN HELPERS ============================== */
function getUser(id) { return state.users.find((u) => u.id === id) || null; }
function getProject(id) { return state.projects.find((p) => p.id === id) || null; }
function getTask(id) { return state.tasks.find((t) => t.id === id) || null; }
function currentUser() { return getUser(currentUserId); }

function isAdmin(user = currentUser()) { return !!user && user.role === 'admin'; }
function isManager(user = currentUser()) { return !!user && (user.role === 'admin' || user.role === 'manager'); }

function accessibleProjects(user = currentUser()) {
  if (!user) return [];
  if (user.role === 'admin') return state.projects.slice();
  return state.projects.filter((p) => p.leadId === user.id || p.members.includes(user.id));
}

function canAccessProject(user, projectId) {
  const project = getProject(projectId);
  if (!user || !project) return false;
  return user.role === 'admin' || project.leadId === user.id || project.members.includes(user.id);
}

function visibleTasks(user = currentUser()) {
  if (!user) return [];
  if (user.role === 'admin') return state.tasks.slice();
  const ids = new Set(accessibleProjects(user).map((p) => p.id));
  return state.tasks.filter((t) => ids.has(t.projectId));
}

function myTasks(user = currentUser()) {
  if (!user) return [];
  return state.tasks.filter((t) => t.assigneeId === user.id);
}

function projectTasks(projectId) {
  return state.tasks.filter((t) => t.projectId === projectId);
}

function openTaskCount(tasks) {
  return tasks.filter((t) => t.status !== 'done').length;
}

function projectProgress(projectId) {
  const tasks = projectTasks(projectId);
  const done = tasks.filter((t) => t.status === 'done').length;
  return { total: tasks.length, done, pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0 };
}

function unreadNotifications(userId = currentUserId) {
  return state.notifications.filter((n) => n.userId === userId && !n.read);
}

function userWorkload(userId) {
  const tasks = visibleTasks().filter((t) => t.assigneeId === userId);
  const active = tasks.filter((t) => t.status !== 'done');
  return {
    active: active.length,
    overdue: active.filter(isOverdue).length,
    done: tasks.filter((t) => t.status === 'done').length
  };
}

function canManageProject(project, user = currentUser()) {
  if (!user || !project) return false;
  return user.role === 'admin' || project.leadId === user.id;
}

function canCreateTask(projectId, user = currentUser()) {
  const project = getProject(projectId);
  if (!user || !project || project.status === 'archived') return false;
  if (!canAccessProject(user, projectId)) return false;
  if (user.role === 'admin' || project.leadId === user.id) return true;
  return project.allowEmployeeCreate;
}

function canEditTask(task, user = currentUser()) {
  if (!task || !user) return false;
  const project = getProject(task.projectId);
  if (!project || project.status === 'archived') return false;
  if (user.role === 'admin' || project.leadId === user.id) return true;
  return task.creatorId === user.id;
}

function canMoveTask(task, user = currentUser()) {
  if (!task || !user) return false;
  const project = getProject(task.projectId);
  if (!project || project.status === 'archived') return false;
  return user.role === 'admin' || project.leadId === user.id || task.assigneeId === user.id || task.creatorId === user.id;
}

function canDeleteTask(task, user = currentUser()) {
  if (!task || !user) return false;
  const project = getProject(task.projectId);
  return !!project && (user.role === 'admin' || project.leadId === user.id);
}

function canComment(task, user = currentUser()) {
  if (!task || !user) return false;
  const project = getProject(task.projectId);
  if (!project || project.status === 'archived') return false;
  return canAccessProject(user, task.projectId);
}

function canAddAttachment(task, user = currentUser()) {
  if (!task || !user) return false;
  const project = getProject(task.projectId);
  return !!project && project.status !== 'archived' && canAccessProject(user, project.id);
}

function canViewEmployeeDetails(user = currentUser()) {
  return !!user && (user.role === 'admin' || user.role === 'manager');
}

function canCreateTaskAnywhere(user = currentUser()) {
  return accessibleProjects(user).some((p) => canCreateTask(p.id, user));
}

/* ============================== UI BASE ============================== */
function applyTheme() {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(LS_THEME, theme); } catch (e) { /* noop */ }
  const btn = $('#themeToggle');
  if (btn) {
    const use = btn.querySelector('use');
    if (use) use.setAttribute('href', theme === 'dark' ? '#i-sun' : '#i-moon');
    btn.title = theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему';
    btn.setAttribute('aria-label', btn.title);
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0C1926' : '#0B2E4F');
}

function toggleTheme() {
  theme = theme === 'dark' ? 'light' : 'dark';
  applyTheme();
  if (parseRoute().section === 'profile') renderView({ keepScroll: true });
  toast(theme === 'dark' ? 'Включена тёмная тема' : 'Включена светлая тема', 'success');
}

function toast(message, type = 'info') {
  const root = $('#toastRoot');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast toast--${type}`;
  const icon = type === 'error' ? '#i-alert' : type === 'success' ? '#i-check-circle' : '#i-bell';
  el.innerHTML = `<svg class="icon"><use href="${icon}"/></svg><span>${esc(message)}</span>`;
  root.appendChild(el);
  setTimeout(() => {
    el.classList.add('is-hiding');
    setTimeout(() => el.remove(), 220);
  }, 3200);
}

/* ============================== NOTIFICATIONS ============================== */
function addNotification(userId, type, text, opts = {}) {
  if (!userId) return null;
  if (opts.dedupeKey && state.notifications.some((n) => n.dedupeKey === opts.dedupeKey && n.userId === userId)) return null;
  const n = {
    id: uid('nt'),
    userId,
    type,
    text,
    taskId: opts.taskId || null,
    projectId: opts.projectId || null,
    createdAt: new Date().toISOString(),
    read: false,
    dedupeKey: opts.dedupeKey || null
  };
  state.notifications.unshift(n);
  if (state.notifications.length > 250) state.notifications.length = 250;
  return n;
}

function ensureDeadlineNotifications(userId) {
  const user = getUser(userId);
  if (!user) return;
  let added = false;
  const today = startOfDay(new Date());
  myTasks(user).forEach((task) => {
    if (task.status === 'done' || !task.dueDate) return;
    const diff = daysUntil(task.dueDate);
    const dueKey = dateInputValue(task.dueDate);
    if (diff < 0) {
      const key = `overdue:${task.id}:${dueKey}`;
      if (!state.notifications.some((n) => n.userId === userId && n.dedupeKey === key)) {
        addNotification(userId, 'overdue', `Задача ${task.id} «${task.title}» просрочена`, {
          taskId: task.id, projectId: task.projectId, dedupeKey: key
        });
        added = true;
      }
    } else if (diff <= 3) {
      const key = `deadline:${task.id}:${dueKey}`;
      if (!state.notifications.some((n) => n.userId === userId && n.dedupeKey === key)) {
        const label = diff === 0 ? 'сегодня' : diff === 1 ? 'завтра' : `через ${diff} дня`;
        addNotification(userId, 'deadline', `Дедлайн по задаче ${task.id} «${task.title}» — ${label}`, {
          taskId: task.id, projectId: task.projectId, dedupeKey: key
        });
        added = true;
      }
    }
  });
  if (added) saveState();
}

function notificationTypeMeta(type) {
  switch (type) {
    case 'overdue': return { icon: '#i-alert', cls: 'overdue' };
    case 'comment': return { icon: '#i-message', cls: 'comment' };
    case 'deadline': return { icon: '#i-clock', cls: 'deadline' };
    case 'assigned': return { icon: '#i-user-plus', cls: '' };
    case 'status': return { icon: '#i-move', cls: '' };
    default: return { icon: '#i-bell', cls: '' };
  }
}

function renderNotificationDropdown() {
  const dropdown = $('#notifDropdown');
  if (!dropdown || !currentUser()) return;
  const all = state.notifications.filter((n) => n.userId === currentUserId).slice(0, 7);
  const unread = unreadNotifications().length;
  dropdown.innerHTML = `
    <div class="notif-dropdown__head">
      <strong>Уведомления</strong>
      ${unread > 0 ? `<button type="button" data-action="notif-mark-all">Прочитать все</button>` : `<span class="tiny muted">Всё прочитано</span>`}
    </div>
    <div class="notif-dropdown__list">
      ${all.length ? all.map(notificationDropdownItem).join('') : `
        <div class="empty empty--sm">
          <span class="empty__icon"><svg class="icon"><use href="#i-bell"/></svg></span>
          <h3>Пока тихо</h3><p>Новые события появятся здесь.</p>
        </div>`}
    </div>
    <a class="notif-dropdown__foot" href="#/notifications" data-action="close-notif-dropdown">Все уведомления</a>`;
}

function notificationDropdownItem(n) {
  const meta = notificationTypeMeta(n.type);
  return `<button type="button" class="notif-item ${n.read ? '' : 'is-unread'}" data-action="notif-open" data-id="${n.id}">
    <span class="notif-item__icon notif-item__icon--${meta.cls}"><svg class="icon"><use href="${meta.icon}"/></svg></span>
    <span class="notif-item__text"><p>${esc(n.text)}</p><span class="notif-item__time">${relativeTime(n.createdAt)}</span></span>
    ${n.read ? '' : '<span class="notif-item__dot"></span>'}
  </button>`;
}

function toggleNotifications(force) {
  if (!currentUser()) return;
  const wrap = $('#notifWrap');
  const dropdown = $('#notifDropdown');
  if (!wrap || !dropdown) return;
  const open = typeof force === 'boolean' ? force : !wrap.classList.contains('is-open');
  if (open) {
    renderNotificationDropdown();
    dropdown.hidden = false;
    wrap.classList.add('is-open');
  } else {
    dropdown.hidden = true;
    wrap.classList.remove('is-open');
  }
  const bell = wrap.querySelector('.notif-bell');
  if (bell) bell.setAttribute('aria-expanded', open ? 'true' : 'false');
}

function openNotification(id) {
  const n = state.notifications.find((x) => x.id === id);
  if (!n) return;
  n.read = true;
  saveState();
  toggleNotifications(false);
  refreshChrome();
  if (parseRoute().section === 'notifications') renderView({ keepScroll: true });
  const task = n.taskId ? getTask(n.taskId) : null;
  if (task && canAccessProject(currentUser(), task.projectId)) {
    openTaskModal(task.id);
  } else if (n.projectId && getProject(n.projectId)) {
    navigate(`/project/${n.projectId}/board`);
  } else if (parseRoute().section === 'notifications') {
    renderView({ keepScroll: true });
  }
}

function markAllNotificationsRead() {
  let changed = false;
  state.notifications.forEach((n) => {
    if (n.userId === currentUserId && !n.read) { n.read = true; changed = true; }
  });
  if (changed) {
    saveState();
    refreshChrome();
    toggleNotifications(false);
    if (parseRoute().section === 'notifications') renderView({ keepScroll: true });
    toast('Все уведомления прочитаны', 'success');
  }
}

/* ============================== AUTH ============================== */
function renderDemoAccounts() {
  const root = $('#demoAccounts');
  if (!root) return;
  const demo = [
    { role: 'admin', email: 'anna@nordflow.ru' },
    { role: 'manager', email: 'maxim@nordflow.ru' },
    { role: 'employee', email: 'ilya@nordflow.ru' }
  ];
  root.innerHTML = demo.map((d) => {
    let user = state.users.find((u) => u.email.toLowerCase() === d.email);
    if (!user) user = state.users.find((u) => u.role === d.role);
    if (!user) return '';
    return `<button type="button" class="demo-card" data-action="demo-login" data-user="${user.id}">
      ${avatar(user, 'sm')}
      <span class="demo-card__text">
        <span class="demo-card__role">${esc(roleLabel(user.role))} · ${esc(user.name)}</span>
        <span class="demo-card__meta">${esc(user.email)}</span>
      </span>
      <svg class="icon demo-card__arrow"><use href="#i-arrow-right"/></svg>
    </button>`;
  }).join('');
}

function showAuth() {
  $('#authScreen').hidden = false;
  $('#appScreen').hidden = true;
  document.body.classList.remove('modal-open');
  closeModal();
  renderDemoAccounts();
  applyTheme();
}

function showApp() {
  $('#authScreen').hidden = true;
  $('#appScreen').hidden = false;
}

function login(email, password) {
  const normalized = String(email || '').trim().toLowerCase();
  const user = state.users.find((u) => u.email.toLowerCase() === normalized);
  const errorEl = $('#loginError');
  const form = $('#loginForm');
  const fail = (msg) => {
    if (errorEl) {
      errorEl.textContent = msg;
      errorEl.hidden = false;
    }
    if (form) {
      form.classList.remove('is-error');
      void form.offsetWidth;
      form.classList.add('is-error');
    }
  };
  if (!normalized || !password) return fail('Введите электронную почту и пароль.');
  if (!user) return fail('Пользователь с такой почтой не найден. Проверьте адрес.');
  if (user.password !== password) return fail('Неверный пароль. Попробуйте ещё раз.');
  if (errorEl) errorEl.hidden = true;
  startSession(user.id);
}

function startSession(userId) {
  const user = getUser(userId);
  if (!user) return;
  currentUserId = user.id;
  saveSession();
  ensureDeadlineNotifications(user.id);
  showApp();
  if (!location.hash || location.hash === '#/' || location.hash === '#') {
    location.hash = '#/home';
  }
  renderApp();
  toast(`С возвращением, ${user.name.split(' ')[0]}!`, 'success');
  const form = $('#loginForm');
  if (form) form.reset();
}

function demoLogin(userId) {
  const user = getUser(userId);
  if (!user) return;
  startSession(user.id);
}

function logout() {
  currentUserId = null;
  saveSession();
  closeModal();
  showAuth();
  if (location.hash !== '' && location.hash !== '#/') {
    history.replaceState(null, '', location.pathname + location.search);
  }
  toast('Вы вышли из аккаунта', 'info');
}

/* ============================== ROUTING ============================== */
function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  const parts = raw.split('/').filter(Boolean);
  const section = parts[0] || 'home';
  return {
    section,
    param: parts[1] || null,
    tab: parts[2] || 'board',
    raw
  };
}

function navigate(path) {
  const target = path.startsWith('/') ? path : `/${path}`;
  const hash = `#${target}`;
  if (location.hash === hash) {
    renderView({ scrollTop: true });
  } else {
    location.hash = hash;
  }
}

function handleRouteChange() {
  const route = parseRoute();
  if (!currentUserId) {
    if (!route.raw || route.section === 'home') {
      showAuth();
    }
    return;
  }
  closeSidebar();
  closeSearch();
  toggleNotifications(false);
  closeModal();
  ui.editingCommentId = null;
  renderApp();
  window.scrollTo({ top: 0, behavior: 'instant' in document.documentElement.style ? 'instant' : 'auto' });
}

function sectionLabel(route) {
  switch (route.section) {
    case 'home': return ['Рабочее пространство', 'Главная'];
    case 'tasks': return ['Рабочее пространство', 'Мои задачи'];
    case 'projects': return ['Рабочее пространство', 'Проекты'];
    case 'project': {
      const p = getProject(route.param);
      return ['Проекты', p ? p.name : 'Проект'];
    }
    case 'team': return ['Рабочее пространство', 'Команда'];
    case 'notifications': return ['Аккаунт', 'Уведомления'];
    case 'profile': return ['Аккаунт', 'Профиль'];
    case 'users': return ['Администрирование', 'Пользователи'];
    default: return ['NordFlow Tasks', 'Главная'];
  }
}

/* ============================== CHROME ============================== */
function refreshChrome() {
  renderNav();
  renderChrome();
  const dropdown = $('#notifDropdown');
  if (dropdown && !dropdown.hidden) renderNotificationDropdown();
}

function renderNav() {
  const nav = $('#mainNav');
  const user = currentUser();
  if (!nav || !user) return;
  const route = parseRoute();
  const active = route.section === 'project' ? 'projects' : route.section;
  const myActive = myTasks(user).filter((t) => t.status !== 'done').length;
  const unread = unreadNotifications(user.id).length;
  const projectsCount = accessibleProjects(user).filter((p) => p.status !== 'archived').length;
  const item = (id, href, icon, label, badge = '') => `
    <a class="nav__link ${active === id ? 'is-active' : ''}" href="#${href}" data-nav="${id}">
      <svg class="icon"><use href="#${icon}"/></svg><span>${label}</span>${badge}
    </a>`;
  nav.innerHTML = `
    <div class="nav__label">Рабочее пространство</div>
    ${item('home', '/home', 'i-home', 'Главная')}
    ${item('tasks', '/tasks', 'i-tasks', 'Мои задачи', myActive ? `<span class="nav__badge">${myActive}</span>` : '')}
    ${item('projects', '/projects', 'i-folder', 'Проекты', projectsCount ? `<span class="nav__badge">${projectsCount}</span>` : '')}
    ${item('team', '/team', 'i-users', 'Команда')}
    <div class="nav__label">Аккаунт</div>
    ${item('notifications', '/notifications', 'i-bell', 'Уведомления', unread ? `<span class="nav__badge nav__badge--accent">${unread > 99 ? '99+' : unread}</span>` : '')}
    ${item('profile', '/profile', 'i-user', 'Профиль')}
    ${user.role === 'admin' ? `<div class="nav__label">Администрирование</div>${item('users', '/users', 'i-admin', 'Пользователи')}` : ''}`;

  const sidebarUser = $('#sidebarUser');
  if (sidebarUser) {
    sidebarUser.innerHTML = `${avatar(user, 'sm')}
      <span class="sidebar__user-text">
        <span class="sidebar__user-name">${esc(user.name)}</span>
        <span class="sidebar__user-role">${esc(roleLabel(user.role))}</span>
      </span>
      <svg class="icon"><use href="#i-chevron-right"/></svg>`;
  }
}

function renderChrome() {
  const user = currentUser();
  if (!user) return;
  const route = parseRoute();
  const labels = sectionLabel(route);
  const eyebrow = $('#pageEyebrow');
  const title = $('#pageTitle');
  if (eyebrow) eyebrow.textContent = labels[0];
  if (title) title.textContent = labels[1];
  document.title = `${labels[1]} — NordFlow Tasks`;

  const topAvatar = $('#topbarAvatar');
  if (topAvatar) {
    topAvatar.innerHTML = avatar(user, 'sm');
    topAvatar.setAttribute('aria-label', `${initials(user.name)}, ${user.name} — мой профиль`);
  }

  const badge = $('#notifBadge');
  const unread = unreadNotifications(user.id).length;
  const bell = $('.notif-bell');
  if (bell) bell.setAttribute('aria-label', unread ? `Уведомления, непрочитанных: ${unread}` : 'Уведомления');
  if (badge) {
    badge.hidden = unread === 0;
    badge.textContent = unread > 99 ? '99+' : unread;
  }
}

function renderApp() {
  if (!currentUserId) { showAuth(); return; }
  showApp();
  renderNav();
  renderChrome();
  renderView({ scrollTop: false });
}

function refreshAll(keepScroll = true) {
  const y = window.scrollY;
  refreshChrome();
  renderView({ keepScroll: false });
  if (keepScroll) window.scrollTo(0, y);
}

/* ============================== SIDEBAR / SEARCH ============================== */
function toggleSidebar(force) {
  const sidebar = $('#sidebar');
  const overlay = $('#sidebarOverlay');
  if (!sidebar) return;
  const open = typeof force === 'boolean' ? force : !sidebar.classList.contains('is-open');
  sidebar.classList.toggle('is-open', open);
  overlay.classList.toggle('is-visible', open);
  document.body.classList.toggle('modal-open', open);
}
function closeSidebar() {
  toggleSidebar(false);
}
function toggleSearch(force) {
  const topbar = $('.topbar');
  if (!topbar) return;
  const open = typeof force === 'boolean' ? force : !topbar.classList.contains('is-searching');
  topbar.classList.toggle('is-searching', open);
  if (open) {
    const input = $('#globalSearchInput');
    if (input) setTimeout(() => input.focus(), 30);
  } else {
    hideSearchResults();
    const input = $('#globalSearchInput');
    if (input) input.value = '';
    ui.searchQuery = '';
  }
}
function closeSearch() {
  const topbar = $('.topbar');
  if (topbar) topbar.classList.remove('is-searching');
  hideSearchResults();
}
function hideSearchResults() {
  const box = $('#searchResults');
  if (box) { box.hidden = true; box.innerHTML = ''; }
}

function handleSearch(q) {
  ui.searchQuery = q;
  const box = $('#searchResults');
  if (!box) return;
  const query = q.trim().toLowerCase();
  if (query.length < 2) { hideSearchResults(); return; }
  const user = currentUser();
  const projects = accessibleProjects(user)
    .filter((p) => `${p.name} ${p.description}`.toLowerCase().includes(query)).slice(0, 4);
  const tasks = visibleTasks(user)
    .filter((t) => `${t.id} ${t.title} ${t.tags.join(' ')}`.toLowerCase().includes(query)).slice(0, 6);
  const people = state.users
    .filter((u) => `${u.name} ${u.email} ${u.position}`.toLowerCase().includes(query)).slice(0, 4);
  const groups = [];
  if (projects.length) groups.push(`
    <div class="search-group">
      <div class="search-group__title">Проекты <span>${projects.length}</span></div>
      ${projects.map((p) => `<button type="button" class="search-result" data-action="search-go" data-type="project" data-id="${p.id}">
        <span class="search-result__icon" style="background:${projectAccent(p)}18;color:${projectAccent(p)}"><svg class="icon"><use href="#i-folder"/></svg></span>
        <span class="search-result__text"><span class="search-result__title">${esc(p.name)}</span><span class="search-result__meta">${esc(projectStatusLabel(p.status))} · ${projectTasks(p.id).length} задач</span></span>
      </button>`).join('')}
    </div>`);
  if (tasks.length) groups.push(`
    <div class="search-group">
      <div class="search-group__title">Задачи <span>${tasks.length}</span></div>
      ${tasks.map((t) => `<button type="button" class="search-result" data-action="search-go" data-type="task" data-id="${t.id}">
        <span class="search-result__icon"><svg class="icon"><use href="#i-tasks"/></svg></span>
        <span class="search-result__text"><span class="search-result__title">${esc(t.title)}</span><span class="search-result__meta">${t.id} · ${esc(getProject(t.projectId)?.name || '')} · ${esc(statusLabel(t.status))}</span></span>
        ${statusBadge(t.status)}
      </button>`).join('')}
    </div>`);
  if (people.length) groups.push(`
    <div class="search-group">
      <div class="search-group__title">Сотрудники <span>${people.length}</span></div>
      ${people.map((u) => `<button type="button" class="search-result" data-action="search-go" data-type="user" data-id="${u.id}">
        ${avatar(u, 'sm')}
        <span class="search-result__text"><span class="search-result__title">${esc(u.name)}</span><span class="search-result__meta">${esc(u.position)} · ${esc(u.email)}</span></span>
      </button>`).join('')}
    </div>`);
  box.innerHTML = groups.length ? groups.join('') : `<div class="search-empty"><svg class="icon"><use href="#i-search"/></svg>Ничего не найдено. Попробуйте другой запрос.</div>`;
  box.hidden = false;
}

function searchGo(type, id) {
  closeSearch();
  if (type === 'project') {
    if (canAccessProject(currentUser(), id)) navigate(`/project/${id}/board`);
  } else if (type === 'task') {
    const task = getTask(id);
    if (task && canAccessProject(currentUser(), task.projectId)) openTaskModal(id);
  } else if (type === 'user') {
    openEmployeeModal(id);
  }
  const input = $('#globalSearchInput');
  if (input) input.value = '';
}

/* ============================== SHARED TEMPLATES ============================== */
function shortName(user) {
  if (!user) return 'Без исполнителя';
  const parts = user.name.split(' ');
  return parts.length > 1 ? `${parts[0]} ${parts[1].charAt(0)}.` : parts[0];
}

function historyPhrase(h, task) {
  const actor = getUser(h.userId);
  const v = (male, female) => verb(actor, male, female);
  switch (h.type) {
    case 'created': return `${v('создал', 'создала')} задачу`;
    case 'status': return `${v('изменил', 'изменила')} статус: ${statusLabel(h.from)} → ${statusLabel(h.to)}`;
    case 'assignee': return h.to ? `${v('назначил', 'назначила')} исполнителем ${getUser(h.to)?.name || 'сотрудника'}` : `${v('снял', 'сняла')} исполнителя`;
    case 'due': return `${v('изменил', 'изменила')} срок: ${h.from ? fmtShort(h.from) : 'без срока'} → ${h.to ? fmtShort(h.to) : 'без срока'}`;
    case 'priority': return `${v('изменил', 'изменила')} приоритет: ${priorityLabel(h.from)} → ${priorityLabel(h.to)}`;
    case 'comment': return `${v('оставил', 'оставила')} комментарий${task ? ` к ${task.id}` : ''}`;
    case 'attachment': return `${v('добавил', 'добавила')} вложение`;
    case 'updated': return `${v('обновил', 'обновила')} задачу`;
    default: return `${v('обновил', 'обновила')} задачу`;
  }
}

function activityFeedHTML(tasks, limit = 7, projectId = null) {
  const items = [];
  tasks.forEach((task) => {
    if (projectId && task.projectId !== projectId) return;
    task.history.forEach((h) => items.push({ h, task }));
  });
  items.sort((a, b) => new Date(b.h.createdAt) - new Date(a.h.createdAt));
  const top = items.slice(0, limit);
  if (!top.length) {
    return `<div class="empty empty--sm"><span class="empty__icon"><svg class="icon"><use href="#i-clock"/></svg></span><h3>Пока без событий</h3><p>Здесь появится история изменений задач.</p></div>`;
  }
  return `<div class="feed-list">${top.map(({ h, task }) => {
    const actor = getUser(h.userId);
    return `<div class="feed-item">
      ${avatar(actor, 'sm')}
      <div class="feed-item__body">
        <b>${esc(actor?.name || 'Сотрудник')}</b> ${esc(historyPhrase(h, task))}
        ${h.type !== 'comment' ? ' · ' : ' '}
        <a href="#/tasks" data-action="open-task" data-id="${task.id}">${task.id}</a>
        <span class="feed-item__time">${relativeTime(h.createdAt)} · ${esc(getProject(task.projectId)?.name || '')}</span>
      </div>
    </div>`;
  }).join('')}</div>`;
}

function taskCardHTML(task) {
  const assignee = getUser(task.assigneeId);
  const project = getProject(task.projectId);
  const movable = canMoveTask(task);
  const overdue = isOverdue(task);
  const dueLabel = formatDue(task.dueDate);
  return `<article class="task-card ${overdue ? 'is-overdue' : ''}" data-action="open-task" data-id="${task.id}" tabindex="0" role="button" ${movable ? 'draggable="true"' : ''}>
    <div class="task-card__top">
      <span class="task-id">${task.id}</span>
      ${movable ? `<span class="task-card__tools"><button type="button" class="task-card__move" data-action="open-move" data-id="${task.id}" aria-label="Переместить задачу" title="Переместить"><svg class="icon"><use href="#i-more"/></svg></button></span>` : ''}
    </div>
    <h3>${esc(task.title)}</h3>
    ${task.tags.length ? `<div class="task-card__tags">${task.tags.slice(0, 2).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
    <div class="task-card__meta">
      ${priorityBadge(task.priority)}
      <span class="task-card__due ${dueClass(task)}"><svg class="icon"><use href="#i-calendar"/></svg>${dueLabel}</span>
    </div>
    <div class="task-card__foot">
      <span class="task-card__person">${avatar(assignee, 'xs')}<span>${esc(shortName(assignee))}</span></span>
      <span class="task-card__indicators">
        <span title="${pluralize(task.comments.length, 'комментарий', 'комментария', 'комментариев')}"><svg class="icon"><use href="#i-message"/></svg>${task.comments.length}</span>
        ${task.attachments.length ? `<span title="Вложения"><svg class="icon"><use href="#i-paperclip"/></svg>${task.attachments.length}</span>` : ''}
      </span>
    </div>
  </article>`;
}

function taskStatusControl(task) {
  if (canMoveTask(task)) {
    return `<button type="button" class="status-btn" data-action="open-move" data-id="${task.id}" title="Изменить статус">${statusBadge(task.status)}<svg class="icon"><use href="#i-chevron-down"/></svg></button>`;
  }
  return statusBadge(task.status);
}

function taskTableHTML(tasks, opts = {}) {
  if (!tasks.length) {
    return `<div class="table-wrap"><div class="empty"><span class="empty__icon"><svg class="icon"><use href="#i-tasks"/></svg></span><h3>Задач не найдено</h3><p>Измените фильтры или создайте новую задачу.</p>${opts.emptyAction || ''}</div></div>`;
  }
  return `<div class="table-wrap">
    <table class="data-table task-table">
      <thead><tr>
        <th scope="col">Задача</th><th scope="col">Проект</th><th scope="col">Статус</th><th scope="col">Приоритет</th><th scope="col">Срок</th><th scope="col">Постановщик</th><th scope="col"><span class="sr-only">Действия</span></th>
      </tr></thead>
      <tbody>${tasks.map((task) => {
        const project = getProject(task.projectId);
        const creator = getUser(task.creatorId);
        return `<tr class="${isOverdue(task) ? 'is-overdue' : ''}" data-action="open-task" data-id="${task.id}">
          <td class="cell-task">
            <span class="cell-task__title">${esc(task.title)}</span>
            <span class="cell-task__meta"><span class="task-id">${task.id}</span><span>·</span><span>${esc(shortName(getUser(task.assigneeId)))}</span>${task.tags.slice(0, 2).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</span>
          </td>
          <td data-label="Проект" class="cell-project"><span class="tiny">${esc(project?.name || '—')}</span></td>
          <td data-label="Статус" class="cell-status">${taskStatusControl(task)}</td>
          <td data-label="Приоритет" class="cell-priority">${priorityBadge(task.priority)}</td>
          <td data-label="Срок" class="cell-due"><span class="due-cell ${dueClass(task)}"><svg class="icon"><use href="#i-calendar"/></svg>${formatDue(task.dueDate)}</span></td>
          <td data-label="Постановщик" class="cell-hide-mobile"><span class="table-person">${avatar(creator, 'xs')}<span>${esc(shortName(creator))}</span></span></td>
          <td class="cell-hide-mobile"><span class="table-comments"><svg class="icon"><use href="#i-message"/></svg>${task.comments.length}</span></td>
        </tr>`;
      }).join('')}</tbody>
    </table>
  </div>`;
}

function columnsOf(tasks) {
  return STATUSES.map((s) => ({ ...s, tasks: tasks.filter((t) => t.status === s.id) }));
}

function boardHTML(tasks, key, opts = {}) {
  if (!ui.boardKey || ui.boardKey !== key || !STATUSES.some((s) => s.id === ui.boardTab)) {
    ui.boardKey = key;
    const firstWithTasks = STATUSES.find((s) => tasks.some((t) => t.status === s.id));
    ui.boardTab = tasks.length ? (firstWithTasks?.id || 'backlog') : 'backlog';
  }
  const cols = columnsOf(tasks);
  return `<div class="board-tabs" role="tablist" aria-label="Статусы задач">
    ${cols.map((c) => `<button type="button" class="board-tab ${ui.boardTab === c.id ? 'is-active' : ''}" data-action="board-tab" data-status="${c.id}" role="tab" aria-selected="${ui.boardTab === c.id}">
      <span class="status-dot" style="background:${c.color}"></span>${c.label}<span>${c.tasks.length}</span>
    </button>`).join('')}
  </div>
  <div class="board" data-board-key="${esc(key)}">
    ${cols.map((c) => `<section class="board-col ${ui.boardTab === c.id ? 'is-mobile-active' : ''}" data-status="${c.id}" data-drop-status="${c.id}">
      <header class="board-col__head">
        <span class="status-dot" style="background:${c.color}"></span>
        <h2>${c.label}</h2>
        <span class="board-col__count">${c.tasks.length}</span>
        ${opts.projectId && canCreateTask(opts.projectId) ? `<button type="button" class="board-col__add" data-action="open-new-task" data-project="${opts.projectId}" data-status="${c.id}" title="Создать задачу в этом статусе"><svg class="icon icon--sm"><use href="#i-plus"/></svg></button>` : ''}
      </header>
      <div class="board-col__body">
        ${c.tasks.length ? c.tasks.map(taskCardHTML).join('') : `<div class="board-col__empty">${c.id === 'done' ? 'Здесь будут завершённые задачи' : 'Перетащите задачу сюда или создайте новую'}</div>`}
      </div>
    </section>`).join('')}
  </div>`;
}

/* ============================== HOME ============================== */
function greetingWord() {
  const hour = new Date().getHours();
  if (hour < 6) return 'Доброй ночи';
  if (hour < 12) return 'Доброе утро';
  if (hour < 18) return 'Добрый день';
  return 'Добрый вечер';
}

function miniProjectCard(project) {
  const tasks = projectTasks(project.id);
  const progress = projectProgress(project.id);
  const members = project.members.map(getUser).filter(Boolean);
  return `<a class="mini-project" href="#/project/${project.id}/board" style="--accent:${projectAccent(project)}">
    <div class="mini-project__top">
      <span class="mini-project__id">Проект · ${project.id.toUpperCase()}</span>
      ${projectStatusBadge(project.status)}
    </div>
    <h3>${esc(project.name)}</h3>
    <p class="mini-project__desc">${esc(project.description)}</p>
    <div class="mini-project__progress">
      <div class="row"><span>Прогресс</span><span>${progress.pct}%</span></div>
      <div class="progress"><span style="width:${progress.pct}%"></span></div>
    </div>
    <div class="mini-project__foot">
      ${avatarStack(members, 4, 'xs')}
      <span class="tiny"><svg class="icon"><use href="#i-tasks"/></svg>${openTaskCount(tasks)} ${plural(openTaskCount(tasks), ['открытая', 'открытые', 'открытых'])}</span>
    </div>
  </a>`;
}

function workloadRowHTML(user, maxActive = 6) {
  const w = userWorkload(user.id);
  const info = loadInfo(w.active);
  return `<button type="button" class="workload-row" data-action="open-employee" data-id="${user.id}" style="width:100%;text-align:left">
    <span class="workload-row__person person">${avatar(user, 'sm')}<span class="person__text"><span class="person__name">${esc(user.name)}</span><span class="person__meta">${esc(user.position)}</span></span></span>
    <span class="workload-row__bar">
      <span class="progress ${w.overdue ? 'progress--sun' : ''}"><span style="width:${info.pct}%"></span></span>
      <span class="row"><span>${w.active} из ${maxActive} активных</span><span>${info.label}</span></span>
    </span>
    <span class="workload-row__count"><strong>${w.active}</strong> активных${w.overdue ? ` · <span class="text-danger">${w.overdue} просроч.</span>` : ''}</span>
  </button>`;
}

function renderHome() {
  const user = currentUser();
  const assigned = myTasks(user);
  const active = assigned.filter((t) => t.status !== 'done');
  const overdue = assigned.filter(isOverdue);
  const week = assigned.filter((t) => t.status !== 'done' && isThisWeek(t.dueDate));
  const done = assigned.filter((t) => t.status === 'done');
  const deadlines = assigned
    .filter((t) => t.status !== 'done' && t.dueDate)
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
    .slice(0, 6);
  const projects = accessibleProjects(user)
    .filter((p) => p.status !== 'archived')
    .sort((a, b) => (a.status === 'active' ? -1 : 1) - (b.status === 'active' ? -1 : 1))
    .slice(0, 3);
  const visible = visibleTasks(user);
  let teamUsers = [];
  if (isAdmin(user)) teamUsers = state.users.slice();
  else if (user.role === 'manager') {
    const ids = new Set();
    state.projects.filter((p) => p.leadId === user.id).forEach((p) => p.members.forEach((id) => ids.add(id)));
    teamUsers = state.users.filter((u) => ids.has(u.id));
  }
  const workload = teamUsers.map((u) => ({ u, w: userWorkload(u.id) })).sort((a, b) => b.w.active - a.w.active).slice(0, 6);
  const canCreate = canCreateTaskAnywhere(user);

  return `
    <div class="home-greeting">
      <div>
        <div class="home-greeting__date">${weekdayDate()}</div>
        <h1>${greetingWord()}, <em>${esc(user.name.split(' ')[0])}</em></h1>
        <p>${active.length ? `У вас ${pluralize(active.length, 'активная задача', 'активные задачи', 'активных задач')}. ${overdue.length ? `Из них ${overdue.length} просрочено — начните с них.` : 'Просроченных задач нет.'}` : 'На сегодня активных задач нет. Хороший момент, чтобы проверить проекты.'}</p>
      </div>
      <div class="home-greeting__actions">
        <a href="#/tasks" class="btn btn--outline"><svg class="icon"><use href="#i-tasks"/></svg>Мои задачи</a>
        ${canCreate ? `<button type="button" class="btn btn--primary" data-action="open-new-task"><svg class="icon"><use href="#i-plus"/></svg>Создать задачу</button>` : ''}
      </div>
    </div>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-card__top"><span class="stat-card__icon"><svg class="icon"><use href="#i-layers"/></svg></span></div>
        <div class="stat-card__value">${active.length}</div>
        <div class="stat-card__label">Активные задачи</div>
        <div class="stat-card__foot">${assigned.length} задач всего · <span>в работе</span></div>
        <a href="#/tasks" class="stat-card__link" aria-label="Перейти к моим задачам"></a>
      </div>
      <div class="stat-card stat-card--danger">
        <div class="stat-card__top"><span class="stat-card__icon"><svg class="icon"><use href="#i-alert"/></svg></span></div>
        <div class="stat-card__value">${overdue.length}</div>
        <div class="stat-card__label">Просрочено</div>
        <div class="stat-card__foot">${overdue.length ? '<span>требуют внимания</span>' : '<span>всё под контролем</span>'}</div>
        <button type="button" class="stat-card__link" data-action="open-overdue-tasks" aria-label="Показать просроченные задачи"></button>
      </div>
      <div class="stat-card stat-card--glacier">
        <div class="stat-card__top"><span class="stat-card__icon"><svg class="icon"><use href="#i-calendar"/></svg></span></div>
        <div class="stat-card__value">${week.length}</div>
        <div class="stat-card__label">На этой неделе</div>
        <div class="stat-card__foot"><span>дедлайны до воскресенья</span></div>
        <a href="#/tasks" class="stat-card__link" aria-label="Перейти к моим задачам"></a>
      </div>
      <div class="stat-card stat-card--sun">
        <div class="stat-card__top"><span class="stat-card__icon"><svg class="icon"><use href="#i-check-circle"/></svg></span></div>
        <div class="stat-card__value">${done.length}</div>
        <div class="stat-card__label">Выполнено</div>
        <div class="stat-card__foot"><span>${assigned.length ? Math.round((done.length / assigned.length) * 100) : 0}% от всех моих задач</span></div>
        <a href="#/tasks" class="stat-card__link" aria-label="Перейти к моим задачам"></a>
      </div>
    </div>

    <div class="home-grid">
      <section class="card">
        <div class="home-card__head">
          <div><h2>Ближайшие дедлайны</h2><p>Задачи, которые нельзя пропустить</p></div>
          <a href="#/tasks">Все задачи</a>
        </div>
        ${deadlines.length ? `<div class="deadline-list">${deadlines.map((t) => {
          const d = new Date(t.dueDate);
          const cls = dueClass(t);
          return `<button type="button" class="deadline-row" data-action="open-task" data-id="${t.id}">
            <span class="deadline-row__date ${cls}"><strong>${d.getDate()}</strong><span>${new Intl.DateTimeFormat('ru-RU', { month: 'short' }).format(d).replace('.', '')}</span></span>
            <span class="deadline-row__body">
              <span class="deadline-row__title">${esc(t.title)}</span>
              <span class="deadline-row__meta">${esc(getProject(t.projectId)?.name || '')}<span class="dot"></span>${statusLabel(t.status)}<span class="dot"></span>${priorityLabel(t.priority)}</span>
            </span>
            <span class="deadline-row__right">${dueClass(t) === 'is-overdue' ? '<span class="badge badge--critical">Просрочено</span>' : `<span class="badge badge--${t.priority}">${formatDue(t.dueDate)}</span>`}${avatar(getUser(t.assigneeId), 'sm')}</span>
          </button>`;
        }).join('')}</div>` : `<div class="empty empty--sm"><span class="empty__icon"><svg class="icon"><use href="#i-check-circle"/></svg></span><h3>Дедлайнов нет</h3><p>Все ближайшие задачи закрыты.</p></div>`}
      </section>

      <section class="card">
        <div class="home-card__head">
          <div><h2>Последние обновления</h2><p>Что происходило в проектах</p></div>
          <a href="#/projects">Проекты</a>
        </div>
        ${activityFeedHTML(visible, 7)}
      </section>
    </div>

    <div class="projects-strip">
      <div class="projects-strip__head"><h2>Мои проекты</h2><a href="#/projects">Все проекты <svg class="icon icon--sm"><use href="#i-arrow-right"/></svg></a></div>
      ${projects.length ? `<div class="projects-strip__grid">${projects.map(miniProjectCard).join('')}</div>` : `<div class="card empty"><span class="empty__icon"><svg class="icon"><use href="#i-folder"/></svg></span><h3>Проектов пока нет</h3><p>Когда вас добавят в проект, он появится здесь.</p></div>`}
    </div>

    ${workload.length ? `<section class="card workload-card">
      <div class="home-card__head">
        <div><h2>Загрузка команды</h2><p>${isAdmin(user) ? 'Все сотрудники компании' : 'Участники ваших проектов'}</p></div>
        <a href="#/team">Вся команда</a>
      </div>
      <div class="workload-list">${workload.map(({ u }) => workloadRowHTML(u)).join('')}</div>
    </section>` : ''}
  `;
}

/* ============================== MY TASKS ============================== */
function applyTaskFilters(tasks) {
  const f = ui.taskFilters;
  const q = f.q.trim().toLowerCase();
  return tasks.filter((t) => {
    if (q && !`${t.id} ${t.title} ${t.tags.join(' ')}`.toLowerCase().includes(q)) return false;
    if (f.status && t.status !== f.status) return false;
    if (f.project && t.projectId !== f.project) return false;
    if (f.priority && t.priority !== f.priority) return false;
    if (f.overdue && !isOverdue(t)) return false;
    if (f.due) {
      if (f.due === 'overdue' && !isOverdue(t)) return false;
      if (f.due === 'today' && (!t.dueDate || daysUntil(t.dueDate) !== 0)) return false;
      if (f.due === 'week' && !isThisWeek(t.dueDate)) return false;
      if (f.due === 'month' && !isThisMonth(t.dueDate)) return false;
      if (f.due === 'none' && t.dueDate) return false;
    }
    return true;
  });
}

function sortTasks(tasks) {
  return tasks.slice().sort((a, b) => {
    const ao = isOverdue(a) ? 0 : 1;
    const bo = isOverdue(b) ? 0 : 1;
    if (ao !== bo) return ao - bo;
    const ad = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
    const bd = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
    if (ad !== bd) return ad - bd;
    return (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
  });
}

function filterSelect(name, options, value) {
  return `<select class="select toolbar__select" data-filter="${name}" aria-label="${name}">
    ${options.map((o) => `<option value="${o.value}" ${String(value) === String(o.value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
  </select>`;
}

function myTasksToolbar() {
  const user = currentUser();
  const projects = accessibleProjects(user);
  const f = ui.taskFilters;
  return `<div class="toolbar">
    <div class="toolbar__search">
      <svg class="icon"><use href="#i-search"/></svg>
      <input type="search" id="taskSearch" placeholder="Поиск по названию, ID или тегу" value="${esc(f.q)}" autocomplete="off">
    </div>
    ${filterSelect('status', [{ value: '', label: 'Все статусы' }, ...STATUSES.map((s) => ({ value: s.id, label: s.label }))], f.status)}
    ${filterSelect('project', [{ value: '', label: 'Все проекты' }, ...projects.map((p) => ({ value: p.id, label: p.name }))], f.project)}
    ${filterSelect('priority', [{ value: '', label: 'Все приоритеты' }, ...PRIORITIES.map((p) => ({ value: p.id, label: p.label }))], f.priority)}
    ${filterSelect('due', [
      { value: '', label: 'Любой срок' },
      { value: 'overdue', label: 'Просроченные' },
      { value: 'today', label: 'На сегодня' },
      { value: 'week', label: 'На этой неделе' },
      { value: 'month', label: 'В этом месяце' },
      { value: 'none', label: 'Без срока' }
    ], f.due)}
    <label class="toolbar__check ${f.overdue ? 'is-active' : ''}" title="Показать только просроченные задачи">
      <input type="checkbox" id="overdueOnly" ${f.overdue ? 'checked' : ''}> Только просроченные
    </label>
    <button type="button" class="toolbar__reset" data-action="reset-task-filters"><svg class="icon"><use href="#i-x"/></svg>Сбросить</button>
  </div>`;
}

function myTasksResultsHTML() {
  const user = currentUser();
  const all = myTasks(user);
  const filtered = sortTasks(applyTaskFilters(all));
  if (ui.taskView === 'board') {
    return boardHTML(filtered, 'my-tasks');
  }
  return taskTableHTML(filtered, {
    emptyAction: canCreateTaskAnywhere(user) ? `<button type="button" class="btn btn--primary btn--sm" data-action="open-new-task"><svg class="icon"><use href="#i-plus"/></svg>Создать задачу</button>` : ''
  });
}

function renderMyTasksView() {
  const all = myTasks();
  const filtered = applyTaskFilters(all);
  const canCreate = canCreateTaskAnywhere();
  return `
    <div class="page-head">
      <div class="page-head__main">
        <span class="eyebrow">Личный фокус</span>
        <h1>Мои задачи</h1>
        <p class="page-head__sub">Все задачи, где вы исполнитель. Фильтруйте по статусу, сроку и проекту, чтобы держать фокус.</p>
      </div>
      <div class="page-head__actions">
        <div class="view-switch" role="group" aria-label="Вид отображения">
          <button type="button" class="${ui.taskView === 'list' ? 'is-active' : ''}" data-action="set-task-view" data-view="list"><svg class="icon"><use href="#i-list"/></svg>Список</button>
          <button type="button" class="${ui.taskView === 'board' ? 'is-active' : ''}" data-action="set-task-view" data-view="board"><svg class="icon"><use href="#i-grid"/></svg>Доска</button>
        </div>
        ${canCreate ? `<button type="button" class="btn btn--primary" data-action="open-new-task"><svg class="icon"><use href="#i-plus"/></svg>Создать задачу</button>` : ''}
      </div>
    </div>
    ${myTasksToolbar()}
    <div class="results-bar">
      <span id="myTasksCount">Найдено <strong>${filtered.length}</strong> из ${all.length}</span>
      <span class="tiny">${filtered.filter(isOverdue).length ? `<span class="text-danger">${filtered.filter(isOverdue).length} просрочено</span>` : 'Просроченных нет'}</span>
    </div>
    <div id="myTasksResults">${myTasksResultsHTML()}</div>`;
}

function renderTaskResults() {
  const holder = $('#myTasksResults');
  if (!holder) return;
  const all = myTasks();
  const filtered = applyTaskFilters(all);
  holder.innerHTML = myTasksResultsHTML();
  const counter = $('#myTasksCount');
  if (counter) counter.innerHTML = `Найдено <strong>${filtered.length}</strong> из ${all.length}`;
  $$('.view-switch button').forEach((b) => b.classList.toggle('is-active', b.dataset.view === ui.taskView));
}

/* ============================== PROJECTS ============================== */
function projectCardHTML(project) {
  const tasks = projectTasks(project.id);
  const open = openTaskCount(tasks);
  const progress = projectProgress(project.id);
  const lead = getUser(project.leadId);
  const members = project.members.map(getUser).filter(Boolean);
  const dueSoon = project.dueDate && daysUntil(project.dueDate) < 0 && project.status !== 'completed';
  return `<article class="project-card ${project.status === 'archived' ? 'is-archived' : ''}" style="--accent:${projectAccent(project)}">
    <a class="project-card__link" href="#/project/${project.id}/board" aria-label="Открыть проект ${esc(project.name)}"></a>
    <div class="project-card__top">
      <span class="project-card__lead">${avatar(lead, 'xs')}<span>${esc(lead?.name || 'Руководитель не назначен')}</span></span>
      ${projectStatusBadge(project.status)}
    </div>
    <h2>${esc(project.name)}</h2>
    <p class="project-card__desc">${esc(project.description)}</p>
    <div class="project-card__stats">
      <div class="project-card__stat"><strong>${open}</strong><span>открытых задач</span></div>
      <div class="project-card__stat"><strong>${members.length}</strong><span>участников</span></div>
      <div class="project-card__stat"><strong>${progress.pct}%</strong><span>готово</span></div>
    </div>
    <div class="project-card__progress">
      <div class="row"><span>Прогресс проекта</span><span><b>${progress.done} из ${progress.total}</b></span></div>
      <div class="progress ${project.status === 'archived' ? 'progress--glacier' : ''}"><span style="width:${progress.pct}%"></span></div>
    </div>
    <div class="project-card__foot">
      ${avatarStack(members, 4, 'xs')}
      <span class="project-card__due ${dueSoon ? 'is-overdue' : ''}"><svg class="icon"><use href="#i-calendar"/></svg>${project.dueDate ? `до ${fmtShort(project.dueDate)}` : 'без срока'}</span>
    </div>
  </article>`;
}

function renderProjectsView() {
  const user = currentUser();
  const all = accessibleProjects(user);
  const filter = ui.projectsFilter;
  const filtered = filter === 'all' ? all : all.filter((p) => p.status === filter);
  const counts = (status) => all.filter((p) => p.status === status).length;
  const tabs = [
    { id: 'all', label: 'Все', count: all.length },
    { id: 'active', label: 'Активные', count: counts('active') },
    { id: 'planned', label: 'Планируются', count: counts('planned') },
    { id: 'paused', label: 'Приостановлены', count: counts('paused') },
    { id: 'completed', label: 'Завершены', count: counts('completed') },
    { id: 'archived', label: 'Архив', count: counts('archived') }
  ];
  return `
    <div class="page-head">
      <div class="page-head__main">
        <span class="eyebrow">Портфель</span>
        <h1>Проекты</h1>
        <p class="page-head__sub">${pluralize(all.length, 'доступный проект', 'доступных проекта', 'доступных проектов')}. Здесь видно прогресс, команду и ближайшие сроки.</p>
      </div>
      ${user.role === 'admin' ? `<div class="page-head__actions"><button type="button" class="btn btn--primary" data-action="open-new-project"><svg class="icon"><use href="#i-plus"/></svg>Создать проект</button></div>` : ''}
    </div>
    <div class="projects-filter">
      ${tabs.map((t) => `<button type="button" class="filter-chip ${filter === t.id ? 'is-active' : ''}" data-action="project-filter" data-status="${t.id}">${t.label}<span>${t.count}</span></button>`).join('')}
    </div>
    <h2 class="sr-only">Список проектов</h2>
    ${filtered.length ? `<div class="project-grid">${filtered.map(projectCardHTML).join('')}</div>` : `<div class="card empty"><span class="empty__icon"><svg class="icon"><use href="#i-folder"/></svg></span><h3>Здесь пока пусто</h3><p>${filter === 'all' ? 'Вам ещё не назначены проекты. Обратитесь к руководителю.' : 'Нет проектов с таким статусом.'}</p></div>`}
    ${user.role === 'admin' && filter === 'archived' && !filtered.length ? '' : ''}`;
}

/* ============================== PROJECT DETAIL ============================== */
function projectTabsHTML(project, activeTab) {
  const tasks = projectTasks(project.id);
  return `<nav class="project-tabs" aria-label="Разделы проекта">
    <a class="project-tab ${activeTab === 'board' ? 'is-active' : ''}" href="#/project/${project.id}/board"><svg class="icon icon--sm"><use href="#i-grid"/></svg>Доска<span class="count">${tasks.length}</span></a>
    <a class="project-tab ${activeTab === 'list' ? 'is-active' : ''}" href="#/project/${project.id}/list"><svg class="icon icon--sm"><use href="#i-list"/></svg>Список задач</a>
    <a class="project-tab ${activeTab === 'members' ? 'is-active' : ''}" href="#/project/${project.id}/members"><svg class="icon icon--sm"><use href="#i-users"/></svg>Участники<span class="count">${project.members.length}</span></a>
    <a class="project-tab ${activeTab === 'info' ? 'is-active' : ''}" href="#/project/${project.id}/info"><svg class="icon icon--sm"><use href="#i-folder"/></svg>Информация</a>
  </nav>`;
}

function projectMembersHTML(project) {
  const members = project.members.map(getUser).filter(Boolean);
  const canManage = canManageProject(project) && project.status !== 'archived';
  return `
    <div class="results-bar">
      <span>В проекте <strong>${members.length}</strong> ${plural(members.length, ['участник', 'участника', 'участников'])}</span>
      ${canManage ? `<button type="button" class="btn btn--outline btn--sm" data-action="open-members" data-project="${project.id}"><svg class="icon"><use href="#i-user-plus"/></svg>Добавить участников</button>` : ''}
    </div>
    <div class="members-grid">
      ${members.map((u) => {
        const w = userWorkload(u.id);
        const info = loadInfo(w.active);
        const isLead = project.leadId === u.id;
        return `<article class="member-card" data-action="open-employee" data-id="${u.id}" tabindex="0" role="button">
          <div class="member-card__top">
            ${avatar(u, 'md')}
            <div class="member-card__info">
              <div class="member-card__name">${esc(u.name)}</div>
              <div class="member-card__role">${esc(u.position)}</div>
            </div>
            ${isLead ? '<span class="member-role-badge"><svg class="icon"><use href="#i-star"/></svg>Руководитель</span>' : ''}
          </div>
          <div class="member-card__stats">
            <span><b>${w.active}</b> активных</span>
            <span class="${w.overdue ? 'danger' : ''}"><b>${w.overdue}</b> просрочено</span>
          </div>
          <div class="progress ${w.overdue ? 'progress--sun' : ''}"><span style="width:${info.pct}%"></span></div>
          <div class="member-card__foot">
            <span class="tiny muted">${esc(u.email)}</span>
            <span class="load-tag load-tag--${info.cls}">${info.label}</span>
          </div>
        </article>`;
      }).join('')}
    </div>`;
}

function projectInfoHTML(project) {
  const tasks = projectTasks(project.id);
  const progress = projectProgress(project.id);
  const lead = getUser(project.leadId);
  const createdBy = getUser(project.createdBy);
  const cols = columnsOf(tasks);
  const canManage = canManageProject(project) && project.status !== 'archived';
  return `<h2 class="sr-only">Информация о проекте</h2>
    <div class="project-info-grid">
    <div>
      <section class="card info-block">
        <h3>О проекте</h3>
        <p>${esc(project.description)}</p>
        <div class="info-note"><svg class="icon"><use href="#i-lock"/></svg><span>Проект видят только его участники и администраторы. ${project.allowEmployeeCreate ? 'Сотрудники могут создавать задачи внутри проекта.' : 'Создавать задачи могут только руководитель и администратор.'}</span></div>
      </section>
      <section class="card info-block">
        <div class="spread" style="margin-bottom:14px"><h3 style="margin:0">Последние обновления</h3><span class="tiny muted">${tasks.length} задач в проекте</span></div>
        ${activityFeedHTML(tasks, 8, project.id)}
      </section>
    </div>
    <div class="project-side">
      <section class="side-card card">
        <h3>Детали проекта</h3>
        <div class="detail-list">
          <div class="detail-list__row"><span>Статус</span><div>${projectStatusBadge(project.status)}</div></div>
          <div class="detail-list__row"><span>Руководитель</span><div><span class="person">${avatar(lead, 'xs')}<span class="person__name">${esc(lead?.name || '—')}</span></span></div></div>
          <div class="detail-list__row"><span>Создан</span><div>${fmtShort(project.createdAt)}${createdBy ? ` · ${esc(createdBy.name.split(' ')[0])}` : ''}</div></div>
          <div class="detail-list__row"><span>Старт</span><div>${fmtShort(project.startDate)}</div></div>
          <div class="detail-list__row"><span>Плановое завершение</span><div class="${project.dueDate && daysUntil(project.dueDate) < 0 && project.status !== 'completed' ? 'text-danger' : ''}">${fmtShort(project.dueDate)}</div></div>
          <div class="detail-list__row"><span>Участники</span><div>${project.members.length} ${plural(project.members.length, ['человек', 'человека', 'человек'])}</div></div>
          <div class="detail-list__row"><span>Задачи</span><div>${progress.done} из ${progress.total} выполнено</div></div>
        </div>
        <div class="mt-16">
          <div class="row" style="justify-content:space-between;font-size:11px;color:var(--text-3);margin-bottom:5px"><span>Готовность</span><b>${progress.pct}%</b></div>
          <div class="progress"><span style="width:${progress.pct}%"></span></div>
        </div>
        ${canManage ? `<div class="mt-16"><button type="button" class="btn btn--outline btn--block btn--sm" data-action="edit-project" data-id="${project.id}"><svg class="icon"><use href="#i-edit"/></svg>Редактировать проект</button></div>` : ''}
      </section>
      <section class="side-card card">
        <h3>Структура задач</h3>
        <div class="status-bars">
          ${cols.map((c) => `<div class="status-bar">
            <div class="status-bar__head"><span><span class="status-dot" style="background:${c.color}"></span>${c.label}</span><b>${c.tasks.length}</b></div>
            <div class="progress"><span style="width:${tasks.length ? Math.round((c.tasks.length / tasks.length) * 100) : 0}%;background:${c.color}"></span></div>
          </div>`).join('')}
        </div>
      </section>
    </div>
  </div>`;
}

function renderProjectView(projectId, tab) {
  const project = getProject(projectId);
  if (!project) {
    return accessDeniedHTML('Проект не найден', 'Возможно, он был удалён или ссылка устарела.');
  }
  if (!canAccessProject(currentUser(), projectId)) {
    return accessDeniedHTML('Нет доступа к проекту', 'Этот проект доступен только участникам команды и администраторам NordFlow.');
  }
  const activeTab = ['board', 'list', 'members', 'info'].includes(tab) ? tab : 'board';
  const tasks = projectTasks(project.id);
  const progress = projectProgress(project.id);
  const lead = getUser(project.leadId);
  const canCreate = canCreateTask(project.id);
  const canManage = canManageProject(project);
  const archived = project.status === 'archived';
  let content = '';
  if (activeTab === 'board') {
    content = tasks.length || canCreate
      ? boardHTML(sortTasks(tasks), `project:${project.id}`, { projectId: project.id })
      : `<div class="card empty"><span class="empty__icon"><svg class="icon"><use href="#i-grid"/></svg></span><h3>На доске пока нет задач</h3><p>Создайте первую задачу — она появится в колонке «Бэклог».</p>${canCreate ? `<button type="button" class="btn btn--primary" data-action="open-new-task" data-project="${project.id}"><svg class="icon"><use href="#i-plus"/></svg>Создать задачу</button>` : ''}</div>`;
  } else if (activeTab === 'list') {
    content = taskTableHTML(sortTasks(tasks), {
      emptyAction: canCreate ? `<button type="button" class="btn btn--primary btn--sm" data-action="open-new-task" data-project="${project.id}"><svg class="icon"><use href="#i-plus"/></svg>Создать задачу</button>` : ''
    });
  } else if (activeTab === 'members') {
    content = projectMembersHTML(project);
  } else {
    content = projectInfoHTML(project);
  }
  return `
    <div class="breadcrumb"><a href="#/projects"><svg class="icon"><use href="#i-arrow-left"/></svg>Все проекты</a><span class="breadcrumb__sep">/</span><span>${esc(project.name)}</span></div>
    ${archived ? `<div class="archive-banner"><svg class="icon"><use href="#i-archive"/></svg><span>Проект находится в архиве. Данные доступны только для чтения. Администратор может вернуть проект в работу через редактирование.</span></div>` : ''}
    <section class="project-hero" style="--accent:${projectAccent(project)}">
      <div class="project-hero__top">
        <div class="project-hero__title">
          <h1>${esc(project.name)} ${projectStatusBadge(project.status)}</h1>
          <p class="project-hero__desc">${esc(project.description)}</p>
        </div>
        <div class="project-hero__actions">
          ${canCreate ? `<button type="button" class="btn btn--primary" data-action="open-new-task" data-project="${project.id}"><svg class="icon"><use href="#i-plus"/></svg>Создать задачу</button>` : ''}
          ${canManage && !archived ? `<button type="button" class="btn btn--outline" data-action="edit-project" data-id="${project.id}"><svg class="icon"><use href="#i-edit"/></svg>Редактировать</button>` : ''}
          ${isAdmin() && archived ? `<button type="button" class="btn btn--outline" data-action="edit-project" data-id="${project.id}"><svg class="icon"><use href="#i-refresh"/></svg>Вернуть из архива</button>` : ''}
          ${isAdmin() && !archived ? `<button type="button" class="icon-btn" data-action="archive-project" data-id="${project.id}" title="Архивировать проект" aria-label="Архивировать проект"><svg class="icon"><use href="#i-archive"/></svg></button>` : ''}
        </div>
      </div>
      <div class="project-hero__meta">
        <span class="hero-meta">${avatar(lead, 'xs')}<span>Руководитель: <strong>${esc(lead?.name || '—')}</strong></span></span>
        <span class="hero-meta"><svg class="icon"><use href="#i-calendar"/></svg><span>${fmtShort(project.startDate)} — <strong>${fmtShort(project.dueDate)}</strong></span></span>
        <span class="hero-meta"><svg class="icon"><use href="#i-users"/></svg><span><strong>${project.members.length}</strong> ${plural(project.members.length, ['участник', 'участника', 'участников'])}</span></span>
        <span class="hero-meta"><svg class="icon"><use href="#i-tasks"/></svg><span><strong>${openTaskCount(tasks)}</strong> открытых задач</span></span>
        <span class="project-hero__progress"><span class="progress"><span style="width:${progress.pct}%"></span></span><b>${progress.pct}% · ${progress.done}/${progress.total}</b></span>
      </div>
      ${projectTabsHTML(project, activeTab)}
    </section>
    ${content}`;
}

function accessDeniedHTML(title, text) {
  return `<div class="card access-denied">
    <span class="empty__icon"><svg class="icon"><use href="#i-lock"/></svg></span>
    <h2>${esc(title)}</h2>
    <p>${esc(text)}</p>
    <a href="#/projects" class="btn btn--navy"><svg class="icon"><use href="#i-arrow-left"/></svg>К проектам</a>
  </div>`;
}

/* ============================== TEAM ============================== */
function renderTeamView() {
  const user = currentUser();
  const users = state.users.slice().sort((a, b) => {
    const wa = userWorkload(a.id);
    const wb = userWorkload(b.id);
    return wb.active - wa.active || a.name.localeCompare(b.name, 'ru');
  });
  return `
    <div class="page-head">
      <div class="page-head__main">
        <span class="eyebrow">Люди</span>
        <h1>Команда</h1>
        <p class="page-head__sub">${pluralize(users.length, 'сотрудник', 'сотрудника', 'сотрудников')} NordFlow. Загрузка считается по активным задачам в доступных вам проектах.</p>
      </div>
      ${user.role === 'admin' ? `<div class="page-head__actions"><button type="button" class="btn btn--primary" data-action="open-new-user"><svg class="icon"><use href="#i-user-plus"/></svg>Добавить сотрудника</button></div>` : ''}
    </div>
    <h2 class="sr-only">Сотрудники</h2>
    <div class="team-grid">
      ${users.map((u) => {
        const w = userWorkload(u.id);
        const info = loadInfo(w.active);
        return `<article class="team-card" data-action="open-employee" data-id="${u.id}" tabindex="0" role="button">
          <div class="team-card__top">
            ${avatar(u, 'lg')}
            <div class="team-card__info">
              <div class="team-card__name">${esc(u.name)}${u.id === currentUserId ? ' <span class="tiny muted">(вы)</span>' : ''}</div>
              <div class="team-card__position">${esc(u.position)}</div>
              <span class="team-card__email"><svg class="icon"><use href="#i-mail"/></svg><span>${esc(u.email)}</span></span>
            </div>
          </div>
          <div class="team-card__stats">
            <div class="team-card__stat"><strong>${w.active}</strong><span>активных задач</span></div>
            <div class="team-card__stat team-card__stat--danger"><strong>${w.overdue}</strong><span>просрочено</span></div>
          </div>
          <div class="team-card__load">
            <div class="row"><span>Загрузка</span><span class="load-tag load-tag--${info.cls}">${info.label} · ${info.pct}%</span></div>
            <div class="progress ${w.overdue ? 'progress--sun' : ''}"><span style="width:${info.pct}%"></span></div>
          </div>
          <div class="team-card__footer">
            <span>${roleBadge(u.role)}</span>
            <span class="team-card__open">Открыть карточку <svg class="icon"><use href="#i-arrow-right"/></svg></span>
          </div>
        </article>`;
      }).join('')}
    </div>`;
}

/* ============================== NOTIFICATIONS PAGE ============================== */
function notifDayLabel(iso) {
  const d = startOfDay(iso);
  const today = startOfDay(new Date());
  const diff = Math.round((today - d) / DAY_MS);
  if (diff <= 0) return 'Сегодня';
  if (diff === 1) return 'Вчера';
  if (diff < 7) return 'На этой неделе';
  return 'Ранее';
}

function renderNotificationsView() {
  const all = state.notifications.filter((n) => n.userId === currentUserId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const unread = all.filter((n) => !n.read);
  const list = ui.notificationFilter === 'unread' ? unread : all;
  const groups = [];
  list.forEach((n) => {
    const label = notifDayLabel(n.createdAt);
    let g = groups.find((x) => x.label === label);
    if (!g) { g = { label, items: [] }; groups.push(g); }
    g.items.push(n);
  });
  return `
    <div class="page-head notif-page">
      <div class="page-head__main">
        <span class="eyebrow">Сигналы</span>
        <h1>Уведомления</h1>
        <p class="page-head__sub">Назначения, комментарии и дедлайны внутри приложения. Мы не отправляем письма и сообщения в мессенджеры.</p>
      </div>
    </div>
    <div class="notif-page">
      <div class="notif-page__head">
        <div class="notif-page__tabs">
          <button type="button" class="${ui.notificationFilter === 'all' ? 'is-active' : ''}" data-action="notif-filter" data-filter="all">Все <span class="count">${all.length}</span></button>
          <button type="button" class="${ui.notificationFilter === 'unread' ? 'is-active' : ''}" data-action="notif-filter" data-filter="unread">Непрочитанные <span class="count">${unread.length}</span></button>
        </div>
        ${unread.length ? `<button type="button" class="btn btn--outline btn--sm" data-action="notif-mark-all"><svg class="icon"><use href="#i-check"/></svg>Прочитать все</button>` : ''}
      </div>
      ${list.length ? `<div class="notif-list">
        ${groups.map((g) => `<section class="notif-day">
          <div class="notif-day__label">${g.label}</div>
          ${g.items.map((n) => {
            const meta = notificationTypeMeta(n.type);
            const task = n.taskId ? getTask(n.taskId) : null;
            const project = n.projectId ? getProject(n.projectId) : null;
            return `<button type="button" class="notif-row ${n.read ? '' : 'is-unread'}" data-action="notif-open" data-id="${n.id}">
              <span class="notif-row__icon notif-row__icon--${meta.cls}"><svg class="icon"><use href="${meta.icon}"/></svg></span>
              <span class="notif-row__body">
                <p>${esc(n.text)}</p>
                <span class="notif-row__meta"><span>${relativeTime(n.createdAt)}</span>${project ? `<span class="dot"></span><span>${esc(project.name)}</span>` : ''}${task ? `<span class="dot"></span><span>${task.id}</span>` : ''}</span>
              </span>
              ${n.read ? '' : '<span class="notif-row__unread"></span>'}
            </button>`;
          }).join('')}
        </section>`).join('')}
      </div>` : `<div class="card empty">
        <span class="empty__icon"><svg class="icon"><use href="#i-bell"/></svg></span>
        <h3>${ui.notificationFilter === 'unread' ? 'Непрочитанных нет' : 'Пока нет уведомлений'}</h3>
        <p>${ui.notificationFilter === 'unread' ? 'Вы всё прочитали. Отличная работа!' : 'Здесь появятся назначения, изменения статусов и напоминания о дедлайнах.'}</p>
      </div>`}
    </div>`;
}

/* ============================== PROFILE ============================== */
function renderProfileView() {
  const user = currentUser();
  const w = userWorkload(user.id);
  const projects = accessibleProjects(user);
  return `
    <div class="page-head">
      <div class="page-head__main">
        <span class="eyebrow">Аккаунт</span>
        <h1>Профиль</h1>
        <p class="page-head__sub">Настройте личные данные, фото и оформление. Почту и роль может изменить только администратор.</p>
      </div>
    </div>
    <div class="profile-layout">
      <aside class="card profile-side">
        <div class="profile-side__avatar">
          ${avatar(user, 'xl')}
          <button type="button" class="profile-side__avatar-edit" data-action="trigger-avatar" title="Загрузить фото" aria-label="Загрузить фото"><svg class="icon"><use href="#i-upload"/></svg></button>
        </div>
        <h2>${esc(user.name)}</h2>
        <div class="profile-side__role">${esc(user.position)} · ${esc(roleLabel(user.role))}</div>
        <span class="profile-side__email"><svg class="icon"><use href="#i-mail"/></svg>${esc(user.email)}</span>
        <div class="profile-side__meta detail-list">
          <div class="detail-list__row"><span>В NordFlow с</span><span>${fmtShort(user.createdAt)}</span></div>
          <div class="detail-list__row"><span>Активные задачи</span><span>${w.active}</span></div>
          <div class="detail-list__row"><span>Просрочено</span><span class="${w.overdue ? 'text-danger' : ''}">${w.overdue}</span></div>
          <div class="detail-list__row"><span>Проекты</span><span>${projects.length}</span></div>
        </div>
        <div class="profile-side__actions">
          <button type="button" class="btn btn--outline btn--sm" data-action="trigger-avatar"><svg class="icon"><use href="#i-upload"/></svg>Загрузить фото</button>
          ${user.avatar ? `<button type="button" class="btn btn--ghost btn--sm" data-action="remove-avatar"><svg class="icon"><use href="#i-trash"/></svg>Удалить фото</button>` : ''}
        </div>
        <input type="file" id="avatarInput" accept="image/png,image/jpeg,image/webp" class="sr-only" aria-label="Загрузить фотографию профиля">
      </aside>

      <div>
        <section class="card settings-card">
          <div class="settings-card__head">
            <div><h2>Личные данные</h2><p>Имя и должность видны команде в задачах и комментариях.</p></div>
            <span class="icon-tile"><svg class="icon"><use href="#i-user"/></svg></span>
          </div>
          <form id="profileForm" class="form-grid">
            <label class="field"><span class="field__label">Имя и фамилия</span><input class="input" name="name" value="${esc(user.name)}" required maxlength="60"></label>
            <label class="field"><span class="field__label">Должность</span><input class="input" name="position" value="${esc(user.position)}" required maxlength="80"></label>
            <label class="field"><span class="field__label">Электронная почта</span><input class="input" value="${esc(user.email)}" readonly><span class="field__hint">Изменяет администратор в разделе «Пользователи».</span></label>
            <label class="field"><span class="field__label">Роль в системе</span><input class="input" value="${esc(roleLabel(user.role))}" readonly></label>
            <div class="span-2 form-actions"><button type="submit" class="btn btn--navy"><svg class="icon"><use href="#i-check"/></svg>Сохранить изменения</button></div>
          </form>
        </section>

        <section class="card settings-card">
          <div class="settings-card__head">
            <div><h2>Безопасность</h2><p>Пароль должен содержать не менее 6 символов.</p></div>
            <span class="icon-tile"><svg class="icon"><use href="#i-lock"/></svg></span>
          </div>
          <form id="passwordForm">
            <div class="password-grid">
              <label class="field"><span class="field__label">Текущий пароль</span><input class="input" type="password" name="current" autocomplete="current-password" required></label>
              <label class="field"><span class="field__label">Новый пароль</span><input class="input" type="password" name="next" autocomplete="new-password" minlength="6" required></label>
              <label class="field"><span class="field__label">Повторите пароль</span><input class="input" type="password" name="repeat" autocomplete="new-password" minlength="6" required></label>
            </div>
            <div class="form-actions mt-16"><button type="submit" class="btn btn--outline"><svg class="icon"><use href="#i-refresh"/></svg>Изменить пароль</button></div>
          </form>
        </section>

        <section class="card settings-card">
          <div class="settings-card__head">
            <div><h2>Оформление</h2><p>Тема сохраняется на этом устройстве и применяется сразу.</p></div>
            <span class="icon-tile"><svg class="icon"><use href="#i-sun"/></svg></span>
          </div>
          <div class="theme-options">
            <button type="button" class="theme-option ${theme === 'light' ? 'is-active' : ''}" data-action="set-theme" data-theme-value="light">
              <span class="theme-option__preview"><i class="side"></i><i class="body"></i></span>
              <span class="theme-option__label">Светлая тема <svg class="icon"><use href="#i-sun"/></svg></span>
            </button>
            <button type="button" class="theme-option theme-option--dark ${theme === 'dark' ? 'is-active' : ''}" data-action="set-theme" data-theme-value="dark">
              <span class="theme-option__preview"><i class="side"></i><i class="body"></i></span>
              <span class="theme-option__label">Тёмная тема <svg class="icon"><use href="#i-moon"/></svg></span>
            </button>
          </div>
        </section>

        <section class="card settings-card danger-zone">
          <div class="settings-card__head">
            <div><h2>Данные приложения</h2><p>Верните исходные демонстрационные данные. Ваши изменения будут удалены.</p></div>
            <span class="icon-tile"><svg class="icon"><use href="#i-alert"/></svg></span>
          </div>
          <div class="row">
            <button type="button" class="btn btn--danger" data-action="reset-demo"><svg class="icon"><use href="#i-refresh"/></svg>Сбросить демо-данные</button>
            <button type="button" class="btn btn--ghost" data-action="logout"><svg class="icon"><use href="#i-logout"/></svg>Выйти из аккаунта</button>
          </div>
          <p class="field__hint mt-12">Сброс восстановит 8 сотрудников, 3 проекта и 32 задачи с комментариями и историей. Тема оформления сохранится.</p>
        </section>
      </div>
    </div>`;
}

/* ============================== USERS ADMIN ============================== */
function usersFiltered() {
  const q = ui.usersQuery.trim().toLowerCase();
  return state.users.filter((u) => {
    if (ui.usersRole && u.role !== ui.usersRole) return false;
    if (q && !`${u.name} ${u.email} ${u.position}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

function userRowHTML(u) {
  const w = userWorkload(u.id);
  const self = u.id === currentUserId;
  return `<tr data-user-row="${u.id}">
    <td class="cell-user">
      <span class="table-person">${avatar(u, 'sm')}<span><span class="strong" style="display:block">${esc(u.name)}${self ? ' <span class="tiny muted">(вы)</span>' : ''}</span><span class="tiny muted">${esc(u.position)}</span></span></span>
    </td>
    <td data-label="Почта" class="cell-hide-mobile"><span class="tiny">${esc(u.email)}</span></td>
    <td data-label="Роль" class="cell-role">
      <select class="select role-select" data-role-select="${u.id}" aria-label="Роль пользователя ${esc(u.name)}" ${self ? 'disabled title="Нельзя изменить собственную роль"' : ''}>
        ${Object.entries(ROLE_LABELS).map(([id, label]) => `<option value="${id}" ${u.role === id ? 'selected' : ''}>${label}</option>`).join('')}
      </select>
    </td>
    <td data-label="Задачи" class="cell-hide-mobile"><span class="tiny"><b>${w.active}</b> активных${w.overdue ? ` · <span class="text-danger">${w.overdue} просроч.</span>` : ''}</span></td>
    <td class="cell-actions"><span class="user-row-actions">
      <button type="button" class="icon-btn icon-btn--sm" data-action="edit-user" data-id="${u.id}" title="Редактировать"><svg class="icon"><use href="#i-edit"/></svg></button>
      <button type="button" class="icon-btn icon-btn--sm" data-action="delete-user" data-id="${u.id}" title="${self ? 'Нельзя удалить себя' : 'Удалить пользователя'}" ${self ? 'disabled' : ''}><svg class="icon"><use href="#i-trash"/></svg></button>
    </span></td>
  </tr>`;
}

function renderUsersRows() {
  const body = $('#usersTableBody');
  if (!body) return;
  const users = usersFiltered();
  body.innerHTML = users.length ? users.map(userRowHTML).join('') : `<tr><td colspan="5" class="cell-empty"><div class="empty empty--sm"><h3>Пользователи не найдены</h3><p>Измените запрос или фильтр по роли.</p></div></td></tr>`;
  const count = $('#usersCount');
  if (count) count.textContent = `${users.length} из ${state.users.length}`;
}

function renderUsersView() {
  const user = currentUser();
  if (!isAdmin(user)) {
    return accessDeniedHTML('Раздел только для администратора', 'Управление пользователями доступно администраторам NordFlow.');
  }
  const users = state.users;
  const admins = users.filter((u) => u.role === 'admin').length;
  const managers = users.filter((u) => u.role === 'manager').length;
  const employees = users.filter((u) => u.role === 'employee').length;
  return `
    <div class="page-head">
      <div class="page-head__main">
        <span class="eyebrow">Администрирование</span>
        <h1>Пользователи</h1>
        <p class="page-head__sub">Управляйте доступом и ролями. Новый сотрудник получает пароль, указанный при создании.</p>
      </div>
      <div class="page-head__actions"><button type="button" class="btn btn--primary" data-action="open-new-user"><svg class="icon"><use href="#i-user-plus"/></svg>Создать пользователя</button></div>
    </div>
    <div class="users-summary">
      <div class="users-summary__item"><span class="users-summary__icon"><svg class="icon"><use href="#i-admin"/></svg></span><div><div class="users-summary__value">${admins}</div><div class="users-summary__label">администратор${admins === 1 ? '' : 'а'}</div></div></div>
      <div class="users-summary__item"><span class="users-summary__icon"><svg class="icon"><use href="#i-briefcase"/></svg></span><div><div class="users-summary__value">${managers}</div><div class="users-summary__label">руководителей проектов</div></div></div>
      <div class="users-summary__item"><span class="users-summary__icon"><svg class="icon"><use href="#i-users"/></svg></span><div><div class="users-summary__value">${employees}</div><div class="users-summary__label">сотрудников</div></div></div>
    </div>
    <div class="role-note"><svg class="icon"><use href="#i-lock"/></svg><span>Администратор видит все проекты и задачи, создаёт проекты и пользователей, назначает руководителей и архивирует проекты. Руководитель управляет задачами своих проектов. Сотрудник работает со своими задачами и участвует в обсуждениях.</span></div>
    <div class="toolbar">
      <div class="toolbar__search"><svg class="icon"><use href="#i-search"/></svg><input type="search" id="usersSearch" placeholder="Найти сотрудника по имени, почте или должности" value="${esc(ui.usersQuery)}" autocomplete="off" aria-label="Поиск сотрудника"></div>
      <select class="select toolbar__select" id="usersRoleFilter" aria-label="Фильтр по роли">
        <option value="">Все роли</option>
        ${Object.entries(ROLE_LABELS).map(([id, label]) => `<option value="${id}" ${ui.usersRole === id ? 'selected' : ''}>${label}</option>`).join('')}
      </select>
      <span class="tiny muted" id="usersCount">${usersFiltered().length} из ${users.length}</span>
    </div>
    <div class="table-wrap">
      <table class="data-table users-table">
        <thead><tr><th scope="col">Сотрудник</th><th scope="col">Электронная почта</th><th scope="col">Роль</th><th scope="col">Задачи</th><th scope="col"><span class="sr-only">Действия</span></th></tr></thead>
        <tbody id="usersTableBody">${usersFiltered().map(userRowHTML).join('')}</tbody>
      </table>
    </div>`;
}

/* ============================== VIEW ROUTER ============================== */
function renderView(opts = {}) {
  const route = parseRoute();
  const user = currentUser();
  const root = $('#viewRoot');
  if (!root || !user) return;
  let html = '';
  switch (route.section) {
    case 'home': html = renderHome(); break;
    case 'tasks': html = renderMyTasksView(); break;
    case 'projects': html = renderProjectsView(); break;
    case 'project': html = renderProjectView(route.param, route.tab); break;
    case 'team': html = renderTeamView(); break;
    case 'notifications': html = renderNotificationsView(); break;
    case 'profile': html = renderProfileView(); break;
    case 'users': html = renderUsersView(); break;
    default: html = renderHome();
  }
  root.innerHTML = html;
  if (opts.scrollTop) window.scrollTo({ top: 0 });
}

/* ============================== MODALS ============================== */
function openModal(modal) {
  ui.modal = modal;
  ui.editingCommentId = null;
  document.body.classList.add('modal-open');
  renderModal();
}

function closeModal() {
  const root = $('#modalRoot');
  ui.modal = null;
  ui.editingCommentId = null;
  ui.confirm = null;
  if (root) {
    root.hidden = true;
    root.innerHTML = '';
  }
  document.body.classList.remove('modal-open');
}

function modalFrame({ title = '', eyebrow = '', subtitle = '', body = '', footer = '', size = '', headExtra = '', customHead = '' }) {
  return `<div class="modal-backdrop" data-modal-backdrop>
    <div class="modal ${size}" role="dialog" aria-modal="true" aria-label="${esc(title || 'Диалог')}" data-modal-panel>
      ${customHead || `<div class="modal__head">
        <div class="modal__head-text">${eyebrow ? `<span class="eyebrow">${esc(eyebrow)}</span>` : ''}<h2>${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>
        ${headExtra}
        <button type="button" class="icon-btn modal__close" data-action="close-modal" aria-label="Закрыть"><svg class="icon"><use href="#i-x"/></svg></button>
      </div>`}
      <div class="modal__body ${size === 'modal--task' ? 'modal__body--flush' : ''}">${body}</div>
      ${footer ? `<div class="modal__foot">${footer}</div>` : ''}
    </div>
  </div>`;
}

function renderModal() {
  const root = $('#modalRoot');
  if (!root) return;
  if (!ui.modal) {
    root.hidden = true;
    root.innerHTML = '';
    document.body.classList.remove('modal-open');
    return;
  }
  root.hidden = false;
  document.body.classList.add('modal-open');
  const m = ui.modal;
  let html = '';
  if (m.type === 'task') html = taskModalHTML();
  else if (m.type === 'task-new') html = taskNewModalHTML();
  else if (m.type === 'project') html = projectModalHTML();
  else if (m.type === 'user') html = userModalHTML();
  else if (m.type === 'members') html = membersModalHTML();
  else if (m.type === 'move') html = moveModalHTML();
  else if (m.type === 'employee') html = employeeModalHTML();
  else if (m.type === 'confirm') html = confirmModalHTML();
  root.innerHTML = html;
}

function taskModalHTML() {
  const m = ui.modal;
  const task = getTask(m.taskId);
  if (!task) return '';
  const project = getProject(task.projectId);
  const assignee = getUser(task.assigneeId);
  const creator = getUser(task.creatorId);
  const canEdit = canEditTask(task);
  const canDelete = canDeleteTask(task);
  const canMove = canMoveTask(task);
  if (m.edit && canEdit) {
    return modalFrame({
      title: 'Редактирование задачи',
      eyebrow: `${task.id} · ${project?.name || ''}`,
      size: 'modal--lg',
      body: taskFormHTML(task, { editing: true }),
      footer: `<div class="modal__foot-left"><button type="button" class="btn btn--ghost" data-action="cancel-task-edit">Отмена</button></div>
        <div class="modal__foot-right"><button type="submit" form="taskForm" class="btn btn--primary"><svg class="icon"><use href="#i-check"/></svg>Сохранить задачу</button></div>`
    });
  }
  const canAttach = canAddAttachment(task);
  const tab = m.tab || 'comments';
  return `<div class="modal-backdrop" data-modal-backdrop>
    <div class="modal modal--task" role="dialog" aria-modal="true" aria-label="Задача ${task.id}" data-modal-panel>
      <div class="modal__head task-modal__head">
        <div class="task-modal__topline">
          <div class="task-modal__breadcrumb">
            <a href="#/project/${project.id}/board">${esc(project?.name || 'Проект')}</a>
            <span class="dot"></span>
            <span>${task.id}</span>
          </div>
          <button type="button" class="icon-btn modal__close" data-action="close-modal" aria-label="Закрыть"><svg class="icon"><use href="#i-x"/></svg></button>
        </div>
        <div class="task-modal__title">
          <h2>${esc(task.title)}</h2>
          <span class="task-modal__id">${task.id}</span>
        </div>
        <div class="task-modal__badges">
          ${statusBadge(task.status)}
          ${priorityBadge(task.priority)}
          ${isOverdue(task) ? '<span class="badge badge--critical"><span class="dot"></span>Просрочено</span>' : ''}
          ${task.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}
        </div>
      </div>
      <div class="task-modal__scroller">
        <div class="task-modal__content">
          <div class="task-meta-strip">
            <div class="task-meta"><div class="task-meta__label"><svg class="icon"><use href="#i-user"/></svg>Исполнитель</div><div class="task-meta__value">${avatar(assignee, 'xs')}<span>${esc(assignee?.name || 'Не назначен')}</span></div></div>
            <div class="task-meta"><div class="task-meta__label"><svg class="icon"><use href="#i-flag"/></svg>Постановщик</div><div class="task-meta__value">${avatar(creator, 'xs')}<span>${esc(creator?.name || '—')}</span></div></div>
            <div class="task-meta"><div class="task-meta__label"><svg class="icon"><use href="#i-calendar"/></svg>Дедлайн</div><div class="task-meta__value ${isOverdue(task) ? 'is-overdue' : ''}"><span>${fmtFull(task.dueDate)}</span></div></div>
            <div class="task-meta"><div class="task-meta__label"><svg class="icon"><use href="#i-clock"/></svg>Создана</div><div class="task-meta__value"><span>${fmtShort(task.createdAt)}</span></div></div>
          </div>

          <div class="task-section">
            <div class="task-section__title"><h3>Описание</h3></div>
            <div class="task-desc">${esc(task.description || 'Описание пока не добавлено.')}</div>
          </div>

          ${task.tags.length ? `<div class="task-section"><div class="task-section__title"><h3>Теги</h3></div><div class="task-tags">${task.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div></div>` : ''}

          <div class="task-section">
            <div class="task-section__title"><h3>Вложения</h3><span class="tiny muted">${task.attachments.length}</span></div>
            <div class="task-attachments">
              ${task.attachments.length ? task.attachments.map((a) => `<a class="attachment-row" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">
                <span class="attachment-row__icon"><svg class="icon"><use href="#i-link"/></svg></span>
                <span class="attachment-row__body"><span class="attachment-row__name">${esc(a.name)}</span><span class="attachment-row__host">${esc(safeHost(a.url))}</span></span>
                <svg class="icon"><use href="#i-arrow-right"/></svg>
              </a>`).join('') : '<span class="tiny muted">Ссылок и файлов пока нет.</span>'}
            </div>
            ${canAttach ? `<form id="attachmentForm" class="attachment-form">
              <input class="input" name="attachName" placeholder="Название ссылки" maxlength="80">
              <input class="input" name="attachUrl" type="url" placeholder="https://..." required>
              <button type="submit" class="btn btn--outline btn--sm"><svg class="icon"><use href="#i-link"/></svg>Добавить</button>
            </form>` : ''}
          </div>

          <div class="task-tabs" role="tablist">
            <button type="button" class="task-tab ${tab === 'comments' ? 'is-active' : ''}" data-action="task-tab" data-tab="comments">Обсуждение <span class="count">${task.comments.length}</span></button>
            <button type="button" class="task-tab ${tab === 'history' ? 'is-active' : ''}" data-action="task-tab" data-tab="history">История <span class="count">${task.history.length}</span></button>
          </div>

          ${tab === 'comments' ? commentsHTML(task) : historyHTML(task)}
        </div>
      </div>
      <div class="modal__foot task-modal__foot">
        <div class="modal__foot-left">
          ${canDelete ? `<button type="button" class="btn btn--danger btn--sm" data-action="delete-task" data-id="${task.id}"><svg class="icon"><use href="#i-trash"/></svg>Удалить</button>` : ''}
        </div>
        <div class="modal__foot-right">
          ${canMove ? `<button type="button" class="btn btn--outline btn--sm" data-action="open-move" data-id="${task.id}"><svg class="icon"><use href="#i-move"/></svg>Переместить</button>` : ''}
          ${canEdit ? `<button type="button" class="btn btn--navy btn--sm" data-action="edit-task" data-id="${task.id}"><svg class="icon"><use href="#i-edit"/></svg>Редактировать</button>` : ''}
          <button type="button" class="btn btn--ghost btn--sm" data-action="close-modal">Закрыть</button>
        </div>
      </div>
    </div>
  </div>`;
}

function safeHost(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return url; }
}

function commentsHTML(task) {
  const user = currentUser();
  return `<div id="commentsBlock">
    <div class="comment-list">
      ${task.comments.length ? task.comments.map((c) => {
        const author = getUser(c.userId);
        const own = c.userId === user.id;
        const canDelete = own || isAdmin(user);
        const editing = ui.editingCommentId === c.id;
        return `<div class="comment" data-comment-id="${c.id}">
          ${avatar(author, 'sm')}
          <div class="comment__body">
            <div class="comment__head">
              <span class="comment__author">${esc(author?.name || 'Сотрудник')}</span>
              <span class="comment__role">${esc(roleLabel(author?.role || 'employee'))}</span>
              <span class="comment__time">${fmtDateTime(c.createdAt)}${c.editedAt ? ' · изменено' : ''}</span>
            </div>
            ${editing ? `<form id="commentEditForm" class="comment-edit-form" data-comment-id="${c.id}">
              <textarea class="textarea" name="text" required maxlength="1500">${esc(c.text)}</textarea>
              <div class="row"><button type="button" class="btn btn--ghost btn--sm" data-action="cancel-comment-edit">Отмена</button><button type="submit" class="btn btn--navy btn--sm">Сохранить</button></div>
            </form>` : `<div class="comment__text">${esc(c.text)}</div>
              <div class="comment__actions">
                ${own ? `<button type="button" data-action="edit-comment" data-id="${c.id}">Редактировать</button>` : ''}
                ${canDelete ? `<button type="button" class="is-danger" data-action="delete-comment" data-id="${c.id}">Удалить</button>` : ''}
              </div>`}
          </div>
        </div>`;
      }).join('') : `<div class="empty empty--sm"><span class="empty__icon"><svg class="icon"><use href="#i-message"/></svg></span><h3>Комментариев пока нет</h3><p>Задайте вопрос или поделитесь статусом работы.</p></div>`}
    </div>
    ${canComment(task) ? `<form id="commentForm" class="comment-form">
      ${avatar(user, 'sm')}
      <div class="comment-form__body">
        <textarea class="textarea" name="text" placeholder="Написать комментарий…" required maxlength="1500"></textarea>
        <div class="comment-form__foot">
          <span class="comment-form__hint">Ctrl + Enter — отправить</span>
          <button type="submit" class="btn btn--teal btn--sm"><svg class="icon"><use href="#i-send"/></svg>Отправить</button>
        </div>
      </div>
    </form>` : ''}
  </div>`;
}

function historyHTML(task) {
  return `<div class="history-list">
    ${task.history.slice().reverse().map((h) => {
      const actor = getUser(h.userId);
      return `<div class="history-item">
        ${avatar(actor, 'xs')}
        <div class="history-item__body"><b>${esc(actor?.name || 'Сотрудник')}</b> ${esc(historyPhrase(h, task))}<span class="history-item__time">${fmtDateTime(h.createdAt)}</span></div>
      </div>`;
    }).join('')}
  </div>`;
}

function taskFormHTML(task, opts = {}) {
  const isNew = !task;
  const user = currentUser();
  const editableProjects = accessibleProjects(user).filter((p) => isNew ? canCreateTask(p.id) : (p.status !== 'archived' || p.id === task.projectId));
  const defaultProject = task?.projectId || opts.projectId || editableProjects[0]?.id || '';
  const project = getProject(defaultProject);
  const projectOptions = editableProjects.map((p) => `<option value="${p.id}" ${p.id === defaultProject ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
  const assigneeId = task?.assigneeId || opts.assigneeId || user.id;
  const assigneeOptions = state.users.map((u) => `<option value="${u.id}" ${u.id === assigneeId ? 'selected' : ''}>${esc(u.name)} — ${esc(u.position)}</option>`).join('');
  const status = task?.status || opts.status || 'backlog';
  const priority = task?.priority || 'medium';
  const due = task ? dateInputValue(task.dueDate) : dateInputValue(new Date(Date.now() + 7 * DAY_MS));
  const projectLocked = !isNew && !isAdmin(user);
  return `<form id="taskForm" class="task-form" data-task-id="${task?.id || ''}" data-new="${isNew ? '1' : '0'}">
    <div class="form-grid">
      <label class="field span-2"><span class="field__label">Название задачи *</span><input class="input" name="title" value="${esc(task?.title || '')}" placeholder="Коротко и по делу" required maxlength="140"></label>
      <label class="field span-2"><span class="field__label">Подробное описание</span><textarea class="textarea" name="description" placeholder="Что нужно сделать, какие есть вводные и критерии готовности">${esc(task?.description || '')}</textarea></label>
      <label class="field"><span class="field__label">Проект *</span><select class="select" name="projectId" required ${projectLocked ? 'disabled' : ''}>${projectOptions}</select>${projectLocked ? '<span class="field__hint">Проект можно изменить только администратору.</span>' : ''}</label>
      <label class="field"><span class="field__label">Статус *</span><select class="select" name="status" required>${STATUSES.map((s) => `<option value="${s.id}" ${s.id === status ? 'selected' : ''}>${s.label}</option>`).join('')}</select></label>
      <label class="field"><span class="field__label">Исполнитель *</span><select class="select" name="assigneeId" required>${assigneeOptions}</select></label>
      <label class="field"><span class="field__label">Приоритет *</span><select class="select" name="priority" required>${PRIORITIES.map((p) => `<option value="${p.id}" ${p.id === priority ? 'selected' : ''}>${p.label}</option>`).join('')}</select></label>
      <label class="field"><span class="field__label">Постановщик</span><input class="input" value="${esc(isNew ? user.name : (getUser(task.creatorId)?.name || '—'))}" readonly></label>
      <label class="field"><span class="field__label">Дедлайн</span><input class="input" type="date" name="dueDate" value="${due}"></label>
      <label class="field"><span class="field__label">Дата создания</span><input class="input" value="${isNew ? fmtFull(new Date().toISOString()) : fmtFull(task.createdAt)}" readonly></label>
      <label class="field span-2"><span class="field__label">Теги</span><input class="input" name="tags" value="${esc((task?.tags || []).join(', '))}" placeholder="дизайн, срочно, клиент"><span class="field__hint">Через запятую. До 6 тегов.</span></label>
      <label class="field span-2"><span class="field__label">Вложения</span><textarea class="textarea" name="attachments" style="min-height:76px" placeholder="Название | https://example.com">${esc((task?.attachments || []).map((a) => `${a.name} | ${a.url}`).join('\n'))}</textarea><span class="field__hint">По одной ссылке в строке: «Название | URL». Можно оставить пустым.</span></label>
    </div>
    <p class="field__hint mt-12">Обязательные поля отмечены *. После сохранения задача сразу появится на доске проекта.</p>
  </form>`;
}

function taskNewModalHTML() {
  const m = ui.modal;
  return modalFrame({
    title: 'Новая задача',
    eyebrow: 'Создание',
    subtitle: 'Заполните основное — остальное можно уточнить позже.',
    size: 'modal--lg',
    body: taskFormHTML(null, { projectId: m.projectId, status: m.status }),
    footer: `<div class="modal__foot-left"><button type="button" class="btn btn--ghost" data-action="close-modal">Отмена</button></div>
      <div class="modal__foot-right"><button type="submit" form="taskForm" class="btn btn--primary"><svg class="icon"><use href="#i-plus"/></svg>Создать задачу</button></div>`
  });
}

/* ============================== PROJECT / USER MODALS ============================== */
function projectFormMembers(project) {
  const leadId = project?.leadId || state.users.find((u) => u.role === 'manager')?.id || currentUserId;
  const members = project ? project.members : [leadId, currentUserId].filter(Boolean);
  return `<div class="member-picker">
    ${state.users.map((u) => `<label class="member-pick">
      <input type="checkbox" name="members" value="${u.id}" ${members.includes(u.id) ? 'checked' : ''}>
      ${avatar(u, 'xs')}<span>${esc(u.name)}</span>
    </label>`).join('')}
  </div>`;
}

function projectModalHTML() {
  const m = ui.modal;
  const project = m.projectId ? getProject(m.projectId) : null;
  const isEdit = !!project;
  const user = currentUser();
  if (!isEdit && !isAdmin(user)) return '';
  if (isEdit && !canManageProject(project)) return '';
  const leadCandidates = state.users.filter((u) => u.role === 'manager' || u.role === 'admin' || u.id === project?.leadId);
  const selectedLead = project?.leadId || leadCandidates[0]?.id || currentUserId;
  const statusOptions = (isAdmin(user) ? PROJECT_STATUSES : PROJECT_STATUSES.filter((s) => s.id !== 'archived'))
    .map((s) => `<option value="${s.id}" ${project?.status === s.id ? 'selected' : ''}>${s.label}</option>`).join('');
  return modalFrame({
    title: isEdit ? 'Редактирование проекта' : 'Новый проект',
    eyebrow: isEdit ? project.name : 'Создание',
    subtitle: isEdit ? 'Измените описание, состав команды или сроки.' : 'Проект сразу станет доступен выбранным участникам.',
    size: 'modal--lg',
    body: `<form id="projectForm" class="project-form" data-project-id="${project?.id || ''}" data-new="${isEdit ? '0' : '1'}">
      <div class="form-grid">
        <label class="field span-2"><span class="field__label">Название проекта *</span><input class="input" name="name" value="${esc(project?.name || '')}" placeholder="Например, Сайт GreenStone" required maxlength="100"></label>
        <label class="field span-2"><span class="field__label">Описание</span><textarea class="textarea" name="description" placeholder="Цель проекта, объём работ и важные договорённости">${esc(project?.description || '')}</textarea></label>
        <label class="field"><span class="field__label">Руководитель *</span>
          <select class="select" name="leadId" required ${isEdit && !isAdmin(user) ? 'disabled' : ''}>
            ${leadCandidates.map((u) => `<option value="${u.id}" ${u.id === selectedLead ? 'selected' : ''}>${esc(u.name)} — ${esc(roleLabel(u.role))}</option>`).join('')}
          </select>
          ${isEdit && !isAdmin(user) ? '<span class="field__hint">Руководителя назначает администратор.</span>' : ''}
        </label>
        <label class="field"><span class="field__label">Статус *</span><select class="select" name="status" required>${statusOptions}</select></label>
        <label class="field"><span class="field__label">Дата начала</span><input class="input" type="date" name="startDate" value="${project ? dateInputValue(project.startDate) : dateInputValue(new Date().toISOString())}"></label>
        <label class="field"><span class="field__label">Плановая дата завершения</span><input class="input" type="date" name="dueDate" value="${project ? dateInputValue(project.dueDate) : dateInputValue(new Date(Date.now() + 30 * DAY_MS).toISOString())}"></label>
        <div class="span-2 form-section" style="border-top:1px solid var(--border)">
          <div class="form-section__title">Участники проекта</div>
          ${projectFormMembers(project)}
          <p class="field__hint mt-8">Руководитель автоматически становится участником. Участники видят проект и его задачи.</p>
        </div>
        <label class="check span-2"><input type="checkbox" name="allowEmployeeCreate" ${project ? (project.allowEmployeeCreate ? 'checked' : '') : 'checked'}> Разрешить сотрудникам создавать задачи в этом проекте</label>
      </div>
    </form>`,
    footer: `<div class="modal__foot-left"><button type="button" class="btn btn--ghost" data-action="close-modal">Отмена</button></div>
      <div class="modal__foot-right"><button type="submit" form="projectForm" class="btn btn--primary"><svg class="icon"><use href="#i-check"/></svg>${isEdit ? 'Сохранить проект' : 'Создать проект'}</button></div>`
  });
}

function membersModalHTML() {
  const m = ui.modal;
  const project = getProject(m.projectId);
  if (!project || !canManageProject(project) || project.status === 'archived') return '';
  return modalFrame({
    title: 'Участники проекта',
    eyebrow: project.name,
    subtitle: 'Отметьте сотрудников, которым нужен доступ к проекту.',
    body: `<form id="membersForm" data-project-id="${project.id}">
      <div class="member-picker" style="max-height:330px">
        ${state.users.map((u) => `<label class="member-pick">
          <input type="checkbox" name="members" value="${u.id}" ${project.members.includes(u.id) ? 'checked' : ''} ${u.id === project.leadId ? 'disabled checked' : ''}>
          ${avatar(u, 'xs')}<span>${esc(u.name)}${u.id === project.leadId ? ' · руководитель' : ''}</span>
        </label>`).join('')}
      </div>
      <p class="field__hint mt-12">Нельзя исключить участника, у которого есть активные задачи в проекте. Сначала переназначьте их.</p>
    </form>`,
    footer: `<div class="modal__foot-left"><button type="button" class="btn btn--ghost" data-action="close-modal">Отмена</button></div>
      <div class="modal__foot-right"><button type="submit" form="membersForm" class="btn btn--primary"><svg class="icon"><use href="#i-check"/></svg>Сохранить состав</button></div>`
  });
}

function userModalHTML() {
  const m = ui.modal;
  const user = m.userId ? getUser(m.userId) : null;
  const isEdit = !!user;
  if (!isAdmin()) return '';
  return modalFrame({
    title: isEdit ? 'Редактирование пользователя' : 'Новый сотрудник',
    eyebrow: isEdit ? user.email : 'Администрирование',
    subtitle: isEdit ? 'Изменения роли сразу влияют на доступ к разделам.' : 'Сотрудник сможет войти с указанной почтой и паролем.',
    body: `<form id="userForm" data-user-id="${user?.id || ''}" data-new="${isEdit ? '0' : '1'}">
      ${isEdit ? `<div class="user-form__avatar">${avatar(user, 'lg')}<div><strong>${esc(user.name)}</strong><p>Фото меняется самим сотрудником в профиле.</p></div></div>` : ''}
      <div class="form-grid">
        <label class="field"><span class="field__label">Имя и фамилия *</span><input class="input" name="name" value="${esc(user?.name || '')}" placeholder="Имя Фамилия" required maxlength="60"></label>
        <label class="field"><span class="field__label">Должность *</span><input class="input" name="position" value="${esc(user?.position || '')}" placeholder="Например, дизайнер" required maxlength="80"></label>
        <label class="field"><span class="field__label">Электронная почта *</span><input class="input" type="email" name="email" value="${esc(user?.email || '')}" placeholder="name@nordflow.ru" required></label>
        <label class="field"><span class="field__label">Роль *</span>
          <select class="select" name="role" required ${user?.id === currentUserId ? 'disabled' : ''}>
            ${Object.entries(ROLE_LABELS).map(([id, label]) => `<option value="${id}" ${user?.role === id ? 'selected' : ''}>${label}</option>`).join('')}
          </select>
          ${user?.id === currentUserId ? '<span class="field__hint">Нельзя изменить собственную роль.</span>' : ''}
        </label>
        <label class="field span-2"><span class="field__label">${isEdit ? 'Новый пароль' : 'Пароль *'}</span><input class="input" type="password" name="password" minlength="6" ${isEdit ? '' : 'required'} placeholder="${isEdit ? 'Оставьте пустым, чтобы не менять' : 'Минимум 6 символов'}" autocomplete="new-password"><span class="field__hint">${isEdit ? 'Заполните только если нужно сменить пароль.' : 'Передайте пароль сотруднику. Сменить его можно в профиле.'}</span></label>
      </div>
      <div class="role-note mt-16"><svg class="icon"><use href="#i-lock"/></svg><span>Администратор управляет всем. Руководитель создаёт и редактирует задачи своих проектов. Сотрудник работает со своими задачами и комментариями.</span></div>
    </form>`,
    footer: `<div class="modal__foot-left"><button type="button" class="btn btn--ghost" data-action="close-modal">Отмена</button></div>
      <div class="modal__foot-right"><button type="submit" form="userForm" class="btn btn--primary"><svg class="icon"><use href="#i-check"/></svg>${isEdit ? 'Сохранить' : 'Создать пользователя'}</button></div>`
  });
}

function moveModalHTML() {
  const task = getTask(ui.modal.taskId);
  if (!task) return '';
  const project = getProject(task.projectId);
  const descriptions = {
    backlog: 'Не взята в работу, ждёт планирования',
    planned: 'Запланирована к выполнению',
    inprogress: 'Находится в работе',
    review: 'Ожидает проверки результата',
    done: 'Завершена и подтверждена'
  };
  return modalFrame({
    title: 'Переместить задачу',
    eyebrow: `${task.id} · ${project?.name || ''}`,
    subtitle: 'Выберите новый статус — задача обновится на доске.',
    body: `<div class="move-options">
      ${STATUSES.map((s) => `<button type="button" class="move-option ${task.status === s.id ? 'is-current' : ''}" data-action="move-status" data-id="${task.id}" data-status="${s.id}">
        <span class="status-dot" style="background:${s.color}"></span>
        <span>${s.label}<small>${descriptions[s.id]}</small></span>
        ${task.status === s.id ? '<svg class="icon"><use href="#i-check"/></svg>' : ''}
      </button>`).join('')}
    </div>`,
    footer: `<div class="modal__foot-left"></div><div class="modal__foot-right"><button type="button" class="btn btn--ghost" data-action="close-modal">Закрыть</button></div>`
  });
}

function employeeModalHTML() {
  const m = ui.modal;
  const user = getUser(m.userId);
  if (!user) return '';
  const w = userWorkload(user.id);
  const info = loadInfo(w.active);
  const tasks = visibleTasks().filter((t) => t.assigneeId === user.id && t.status !== 'done').sort(sortTasks);
  const canSee = canViewEmployeeDetails() || user.id === currentUserId;
  return modalFrame({
    title: user.name,
    size: 'modal--lg',
    customHead: `<div class="modal__head">
      <div class="modal__head-text">
        <div class="employee-hero" style="border:0;padding:0;margin:0">
          ${avatar(user, 'lg')}
          <div style="flex:1;min-width:0">
            <h2>${esc(user.name)}</h2>
            <p>${esc(user.position)} · ${esc(roleLabel(user.role))}</p>
            <span class="employee-hero__email"><svg class="icon"><use href="#i-mail"/></svg>${esc(user.email)}</span>
          </div>
        </div>
      </div>
      <button type="button" class="icon-btn modal__close" data-action="close-modal" aria-label="Закрыть"><svg class="icon"><use href="#i-x"/></svg></button>
    </div>`,
    body: `<div class="employee-stats">
        <div class="employee-stat"><strong>${w.active}</strong><span>активных задач</span></div>
        <div class="employee-stat employee-stat--danger"><strong>${w.overdue}</strong><span>просрочено</span></div>
        <div class="employee-stat"><strong>${info.pct}%</strong><span>загрузка · ${info.label}</span></div>
      </div>
      <div class="progress ${w.overdue ? 'progress--sun' : ''}" style="margin-bottom:20px"><span style="width:${info.pct}%"></span></div>
      <div class="task-section__title"><h3>Активные задачи</h3><span class="tiny muted">${tasks.length}</span></div>
      ${canSee ? (tasks.length ? `<div class="employee-task-list">
        ${tasks.map((t) => `<button type="button" class="employee-task" data-action="open-task" data-id="${t.id}">
          <span class="employee-task__body"><span class="employee-task__title">${esc(t.title)}</span><span class="employee-task__meta">${t.id} · ${esc(getProject(t.projectId)?.name || '')} · ${formatDue(t.dueDate)}</span></span>
          ${statusBadge(t.status)}
        </button>`).join('')}
      </div>` : `<div class="empty empty--sm"><p>Активных задач нет.</p></div>`) : `<div class="role-note"><svg class="icon"><use href="#i-lock"/></svg><span>Детальный список задач доступен руководителям и администраторам. Вы видите только общую загрузку сотрудника.</span></div>`}
    `,
    footer: `<div class="modal__foot-left">${isAdmin() ? `<button type="button" class="btn btn--outline btn--sm" data-action="edit-user" data-id="${user.id}"><svg class="icon"><use href="#i-edit"/></svg>Редактировать</button>` : ''}</div>
      <div class="modal__foot-right"><button type="button" class="btn btn--ghost" data-action="close-modal">Закрыть</button></div>`
  });
}

function confirmModalHTML() {
  const m = ui.modal;
  return modalFrame({
    title: m.title || 'Подтвердите действие',
    size: 'modal-confirm',
    body: `<span class="confirm-icon"><svg class="icon"><use href="#i-alert"/></svg></span>
      <div><p>${esc(m.message || '')}</p></div>`,
    footer: `<div class="modal__foot-left"></div><div class="modal__foot-right">
      <button type="button" class="btn btn--ghost" data-action="close-modal">Отмена</button>
      <button type="button" class="btn ${m.danger === false ? 'btn--navy' : 'btn--danger-solid'}" data-action="confirm-yes">${esc(m.confirmLabel || 'Подтвердить')}</button>
    </div>`
  });
}

function openConfirm({ title, message, confirmLabel = 'Подтвердить', danger = true, kind, payload = {} }) {
  ui.confirm = { kind, payload };
  openModal({ type: 'confirm', title, message, confirmLabel, danger });
}

/* ============================== OPENERS ============================== */
function openTaskModal(taskId, opts = {}) {
  const task = getTask(taskId);
  if (!task) { toast('Задача не найдена', 'error'); return; }
  if (!canAccessProject(currentUser(), task.projectId)) { toast('Нет доступа к этой задаче', 'error'); return; }
  ui.modal = { type: 'task', taskId, edit: !!opts.edit && canEditTask(task), tab: opts.tab || 'comments' };
  ui.editingCommentId = null;
  document.body.classList.add('modal-open');
  renderModal();
}

function openNewTaskModal(projectId = '', status = '') {
  const user = currentUser();
  const projects = accessibleProjects(user).filter((p) => canCreateTask(p.id, user));
  if (!projects.length) {
    toast('Нет проектов, где вы можете создавать задачи', 'error');
    return;
  }
  if (projectId && !projects.some((p) => p.id === projectId)) projectId = projects[0].id;
  ui.modal = { type: 'task-new', projectId: projectId || projects[0].id, status: status || 'backlog' };
  document.body.classList.add('modal-open');
  renderModal();
}

function openProjectModal(projectId = '') {
  if (projectId) {
    const project = getProject(projectId);
    if (!project || !canManageProject(project)) { toast('Недостаточно прав для редактирования', 'error'); return; }
  } else if (!isAdmin()) {
    toast('Создавать проекты может администратор', 'error');
    return;
  }
  ui.modal = { type: 'project', projectId };
  document.body.classList.add('modal-open');
  renderModal();
}

function openUserModal(userId = '') {
  if (!isAdmin()) return;
  ui.modal = { type: 'user', userId };
  document.body.classList.add('modal-open');
  renderModal();
}

function openMembersModal(projectId) {
  const project = getProject(projectId);
  if (!project || !canManageProject(project)) return;
  if (project.status === 'archived') { toast('Архивный проект нельзя изменять', 'error'); return; }
  ui.modal = { type: 'members', projectId };
  document.body.classList.add('modal-open');
  renderModal();
}

function openMoveModal(taskId) {
  const task = getTask(taskId);
  if (!task || !canMoveTask(task)) { toast('Недостаточно прав для перемещения', 'error'); return; }
  ui.modal = { type: 'move', taskId };
  document.body.classList.add('modal-open');
  renderModal();
}

function openEmployeeModal(userId) {
  if (!getUser(userId)) return;
  ui.modal = { type: 'employee', userId };
  document.body.classList.add('modal-open');
  renderModal();
}

/* ============================== TASK ACTIONS ============================== */
function notifyTaskPeople(task, type, text, excludeId = currentUserId) {
  const ids = [...new Set([task.assigneeId, task.creatorId])].filter((id) => id && id !== excludeId);
  ids.forEach((userId) => addNotification(userId, type, text, { taskId: task.id, projectId: task.projectId }));
}

function updateTaskStatus(taskId, newStatus, opts = {}) {
  const task = getTask(taskId);
  if (!task || !canMoveTask(task)) { toast('Недостаточно прав', 'error'); return; }
  if (task.status === newStatus) { closeModal(); return; }
  const from = task.status;
  const actor = currentUser();
  const now = new Date().toISOString();
  task.status = newStatus;
  task.updatedAt = now;
  task.history.push({ id: uid('h'), type: 'status', from, to: newStatus, userId: actor.id, createdAt: now });
  notifyTaskPeople(task, 'status', `${actor.name} ${verb(actor, 'изменил', 'изменила')} статус задачи ${task.id}: «${statusLabel(from)}» → «${statusLabel(newStatus)}»`);
  saveState();
  closeModal();
  refreshAll();
  toast(`Статус: ${statusLabel(from)} → ${statusLabel(newStatus)}`, 'success');
}

function deleteTaskConfirmed(taskId) {
  const task = getTask(taskId);
  if (!task || !canDeleteTask(task)) return;
  const project = getProject(task.projectId);
  state.tasks = state.tasks.filter((t) => t.id !== taskId);
  state.notifications = state.notifications.filter((n) => n.taskId !== taskId);
  saveState();
  closeModal();
  refreshAll();
  toast(`Задача ${taskId} удалена из проекта «${project?.name || ''}»`, 'success');
}

function addComment(task, text) {
  const actor = currentUser();
  const now = new Date().toISOString();
  task.comments.push({ id: uid('c'), userId: actor.id, text, createdAt: now, editedAt: null });
  task.history.push({ id: uid('h'), type: 'comment', userId: actor.id, createdAt: now });
  task.updatedAt = now;
  notifyTaskPeople(task, 'comment', `${actor.name} ${verb(actor, 'оставил', 'оставила')} комментарий к задаче ${task.id} «${task.title}»`, actor.id);
  saveState();
}

function addAttachment(task, name, url) {
  const actor = currentUser();
  const now = new Date().toISOString();
  task.attachments.push({ id: uid('a'), name, url });
  task.history.push({ id: uid('h'), type: 'attachment', userId: actor.id, createdAt: now });
  task.updatedAt = now;
  saveState();
}

/* ============================== FORM PARSERS ============================== */
function parseTags(value) {
  return [...new Set(String(value || '').split(',').map((t) => t.trim()).filter(Boolean))].slice(0, 6);
}

function parseAttachments(value) {
  const out = [];
  String(value || '').split('\n').map((line) => line.trim()).filter(Boolean).forEach((line) => {
    const parts = line.split('|');
    let name = parts.length > 1 ? parts[0].trim() : '';
    let url = (parts.length > 1 ? parts.slice(1).join('|') : parts[0]).trim();
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    try {
      const parsed = new URL(url);
      if (!name) name = parsed.hostname.replace(/^www\./, '');
      out.push({ id: uid('a'), name, url: parsed.href });
    } catch (e) { /* пропускаем некорректную строку */ }
  });
  return out.slice(0, 12);
}

function validateProjectDates(startDate, dueDate) {
  if (startDate && dueDate && new Date(startDate) > new Date(dueDate)) {
    toast('Дата завершения не может быть раньше даты начала', 'error');
    return false;
  }
  return true;
}

/* ============================== EVENT HANDLERS ============================== */
function handleClick(e) {
  if (e.target.closest('[data-modal-backdrop]') && !e.target.closest('[data-modal-panel]')) {
    closeModal();
    return;
  }

  if (e.target.id === 'sidebarOverlay') {
    closeSidebar();
    return;
  }

  const actionEl = e.target.closest('[data-action]');
  if (actionEl) {
    const action = actionEl.dataset.action;
    if (action !== 'close-notif-dropdown') e.preventDefault();
    switch (action) {
      case 'toggle-sidebar': toggleSidebar(); break;
      case 'close-sidebar': closeSidebar(); break;
      case 'logout': logout(); break;
      case 'theme-toggle': toggleTheme(); break;
      case 'toggle-password': {
        const wrap = actionEl.closest('.input-wrap');
        const input = wrap?.querySelector('input');
        if (!input) break;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        actionEl.setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль');
        actionEl.innerHTML = `<svg class="icon"><use href="#${show ? 'i-eye-off' : 'i-eye'}"/></svg>`;
        break;
      }
      case 'demo-login': demoLogin(actionEl.dataset.user); break;
      case 'toggle-notifications': toggleNotifications(); break;
      case 'close-notif-dropdown': toggleNotifications(false); break;
      case 'notif-mark-all': markAllNotificationsRead(); break;
      case 'notif-open': openNotification(actionEl.dataset.id); break;
      case 'notif-filter':
        ui.notificationFilter = actionEl.dataset.filter || 'all';
        renderView({ keepScroll: true });
        break;
      case 'toggle-search': toggleSearch(); break;
      case 'search-go': searchGo(actionEl.dataset.type, actionEl.dataset.id); break;
      case 'open-task':
        closeSearch();
        openTaskModal(actionEl.dataset.id);
        break;
      case 'close-modal': closeModal(); break;
      case 'open-new-task': openNewTaskModal(actionEl.dataset.project || '', actionEl.dataset.status || ''); break;
      case 'edit-task': {
        const task = getTask(actionEl.dataset.id);
        if (!task || !canEditTask(task)) { toast('Недостаточно прав для редактирования', 'error'); break; }
        ui.modal = { type: 'task', taskId: task.id, edit: true, tab: ui.modal?.tab || 'comments' };
        renderModal();
        break;
      }
      case 'cancel-task-edit': {
        if (!ui.modal) break;
        if (ui.modal.taskId) { ui.modal.edit = false; renderModal(); }
        else closeModal();
        break;
      }
      case 'open-move': openMoveModal(actionEl.dataset.id); break;
      case 'move-status': updateTaskStatus(actionEl.dataset.id, actionEl.dataset.status); break;
      case 'delete-task': {
        const task = getTask(actionEl.dataset.id);
        if (!task) break;
        openConfirm({
          title: 'Удалить задачу?',
          message: `Задача ${task.id} «${task.title}» и все её комментарии будут удалены без возможности восстановления.`,
          confirmLabel: 'Удалить задачу',
          kind: 'delete-task',
          payload: { taskId: task.id }
        });
        break;
      }
      case 'task-tab': ui.modal.tab = actionEl.dataset.tab; ui.editingCommentId = null; renderModal(); break;
      case 'edit-comment':
        ui.editingCommentId = actionEl.dataset.id;
        if (ui.modal) ui.modal.tab = 'comments';
        renderModal();
        break;
      case 'cancel-comment-edit': ui.editingCommentId = null; renderModal(); break;
      case 'delete-comment': {
        openConfirm({
          title: 'Удалить комментарий?',
          message: 'Комментарий будет удалён из обсуждения задачи.',
          confirmLabel: 'Удалить',
          kind: 'delete-comment',
          payload: { taskId: ui.modal?.taskId, commentId: actionEl.dataset.id }
        });
        break;
      }
      case 'set-task-view':
        ui.taskView = actionEl.dataset.view === 'board' ? 'board' : 'list';
        renderTaskResults();
        break;
      case 'board-tab': {
        ui.boardTab = actionEl.dataset.status || 'backlog';
        const tabs = actionEl.closest('.board-tabs');
        const board = tabs ? tabs.nextElementSibling : null;
        if (tabs) {
          $$('.board-tab', tabs).forEach((tab) => {
            const active = tab.dataset.status === ui.boardTab;
            tab.classList.toggle('is-active', active);
            tab.setAttribute('aria-selected', active ? 'true' : 'false');
          });
        }
        if (board) {
          $$('.board-col', board).forEach((col) => {
            col.classList.toggle('is-mobile-active', col.dataset.status === ui.boardTab);
          });
        }
        break;
      }
      case 'reset-task-filters':
        ui.taskFilters = { q: '', status: '', project: '', priority: '', due: '', overdue: false };
        renderView({ keepScroll: true });
        break;
      case 'open-overdue-tasks':
        ui.taskFilters = { ...ui.taskFilters, overdue: true, due: '' };
        navigate('/tasks');
        renderView({ keepScroll: true });
        break;
      case 'project-filter':
        ui.projectsFilter = actionEl.dataset.status || 'all';
        renderView({ keepScroll: true });
        break;
      case 'open-new-project': openProjectModal(); break;
      case 'edit-project': openProjectModal(actionEl.dataset.id); break;
      case 'archive-project': {
        const project = getProject(actionEl.dataset.id);
        if (!project || !isAdmin()) break;
        openConfirm({
          title: 'Архивировать проект?',
          message: `Проект «${project.name}» станет доступен только для чтения. Вернуть его можно через редактирование статуса.`,
          confirmLabel: 'В архив',
          kind: 'archive-project',
          payload: { projectId: project.id }
        });
        break;
      }
      case 'open-members': openMembersModal(actionEl.dataset.project); break;
      case 'open-employee': openEmployeeModal(actionEl.dataset.id); break;
      case 'open-new-user': openUserModal(); break;
      case 'edit-user': openUserModal(actionEl.dataset.id); break;
      case 'delete-user': {
        const user = getUser(actionEl.dataset.id);
        if (!user) break;
        if (user.id === currentUserId) { toast('Нельзя удалить собственный аккаунт', 'error'); break; }
        if (user.role === 'admin' && state.users.filter((u) => u.role === 'admin').length <= 1) {
          toast('Нельзя удалить последнего администратора', 'error');
          break;
        }
        openConfirm({
          title: 'Удалить пользователя?',
          message: `Аккаунт «${user.name}» будет удалён. Назначенные задачи и руководство проектами перейдут к администратору или руководителю проекта.`,
          confirmLabel: 'Удалить пользователя',
          kind: 'delete-user',
          payload: { userId: user.id }
        });
        break;
      }
      case 'set-theme':
        if (theme !== actionEl.dataset.themeValue) toggleTheme();
        break;
      case 'trigger-avatar': {
        const input = $('#avatarInput');
        if (input) input.click();
        break;
      }
      case 'remove-avatar': {
        const user = currentUser();
        if (user) { user.avatar = null; saveState(); refreshAll(); toast('Фото удалено', 'success'); }
        break;
      }
      case 'reset-demo':
        openConfirm({
          title: 'Сбросить демо-данные?',
          message: 'Все изменения — задачи, комментарии, пользователи и настройки проектов — будут заменены исходным демонстрационным набором. Отменить это действие нельзя.',
          confirmLabel: 'Сбросить данные',
          kind: 'reset-demo'
        });
        break;
      case 'confirm-yes': {
        const confirmation = ui.confirm;
        if (!confirmation) break;
        closeModal();
        runConfirm(confirmation);
        break;
      }
      default: break;
    }
    if (action === 'close-notif-dropdown') toggleNotifications(false);
  }

  if (!e.target.closest('#notifWrap')) toggleNotifications(false);
  if (!e.target.closest('#globalSearch')) hideSearchResults();
  if (e.target.closest('a[href^="#/"]')) {
    closeSidebar();
    toggleNotifications(false);
  }
}

function runConfirm({ kind, payload }) {
  if (kind === 'delete-task') deleteTaskConfirmed(payload.taskId);
  else if (kind === 'delete-comment') deleteCommentConfirmed(payload.taskId, payload.commentId);
  else if (kind === 'archive-project') archiveProjectConfirmed(payload.projectId);
  else if (kind === 'delete-user') deleteUserConfirmed(payload.userId);
  else if (kind === 'reset-demo') resetDemo();
}

function deleteCommentConfirmed(taskId, commentId) {
  const task = getTask(taskId);
  if (!task) return;
  const comment = task.comments.find((c) => c.id === commentId);
  if (!comment) return;
  if (comment.userId !== currentUserId && !isAdmin()) { toast('Можно удалять только свои комментарии', 'error'); return; }
  task.comments = task.comments.filter((c) => c.id !== commentId);
  saveState();
  refreshAll();
  openTaskModal(taskId, { tab: 'comments' });
  toast('Комментарий удалён', 'success');
}

function archiveProjectConfirmed(projectId) {
  const project = getProject(projectId);
  if (!project || !isAdmin()) return;
  project.status = 'archived';
  saveState();
  closeModal();
  refreshAll();
  toast(`Проект «${project.name}» перемещён в архив`, 'success');
}

function deleteUserConfirmed(userId) {
  const user = getUser(userId);
  const admin = currentUser();
  if (!user || !admin || user.id === currentUserId) return;
  if (user.role === 'admin' && state.users.filter((u) => u.role === 'admin').length <= 1) {
    toast('Нельзя удалить последнего администратора', 'error');
    return;
  }
  const fallback = state.users.find((u) => u.role === 'admin' && u.id !== userId) || admin;
  const now = new Date().toISOString();
  state.projects.forEach((project) => {
    if (project.leadId === userId) project.leadId = fallback.id;
    project.members = project.members.filter((id) => id !== userId);
    if (!project.members.includes(project.leadId)) project.members.push(project.leadId);
  });
  state.tasks.forEach((task) => {
    if (task.assigneeId !== userId) return;
    const project = getProject(task.projectId);
    const newAssignee = project?.leadId || fallback.id;
    task.assigneeId = newAssignee;
    task.updatedAt = now;
    task.history.push({ id: uid('h'), type: 'assignee', from: userId, to: newAssignee, userId: admin.id, createdAt: now });
    if (newAssignee !== admin.id) {
      addNotification(newAssignee, 'assigned', `Вам переназначена задача ${task.id} «${task.title}» после удаления сотрудника`, { taskId: task.id, projectId: task.projectId });
    }
  });
  state.notifications = state.notifications.filter((n) => n.userId !== userId);
  state.users = state.users.filter((u) => u.id !== userId);
  saveState();
  closeModal();
  refreshAll();
  toast(`Пользователь ${user.name} удалён`, 'success');
}

function resetDemo() {
  state = seedState();
  saveState();
  ui.taskFilters = { q: '', status: '', project: '', priority: '', due: '', overdue: false };
  ui.projectsFilter = 'all';
  ui.notificationFilter = 'all';
  ui.taskView = 'list';
  ui.taskTab = 'comments';
  ui.editingCommentId = null;
  ui.boardKey = '';
  ui.usersQuery = '';
  ui.usersRole = '';
  if (!getUser(currentUserId)) {
    currentUserId = null;
    saveSession();
    showAuth();
    toast('Демо-данные восстановлены. Войдите снова.', 'success');
    return;
  }
  ensureDeadlineNotifications(currentUserId);
  closeModal();
  applyTheme();
  if (location.hash !== '#/home') {
    location.hash = '#/home';
  } else {
    renderApp();
  }
  toast('Демо-данные восстановлены', 'success');
}

/* ============================== CHANGE / INPUT / SUBMIT ============================== */
function handleChange(e) {
  const el = e.target;

  if (el.matches('#overdueOnly')) {
    ui.taskFilters.overdue = el.checked;
    const label = el.closest('.toolbar__check');
    if (label) label.classList.toggle('is-active', el.checked);
    renderTaskResults();
    return;
  }

  if (el.matches('[data-filter]')) {
    const key = el.dataset.filter;
    ui.taskFilters[key] = el.value;
    renderTaskResults();
    return;
  }

  if (el.matches('#usersRoleFilter')) {
    ui.usersRole = el.value;
    renderUsersRows();
    return;
  }

  if (el.matches('[data-role-select]')) {
    const user = getUser(el.dataset.roleSelect);
    if (!user) return;
    if (user.id === currentUserId) { el.value = user.role; toast('Нельзя изменить собственную роль', 'error'); return; }
    if (user.role === 'admin' && el.value !== 'admin' && state.users.filter((u) => u.role === 'admin').length <= 1) {
      el.value = user.role;
      toast('В системе должен остаться хотя бы один администратор', 'error');
      return;
    }
    user.role = el.value;
    saveState();
    refreshAll();
    toast(`Роль ${user.name} изменена на «${roleLabel(user.role)}»`, 'success');
    return;
  }

  if (el.matches('#avatarInput')) {
    const file = el.files && el.files[0];
    if (file) handleAvatarFile(file);
    el.value = '';
  }
}

function handleInput(e) {
  const el = e.target;
  if (el.matches('#globalSearchInput')) { handleSearch(el.value); return; }
  if (el.matches('#taskSearch')) {
    ui.taskFilters.q = el.value;
    renderTaskResults();
    return;
  }
  if (el.matches('#usersSearch')) {
    ui.usersQuery = el.value;
    renderUsersRows();
  }
}

function handleKeydown(e) {
  const tag = (e.target.tagName || '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;

  if (e.key === 'Escape') {
    if (ui.modal) { closeModal(); return; }
    if ($('#notifWrap')?.classList.contains('is-open')) { toggleNotifications(false); return; }
    if ($('.topbar')?.classList.contains('is-searching')) { closeSearch(); return; }
    if ($('#sidebar')?.classList.contains('is-open')) { closeSidebar(); return; }
    hideSearchResults();
    return;
  }

  if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
    e.preventDefault();
    const input = $('#globalSearchInput');
    if ($('.topbar') && window.innerWidth <= 768) toggleSearch(true);
    if (input) { input.focus(); input.select(); }
    return;
  }

  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.matches('#commentForm textarea, #commentEditForm textarea')) {
    e.preventDefault();
    e.target.closest('form')?.requestSubmit();
    return;
  }

  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.task-card[data-id], .team-card[data-id], .member-card[data-id]')) {
    e.preventDefault();
    if (e.target.classList.contains('team-card') || e.target.classList.contains('member-card')) {
      openEmployeeModal(e.target.dataset.id);
    } else {
      openTaskModal(e.target.dataset.id);
    }
  }
}

function handleSubmit(e) {
  const form = e.target;
  if (form.id === 'loginForm') {
    e.preventDefault();
    login(form.elements.email.value, form.elements.password.value);
    return;
  }
  if (form.id === 'taskForm') { e.preventDefault(); submitTaskForm(form); return; }
  if (form.id === 'projectForm') { e.preventDefault(); submitProjectForm(form); return; }
  if (form.id === 'userForm') { e.preventDefault(); submitUserForm(form); return; }
  if (form.id === 'membersForm') { e.preventDefault(); submitMembersForm(form); return; }
  if (form.id === 'profileForm') { e.preventDefault(); submitProfileForm(form); return; }
  if (form.id === 'passwordForm') { e.preventDefault(); submitPasswordForm(form); return; }
  if (form.id === 'commentForm') { e.preventDefault(); submitCommentForm(form); return; }
  if (form.id === 'commentEditForm') { e.preventDefault(); submitCommentEditForm(form); return; }
  if (form.id === 'attachmentForm') { e.preventDefault(); submitAttachmentForm(form); return; }
}

/* ============================== SUBMIT LOGIC ============================== */
function submitTaskForm(form) {
  const isNew = form.dataset.new === '1';
  const taskId = form.dataset.taskId;
  const user = currentUser();
  const title = form.elements.title.value.trim();
  const projectId = form.elements.projectId.value;
  const status = form.elements.status.value;
  const assigneeId = form.elements.assigneeId.value;
  const priority = form.elements.priority.value;
  const project = getProject(projectId);

  if (!title) { toast('Введите название задачи', 'error'); form.elements.title.focus(); return; }
  if (!project) { toast('Выберите проект', 'error'); return; }
  if (!assigneeId || !getUser(assigneeId)) { toast('Выберите исполнителя', 'error'); return; }
  if (!STATUS_MAP[status] || !PRIORITY_MAP[priority]) { toast('Проверьте статус и приоритет', 'error'); return; }
  if (isNew && !canCreateTask(projectId, user)) { toast('Нет прав на создание задачи в этом проекте', 'error'); return; }

  const dueDate = isoFromDateInput(form.elements.dueDate.value);
  const tags = parseTags(form.elements.tags.value);
  const attachments = parseAttachments(form.elements.attachments.value);
  const description = form.elements.description.value.trim();
  const now = new Date().toISOString();

  if (isNew) {
    const task = {
      id: `NDF-${state.nextTaskNumber++}`,
      title,
      description,
      projectId,
      status,
      assigneeId,
      creatorId: user.id,
      priority,
      createdAt: now,
      dueDate,
      tags,
      attachments,
      comments: [],
      history: [{ id: uid('h'), type: 'created', userId: user.id, createdAt: now }],
      updatedAt: now
    };
    if (assigneeId !== user.id) {
      task.history.push({ id: uid('h'), type: 'assignee', from: null, to: assigneeId, userId: user.id, createdAt: now });
      addNotification(assigneeId, 'assigned', `Вам назначена задача ${task.id} «${title}»`, { taskId: task.id, projectId });
    }
    state.tasks.unshift(task);
    saveState();
    closeModal();
    refreshAll();
    toast(`Задача ${task.id} создана`, 'success');
    return;
  }

  const task = getTask(taskId);
  if (!task) return;
  if (!canEditTask(task, user)) { toast('Недостаточно прав для редактирования', 'error'); return; }

  const old = {
    title: task.title,
    description: task.description,
    projectId: task.projectId,
    status: task.status,
    assigneeId: task.assigneeId,
    priority: task.priority,
    dueDate: task.dueDate,
    tags: JSON.stringify(task.tags),
    attachments: JSON.stringify(parseAttachments(task.attachments.map((a) => `${a.name} | ${a.url}`).join('\n')).map((a) => [a.name, a.url]))
  };
  const newAttachments = JSON.stringify(attachments.map((a) => [a.name, a.url]));
  const newTags = JSON.stringify(tags);

  if (projectId !== task.projectId && !isAdmin()) {
    toast('Перенос задачи в другой проект доступен администратору', 'error');
    return;
  }

  task.title = title;
  task.description = description;
  task.projectId = projectId;
  task.status = status;
  task.assigneeId = assigneeId;
  task.priority = priority;
  task.dueDate = dueDate;
  task.tags = tags;
  task.attachments = attachments;
  task.updatedAt = now;

  const historyEntries = [];
  if (old.status !== status) {
    historyEntries.push({ type: 'status', from: old.status, to: status });
    notifyTaskPeople(task, 'status', `${user.name} ${verb(user, 'изменил', 'изменила')} статус задачи ${task.id}: «${statusLabel(old.status)}» → «${statusLabel(status)}»`);
  }
  if (old.assigneeId !== assigneeId) {
    historyEntries.push({ type: 'assignee', from: old.assigneeId, to: assigneeId });
    if (assigneeId !== user.id) {
      addNotification(assigneeId, 'assigned', `Вам назначена задача ${task.id} «${title}»`, { taskId: task.id, projectId });
    }
  }
  if (old.dueDate !== dueDate) {
    historyEntries.push({ type: 'due', from: old.dueDate, to: dueDate });
    if (assigneeId !== user.id) {
      addNotification(assigneeId, 'deadline', `Срок задачи ${task.id} изменён на ${dueDate ? fmtShort(dueDate) : 'без срока'}`, { taskId: task.id, projectId });
    }
  }
  if (old.priority !== priority) historyEntries.push({ type: 'priority', from: old.priority, to: priority });
  if (old.title !== title) historyEntries.push({ type: 'updated' });
  if (old.description !== description && old.title === title) historyEntries.push({ type: 'updated' });
  if (old.tags !== newTags && old.title === title && old.description === description) historyEntries.push({ type: 'updated' });
  if (old.attachments !== newAttachments && old.title === title && old.description === description && old.tags === newTags) historyEntries.push({ type: 'attachment' });
  if (old.projectId !== projectId) historyEntries.push({ type: 'updated' });
  if (!historyEntries.length) historyEntries.push({ type: 'updated' });

  historyEntries.forEach((entry) => task.history.push({ id: uid('h'), userId: user.id, createdAt: now, ...entry }));
  saveState();
  ui.modal.edit = false;
  ui.modal.tab = 'comments';
  renderModal();
  refreshAll();
  toast('Задача сохранена', 'success');
}

function submitProjectForm(form) {
  const isNew = form.dataset.new === '1';
  const projectId = form.dataset.projectId;
  const user = currentUser();
  const name = form.elements.name.value.trim();
  const description = form.elements.description.value.trim();
  const leadId = form.elements.leadId.value;
  const status = form.elements.status.value;
  const startDate = isoFromDateInput(form.elements.startDate.value);
  const dueDate = isoFromDateInput(form.elements.dueDate.value);
  const allowEmployeeCreate = form.elements.allowEmployeeCreate.checked;
  const memberInputs = Array.from(form.querySelectorAll('input[name="members"]'));
  const members = [...new Set(memberInputs.filter((i) => i.checked).map((i) => i.value).concat([leadId]).filter(Boolean))];

  if (!name) { toast('Введите название проекта', 'error'); return; }
  if (!getUser(leadId)) { toast('Выберите руководителя проекта', 'error'); return; }
  if (!validateProjectDates(startDate, dueDate)) return;
  if (!isNew && !canManageProject(getProject(projectId), user)) { toast('Недостаточно прав', 'error'); return; }
  if (isNew && !isAdmin(user)) { toast('Создавать проекты может администратор', 'error'); return; }

  let project;
  if (isNew) {
    project = {
      id: `p${Date.now().toString(36)}`,
      name,
      description,
      leadId,
      members,
      startDate,
      dueDate,
      status: status || 'planned',
      allowEmployeeCreate,
      createdAt: new Date().toISOString(),
      createdBy: user.id
    };
    state.projects.push(project);
  } else {
    project = getProject(projectId);
    if (!project) return;
    const removed = project.members.filter((id) => !members.includes(id));
    const blocked = removed.find((id) => projectTasks(project.id).some((t) => t.assigneeId === id && t.status !== 'done'));
    if (blocked) {
      toast(`Нельзя исключить ${getUser(blocked)?.name || 'участника'}: у него есть активные задачи`, 'error');
      return;
    }
    if (!isAdmin(user) && status === 'archived') { toast('Архивировать проект может администратор', 'error'); return; }
    const added = members.filter((id) => !project.members.includes(id));
    project.name = name;
    project.description = description;
    if (isAdmin(user)) project.leadId = leadId;
    project.members = members;
    project.startDate = startDate;
    project.dueDate = dueDate;
    project.status = status;
    project.allowEmployeeCreate = allowEmployeeCreate;
    added.filter((id) => id !== user.id).forEach((id) => {
      addNotification(id, 'project', `Вы добавлены в проект «${project.name}»`, { projectId: project.id });
    });
  }

  if (isNew) {
    project.members.filter((id) => id !== user.id).forEach((id) => {
      addNotification(id, 'project', `Вы добавлены в проект «${project.name}»`, { projectId: project.id });
    });
  }

  saveState();
  closeModal();
  if (isNew) {
    toast(`Проект «${project.name}» создан`, 'success');
    navigate(`/project/${project.id}/board`);
  } else {
    refreshAll();
    toast('Проект сохранён', 'success');
  }
}

function submitMembersForm(form) {
  const project = getProject(form.dataset.projectId);
  if (!project || !canManageProject(project)) return;
  const checked = Array.from(form.querySelectorAll('input[name="members"]')).filter((i) => i.checked).map((i) => i.value);
  const members = [...new Set(checked.concat([project.leadId]).filter(Boolean))];
  const removed = project.members.filter((id) => !members.includes(id));
  const blocked = removed.find((id) => projectTasks(project.id).some((t) => t.assigneeId === id && t.status !== 'done'));
  if (blocked) {
    toast(`Нельзя исключить ${getUser(blocked)?.name || 'участника'}: у него есть активные задачи`, 'error');
    return;
  }
  const added = members.filter((id) => !project.members.includes(id));
  project.members = members;
  added.filter((id) => id !== currentUserId).forEach((id) => {
    addNotification(id, 'project', `Вы добавлены в проект «${project.name}»`, { projectId: project.id });
  });
  saveState();
  closeModal();
  refreshAll();
  toast('Состав участников обновлён', 'success');
}

function submitUserForm(form) {
  if (!isAdmin()) return;
  const isNew = form.dataset.new === '1';
  const userId = form.dataset.userId;
  const name = form.elements.name.value.trim();
  const position = form.elements.position.value.trim();
  const email = form.elements.email.value.trim().toLowerCase();
  const role = form.elements.role.value;
  const password = form.elements.password.value;
  if (!name || !position || !email) { toast('Заполните имя, должность и почту', 'error'); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast('Введите корректный адрес почты', 'error'); return; }
  if (state.users.some((u) => u.email.toLowerCase() === email && u.id !== userId)) {
    toast('Пользователь с такой почтой уже существует', 'error');
    return;
  }
  if (isNew) {
    if (password.length < 6) { toast('Пароль должен содержать минимум 6 символов', 'error'); return; }
    state.users.push({
      id: uid('u'),
      name,
      position,
      email,
      role,
      password,
      gender: guessedGender(name),
      avatar: null,
      createdAt: new Date().toISOString()
    });
    saveState();
    closeModal();
    refreshAll();
    renderDemoAccounts();
    toast(`Пользователь ${name} создан`, 'success');
    return;
  }
  const user = getUser(userId);
  if (!user) return;
  if (user.id === currentUserId && role !== user.role) { toast('Нельзя изменить собственную роль', 'error'); return; }
  if (user.role === 'admin' && role !== 'admin' && state.users.filter((u) => u.role === 'admin').length <= 1) {
    toast('В системе должен остаться хотя бы один администратор', 'error');
    return;
  }
  user.name = name;
  user.position = position;
  user.email = email;
  user.role = user.id === currentUserId ? user.role : role;
  if (password) {
    if (password.length < 6) { toast('Пароль должен содержать минимум 6 символов', 'error'); return; }
    user.password = password;
  }
  saveState();
  closeModal();
  refreshAll();
  renderDemoAccounts();
  toast('Пользователь сохранён', 'success');
}

function submitProfileForm(form) {
  const user = currentUser();
  if (!user) return;
  const name = form.elements.name.value.trim();
  const position = form.elements.position.value.trim();
  if (!name || !position) { toast('Имя и должность не могут быть пустыми', 'error'); return; }
  user.name = name;
  user.position = position;
  saveState();
  refreshAll();
  toast('Профиль обновлён', 'success');
}

function submitPasswordForm(form) {
  const user = currentUser();
  if (!user) return;
  const current = form.elements.current.value;
  const next = form.elements.next.value;
  const repeat = form.elements.repeat.value;
  if (current !== user.password) { toast('Текущий пароль указан неверно', 'error'); return; }
  if (next.length < 6) { toast('Новый пароль должен содержать минимум 6 символов', 'error'); return; }
  if (next !== repeat) { toast('Пароли не совпадают', 'error'); return; }
  user.password = next;
  saveState();
  form.reset();
  toast('Пароль изменён', 'success');
}

function submitCommentForm(form) {
  if (!ui.modal || ui.modal.type !== 'task') return;
  const task = getTask(ui.modal.taskId);
  if (!task) return;
  const text = form.elements.text.value.trim();
  if (!text) return;
  if (!canComment(task)) { toast('Нет доступа к обсуждению', 'error'); return; }
  addComment(task, text);
  ui.editingCommentId = null;
  ui.modal.tab = 'comments';
  renderModal();
  refreshChrome();
  refreshAll();
  openTaskModal(task.id, { tab: 'comments' });
}

function submitCommentEditForm(form) {
  if (!ui.modal || ui.modal.type !== 'task') return;
  const task = getTask(ui.modal.taskId);
  if (!task) return;
  const comment = task.comments.find((c) => c.id === form.dataset.commentId);
  if (!comment || comment.userId !== currentUserId) return;
  const text = form.elements.text.value.trim();
  if (!text) return;
  comment.text = text;
  comment.editedAt = new Date().toISOString();
  ui.editingCommentId = null;
  saveState();
  renderModal();
  refreshChrome();
  toast('Комментарий обновлён', 'success');
}

function submitAttachmentForm(form) {
  if (!ui.modal || ui.modal.type !== 'task') return;
  const task = getTask(ui.modal.taskId);
  if (!task || !canAddAttachment(task)) return;
  const name = form.elements.attachName.value.trim();
  let url = form.elements.attachUrl.value.trim();
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  try {
    const parsed = new URL(url);
    addAttachment(task, name || parsed.hostname.replace(/^www\./, ''), parsed.href);
    renderModal();
    refreshChrome();
    toast('Вложение добавлено', 'success');
  } catch (err) {
    toast('Введите корректную ссылку', 'error');
  }
}

/* ============================== AVATAR ============================== */
function handleAvatarFile(file) {
  if (!file.type.startsWith('image/')) { toast('Выберите изображение', 'error'); return; }
  if (file.size > 8 * 1024 * 1024) { toast('Файл слишком большой (максимум 8 МБ)', 'error'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const scale = Math.max(size / img.width, size / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      const user = currentUser();
      if (!user) return;
      user.avatar = dataUrl;
      saveState();
      refreshAll();
      toast('Фото профиля обновлено', 'success');
    };
    img.onerror = () => toast('Не удалось прочитать изображение', 'error');
    img.src = reader.result;
  };
  reader.onerror = () => toast('Не удалось прочитать файл', 'error');
  reader.readAsDataURL(file);
}

/* ============================== DRAG & DROP ============================== */
let draggedTaskId = null;
let dragOverColumn = null;

function clearDragStyles() {
  $$('.task-card.is-dragging').forEach((c) => c.classList.remove('is-dragging'));
  $$('.board-col.is-dragover').forEach((c) => c.classList.remove('is-dragover'));
  dragOverColumn = null;
}

function initDragAndDrop() {
  document.addEventListener('dragstart', (e) => {
    const card = e.target.closest('.task-card[data-id]');
    if (!card) return;
    const task = getTask(card.dataset.id);
    if (!task || !canMoveTask(task)) { e.preventDefault(); return; }
    draggedTaskId = task.id;
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', task.id); } catch (err) { /* noop */ }
    requestAnimationFrame(() => card.classList.add('is-dragging'));
  });

  document.addEventListener('dragend', () => {
    draggedTaskId = null;
    clearDragStyles();
  });

  document.addEventListener('dragover', (e) => {
    if (!draggedTaskId) return;
    const col = e.target.closest('[data-drop-status]');
    if (!col) return;
    const task = getTask(draggedTaskId);
    if (!task || !canMoveTask(task)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverColumn !== col) {
      dragOverColumn?.classList.remove('is-dragover');
      dragOverColumn = col;
      col.classList.add('is-dragover');
    }
  });

  document.addEventListener('dragleave', (e) => {
    const col = e.target.closest('[data-drop-status]');
    if (!col || col !== dragOverColumn) return;
    if (e.relatedTarget && col.contains(e.relatedTarget)) return;
    col.classList.remove('is-dragover');
    dragOverColumn = null;
  });

  document.addEventListener('drop', (e) => {
    const col = e.target.closest('[data-drop-status]');
    if (!col || !draggedTaskId) return;
    e.preventDefault();
    const status = col.dataset.dropStatus;
    const taskId = draggedTaskId;
    draggedTaskId = null;
    clearDragStyles();
    if (!STATUS_MAP[status]) return;
    const task = getTask(taskId);
    if (!task || !canMoveTask(task)) return;
    if (task.status === status) return;
    updateTaskStatus(taskId, status);
  });
}

/* ============================== INIT ============================== */
function init() {
  applyTheme();
  renderDemoAccounts();
  initDragAndDrop();

  document.addEventListener('click', handleClick);
  document.addEventListener('change', handleChange);
  document.addEventListener('input', handleInput);
  document.addEventListener('submit', handleSubmit);
  document.addEventListener('keydown', handleKeydown);
  window.addEventListener('hashchange', handleRouteChange);
  window.addEventListener('resize', () => {
    if (window.innerWidth > 1023) closeSidebar();
    if (window.innerWidth > 768) {
      const topbar = $('.topbar');
      if (topbar) topbar.classList.remove('is-searching');
    }
  });

  const sessionId = readSession();
  if (sessionId && getUser(sessionId)) {
    currentUserId = sessionId;
    ensureDeadlineNotifications(sessionId);
    showApp();
    if (!location.hash || location.hash === '#/') {
      history.replaceState(null, '', `${location.pathname}${location.search}#/home`);
    }
    renderApp();
  } else {
    showAuth();
  }
}

document.addEventListener('DOMContentLoaded', init);






