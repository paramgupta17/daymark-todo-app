(() => {
  'use strict';

  const STORAGE_KEY = 'daymark.tasks.v1';
  const LISTS_KEY = 'daymark.lists.v1';
  const THEME_KEY = 'daymark.theme.v1';
  const SORT_KEY = 'daymark.sort.v1';
  const $ = (selector) => document.querySelector(selector);
  const taskList = $('#taskList');
  const modal = $('#modalBackdrop');
  let toastTimer;
  const newId = () => globalThis.crypto?.randomUUID?.() || `task-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const todayString = () => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };
  const SORT_OPTIONS = ['newest', 'oldest', 'due', 'priority', 'manual'];
  let savedSort = 'newest';
  try {
    const storedSort = localStorage.getItem(SORT_KEY);
    if (SORT_OPTIONS.includes(storedSort)) savedSort = storedSort;
  } catch {}
  const state = { tasks: [], lists: [], activeListId: null, calendarMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1), selectedCalendarDate: todayString(), view: 'dashboard', filter: 'all', search: '', sort: savedSort };
  const dueDateInput = $('#taskDueDate');
  const dueDateDisplay = document.createElement('input');
  dueDateDisplay.type = 'text'; dueDateDisplay.id = 'taskDueDateDisplay'; dueDateDisplay.className = 'form-input indian-date-display';
  dueDateDisplay.placeholder = 'DD/MM/YYYY'; dueDateDisplay.inputMode = 'numeric'; dueDateDisplay.autocomplete = 'off';
  dueDateDisplay.setAttribute('aria-label', 'Due date in day, month, year format');
  const dueDatePickerButton = document.createElement('button');
  dueDatePickerButton.type = 'button'; dueDatePickerButton.className = 'date-picker-button'; dueDatePickerButton.setAttribute('aria-label', 'Open date picker');
  dueDatePickerButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>';
  const dueDateField = document.createElement('div'); dueDateField.className = 'indian-date-field';
  dueDateInput.parentNode.insertBefore(dueDateField, dueDateInput);
  dueDateField.append(dueDateDisplay, dueDatePickerButton, dueDateInput);
  dueDateField.previousElementSibling.htmlFor = dueDateDisplay.id;
  dueDateInput.classList.add('date-storage-input'); dueDateInput.tabIndex = -1; dueDateInput.setAttribute('aria-hidden', 'true');
  const formatIndianInputDate = value => {
    const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(value || '');
    return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
  };
  const parseIndianInputDate = value => {
    const match = /^\s*(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})\s*$/.exec(value || '');
    if (!match) return '';
    const day = Number(match[1]), month = Number(match[2]), year = Number(match[3]);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return '';
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };
  const setDueDateValue = value => { dueDateInput.value = value || ''; dueDateDisplay.value = formatIndianInputDate(dueDateInput.value); dueDateDisplay.setCustomValidity(''); };
  dueDateDisplay.addEventListener('input', () => {
    const iso = parseIndianInputDate(dueDateDisplay.value);
    dueDateInput.value = iso;
    dueDateDisplay.setCustomValidity(dueDateDisplay.value.trim() && !iso ? 'Enter a valid date as DD/MM/YYYY.' : '');
  });
  dueDateDisplay.addEventListener('blur', () => { const iso = parseIndianInputDate(dueDateDisplay.value); if (iso) setDueDateValue(iso); });
  dueDateInput.addEventListener('change', () => { dueDateDisplay.value = formatIndianInputDate(dueDateInput.value); dueDateDisplay.setCustomValidity(''); });
  dueDatePickerButton.addEventListener('click', () => { try { if (dueDateInput.showPicker) dueDateInput.showPicker(); else dueDateInput.click(); } catch { dueDateInput.click(); } });
  const safeTask = (item) => {
    if (!item || typeof item !== 'object' || typeof item.title !== 'string' || !item.title.trim()) return null;
    const priorities = ['high', 'medium', 'low'];
    return {
      id: typeof item.id === 'string' ? item.id : newId(),
      title: item.title.trim().slice(0, 120),
      description: typeof item.description === 'string' ? item.description.slice(0, 500) : '',
      completed: Boolean(item.completed),
      priority: priorities.includes(item.priority) ? item.priority : 'medium',
      category: typeof item.category === 'string' && item.category.trim() ? item.category.trim().slice(0, 40) : 'Personal',
      dueDate: typeof item.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.dueDate) ? item.dueDate : '',
      createdAt: typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt)) ? item.createdAt : new Date().toISOString(),
      recurrence: ['none', 'daily', 'weekly', 'monthly'].includes(item.recurrence) ? item.recurrence : 'none',
      order: Number.isFinite(item.order) ? item.order : null
    };
  };
  function loadTasks() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      state.tasks = Array.isArray(saved) ? saved.map(safeTask).filter(Boolean) : [];
      state.tasks.forEach((task, index) => { if (!Number.isFinite(task.order)) task.order = index; });
    } catch { state.tasks = []; }
  }
  function saveTasks() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tasks)); }
    catch { showToast('Could not save tasks in this browser'); }
  }
  function loadLists() {
    try {
      const saved = JSON.parse(localStorage.getItem(LISTS_KEY) || '[]');
      state.lists = Array.isArray(saved) ? saved.filter(list => list && typeof list.id === 'string' && typeof list.name === 'string').map(list => ({
        id: list.id, name: list.name.trim().slice(0, 50),
        items: Array.isArray(list.items) ? list.items.filter(item => item && typeof item.title === 'string' && item.title.trim()).map(item => ({ id: typeof item.id === 'string' ? item.id : newId(), title: item.title.trim().slice(0, 120), completed: Boolean(item.completed), createdAt: item.createdAt || new Date().toISOString() })) : []
      })).filter(list => list.name) : [];
      if (!state.lists.some(list => list.id === state.activeListId)) state.activeListId = state.lists[0]?.id || null;
    } catch { state.lists = []; }
  }
  function saveLists() {
    try { localStorage.setItem(LISTS_KEY, JSON.stringify(state.lists)); }
    catch { showToast('Could not save lists in this browser'); }
  }
  const isOverdue = (task) => !task.completed && task.dueDate && task.dueDate < todayString();
  const formatDate = (value) => {
    if (!value) return '';
    const date = new Date(`${value}T12:00:00`);
    if (value === todayString()) return 'Today';
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowString = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    if (value === tomorrowString) return 'Tomorrow';
    return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
  };
  function updateDashboard() {
    const total = state.tasks.length;
    const completed = state.tasks.filter(t => t.completed).length;
    const pending = total - completed;
    const overdue = state.tasks.filter(isOverdue).length;
    $('#totalStat').textContent = total;
    $('#completedStat').textContent = completed;
    $('#pendingStat').textContent = pending;
    $('#overdueStat').textContent = overdue;
    $('#allCount').textContent = total;
    $('#listsCount').textContent = state.lists.length;
    $('#tabAll').textContent = total;
    $('#tabPending').textContent = pending;
    $('#tabCompleted').textContent = completed;
    const headingCount = $('#headingCount');
    if (headingCount) headingCount.textContent = visibleTasks().length;
    $('#remainingLine').innerHTML = `<b>${pending}</b> ${pending === 1 ? 'task' : 'tasks'} left to do`;
  }
  function visibleTasks() {
    const today = todayString();
    let tasks = state.tasks.filter(task => {
      if (state.view === 'today' && task.dueDate !== today) return false;
      if (state.view === 'upcoming' && (!task.dueDate || task.dueDate <= today || task.completed)) return false;
      if (state.view === 'completed' && !task.completed) return false;
      if (state.filter === 'pending' && task.completed) return false;
      if (state.filter === 'completed' && !task.completed) return false;
      if (state.search && !task.title.toLocaleLowerCase().includes(state.search.toLocaleLowerCase())) return false;
      return true;
    });
    const priorityRank = { high: 0, medium: 1, low: 2 };
    tasks.sort((a, b) => {
      if (state.sort === 'oldest') return Date.parse(a.createdAt) - Date.parse(b.createdAt);
      if (state.sort === 'due') return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31') || Date.parse(b.createdAt) - Date.parse(a.createdAt);
      if (state.sort === 'priority') return priorityRank[a.priority] - priorityRank[b.priority] || Date.parse(b.createdAt) - Date.parse(a.createdAt);
      if (state.sort === 'manual') return a.order - b.order;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
    return tasks;
  }
  function icon(name) {
    const paths = {
      edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
      delete: '<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/>',
      check: '<path d="m5 12 4 4L19 6"/>'
    };
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.innerHTML = paths[name]; return svg;
  }
  function renderTasks() {
    updateDashboard();
    const isListsView = state.view === 'lists';
    $('#listsPanel').hidden = !isListsView;
    const isCalendarView = state.view === 'calendar';
    $('.task-section').hidden = isListsView || isCalendarView;
    $('#calendarPanel').hidden = !isCalendarView;
    $('.welcome-row').hidden = isListsView || isCalendarView;
    document.querySelector('.stats-grid').classList.toggle('stats-hidden', ['today', 'upcoming', 'completed', 'lists', 'calendar'].includes(state.view));
    document.querySelector('.main-content').classList.toggle('focused-view', ['today', 'upcoming', 'completed', 'lists', 'calendar'].includes(state.view));
    if (isListsView) { $('#breadcrumbCurrent').textContent = 'My lists'; renderLists(); return; }
    if (isCalendarView) { $('#breadcrumbCurrent').textContent = 'Calendar'; renderCalendar(); return; }
    const tasks = visibleTasks();
    taskList.replaceChildren();
    const taskSection = document.querySelector('.task-section');
    const intro = $('#viewIntro');
    const focusedView = ['today', 'upcoming', 'completed'].includes(state.view);
    $('.quick-add').classList.toggle('quick-add-hidden', state.view === 'completed');
    document.querySelector('.stats-grid').classList.toggle('stats-hidden', focusedView);
    document.querySelector('.main-content').classList.toggle('focused-view', focusedView);
    taskSection.classList.remove('view-today', 'view-upcoming', 'view-completed');
    $('#listHeading').textContent = state.view === 'today' ? "Today's tasks" : state.view === 'upcoming' ? 'Coming up' : state.view === 'completed' ? 'Completed tasks' : 'Your tasks';
    $('#breadcrumbCurrent').textContent = state.view === 'dashboard' ? 'Dashboard' : ({ all: 'All tasks', today: 'Today', upcoming: 'Upcoming', completed: 'Completed' }[state.view]);
    const viewIntro = {
      today: ['☀', 'Make today count', `${tasks.length} ${tasks.length === 1 ? 'task is' : 'tasks are'} on your schedule for today.`],
      upcoming: ['◷', 'A look ahead', `${tasks.length} upcoming ${tasks.length === 1 ? 'task' : 'tasks'} to help you plan what’s next.`],
      completed: ['✓', 'Progress, made visible', `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'} finished. Every step counts.`]
    }[state.view];
    if (viewIntro) {
      taskSection.classList.add(`view-${state.view}`);
      intro.hidden = false;
      $('#viewIntroIcon').textContent = viewIntro[0];
      $('#viewIntroTitle').textContent = viewIntro[1];
      $('#viewIntroText').textContent = viewIntro[2];
    } else intro.hidden = true;
    if (!tasks.length) {
      const box = document.createElement('div'); box.className = `empty-state${state.view !== 'dashboard' && state.view !== 'all' ? ` empty-${state.view}` : ''}`;
      const art = document.createElement('div'); art.className = 'empty-illustration'; art.textContent = state.search ? '⌕' : state.view === 'completed' || state.filter === 'completed' ? '✓' : '✦';
      const title = document.createElement('strong'); title.textContent = state.search ? 'No matching tasks' : state.view === 'completed' || state.filter === 'completed' ? 'Nothing completed just yet' : state.view === 'today' ? 'A clear day ahead' : state.view === 'upcoming' ? 'Nothing scheduled ahead' : 'Your list is a blank canvas';
      const message = document.createElement('p'); message.textContent = state.search ? 'Try a different title or reset the search.' : state.view === 'completed' || state.filter === 'completed' ? 'Completed tasks will show up here.' : 'Add a task to start building your momentum.';
      box.append(art, title, message); taskList.append(box); $('#remainingLine').textContent = ''; return;
    }
    for (const task of tasks) {
      const canDrag = state.sort === 'manual' && state.filter === 'all' && !state.search && ['dashboard', 'all'].includes(state.view);
      const row = document.createElement('article'); row.className = `task-row${task.completed ? ' is-complete' : ''}${canDrag ? ' is-draggable' : ''}`; row.draggable = canDrag; row.dataset.taskId = task.id;
      if (canDrag) {
        row.addEventListener('dragstart', event => { event.dataTransfer.setData('text/plain', task.id); event.dataTransfer.effectAllowed = 'move'; row.classList.add('dragging'); });
        row.addEventListener('dragend', () => row.classList.remove('dragging'));
        row.addEventListener('dragover', event => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; });
        row.addEventListener('drop', event => { event.preventDefault(); reorderTasks(event.dataTransfer.getData('text/plain'), task.id); });
      }
      const check = document.createElement('button'); check.className = 'check-button'; check.type = 'button'; check.setAttribute('aria-label', task.completed ? 'Mark as pending' : 'Complete task'); check.append(icon('check')); check.addEventListener('click', () => toggleTaskStatus(task.id));
      const copy = document.createElement('div'); copy.className = 'task-copy';
      const titleLine = document.createElement('div'); titleLine.className = 'task-title-line'; const title = document.createElement('span'); title.className = 'task-title'; title.textContent = task.title; titleLine.append(title);
      copy.append(titleLine);
      if (task.description) { const desc = document.createElement('p'); desc.className = 'task-description'; desc.textContent = task.description; copy.append(desc); }
      const meta = document.createElement('div'); meta.className = 'task-meta';
      const priority = document.createElement('span'); priority.className = `meta-pill priority ${task.priority}`; priority.textContent = `${task.priority[0].toUpperCase()}${task.priority.slice(1)} priority`; meta.append(priority);
      const category = document.createElement('span'); category.className = 'meta-pill'; category.textContent = task.category; meta.append(category);
      if (task.recurrence !== 'none') { const repeat = document.createElement('span'); repeat.className = 'meta-pill recurring-pill'; repeat.textContent = `↻ ${task.recurrence}`; meta.append(repeat); }
      if (task.dueDate) { const due = document.createElement('span'); due.className = `meta-pill due-pill${isOverdue(task) ? ' overdue' : task.dueDate === todayString() ? ' today-due' : ''}`; due.textContent = isOverdue(task) ? `Overdue · ${formatDate(task.dueDate)}` : `Due ${formatDate(task.dueDate)}`; meta.append(due); }
      copy.append(meta);
      const actions = document.createElement('div'); actions.className = 'task-actions';
      const edit = document.createElement('button'); edit.className = 'task-action'; edit.type = 'button'; edit.setAttribute('aria-label', `Edit ${task.title}`); edit.title = 'Edit'; edit.append(icon('edit')); edit.addEventListener('click', () => editTask(task.id));
      const remove = document.createElement('button'); remove.className = 'task-action delete'; remove.type = 'button'; remove.setAttribute('aria-label', `Delete ${task.title}`); remove.title = 'Delete'; remove.append(icon('delete')); remove.addEventListener('click', () => deleteTask(task.id));
      actions.append(edit, remove); row.append(check, copy, actions); taskList.append(row);
    }
    const remaining = state.tasks.filter(t => !t.completed).length;
    $('#remainingLine').innerHTML = `<b>${remaining}</b> ${remaining === 1 ? 'task' : 'tasks'} left to do`;
  }
  function renderLists() {
    const collection = $('#listCollection');
    collection.replaceChildren();
    if (!state.lists.length) {
      const empty = document.createElement('div'); empty.className = 'lists-empty';
      empty.innerHTML = '<span class="empty-illustration">☷</span><strong>Your lists start here</strong><p>Create a list for groceries, meals, books, or any group of things you want to keep together.</p>';
      collection.append(empty);
    }
    for (const list of state.lists) {
      const card = document.createElement('button'); card.type = 'button'; card.className = `list-card${list.id === state.activeListId ? ' active' : ''}`; card.setAttribute('aria-pressed', String(list.id === state.activeListId));
      const mark = document.createElement('span'); mark.className = 'list-card-mark'; mark.textContent = '☷';
      const copy = document.createElement('span'); copy.className = 'list-card-copy';
      const name = document.createElement('strong'); name.textContent = list.name;
      const count = document.createElement('small'); const pending = list.items.filter(item => !item.completed).length; count.textContent = `${pending} to do · ${list.items.length} total`;
      const arrow = document.createElement('span'); arrow.className = 'list-card-arrow'; arrow.textContent = '›';
      copy.append(name, count); card.append(mark, copy, arrow); card.addEventListener('click', () => { state.activeListId = list.id; renderLists(); }); collection.append(card);
    }
    const list = state.lists.find(item => item.id === state.activeListId);
    const detail = $('#listDetail');
    detail.hidden = !list;
    if (!list) return;
    $('#activeListName').textContent = list.name;
    const remaining = list.items.filter(item => !item.completed).length;
    $('#activeListSummary').textContent = `${remaining} remaining · ${list.items.length} ${list.items.length === 1 ? 'item' : 'items'}`;
    const items = $('#listItems'); items.replaceChildren();
    if (!list.items.length) {
      const empty = document.createElement('div'); empty.className = 'list-items-empty'; empty.textContent = 'Add the first item to your list above.'; items.append(empty);
    }
    for (const item of list.items) {
      const row = document.createElement('div'); row.className = `list-item${item.completed ? ' is-complete' : ''}`;
      const check = document.createElement('button'); check.type = 'button'; check.className = 'check-button'; check.setAttribute('aria-label', item.completed ? 'Mark item as not done' : 'Mark item done'); check.append(icon('check'));
      const title = document.createElement('span'); title.className = 'list-item-title'; title.textContent = item.title;
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'task-action delete'; remove.setAttribute('aria-label', `Remove ${item.title}`); remove.title = 'Remove item'; remove.append(icon('delete'));
      check.addEventListener('click', () => { item.completed = !item.completed; saveLists(); renderLists(); });
      remove.addEventListener('click', () => { list.items = list.items.filter(entry => entry.id !== item.id); saveLists(); renderLists(); });
      row.append(check, title, remove); items.append(row);
    }
  }
  const dateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  function renderCalendar() {
    const month = state.calendarMonth;
    $('#calendarMonthLabel').textContent = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(month);
    const grid = $('#calendarGrid'); grid.replaceChildren();
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
    const today = todayString();
    for (let index = 0; index < 42; index++) {
      const date = new Date(start); date.setDate(start.getDate() + index);
      const key = dateKey(date);
      const dayTasks = state.tasks.filter(task => task.dueDate === key);
      const cell = document.createElement('button'); cell.type = 'button'; cell.className = 'calendar-day'; cell.setAttribute('role', 'gridcell');
      if (date.getMonth() !== month.getMonth()) cell.classList.add('outside-month');
      if (key === today) cell.classList.add('is-today');
      if (key === state.selectedCalendarDate) cell.classList.add('is-selected');
      cell.setAttribute('aria-label', `${new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date)}${dayTasks.length ? `, ${dayTasks.length} ${dayTasks.length === 1 ? 'task' : 'tasks'}` : ''}`);
      const number = document.createElement('span'); number.className = 'calendar-date-number'; number.textContent = date.getDate(); cell.append(number);
      if (dayTasks.length) {
        const markers = document.createElement('span'); markers.className = 'calendar-markers';
        dayTasks.slice(0, 3).forEach(task => { const dot = document.createElement('i'); dot.className = `calendar-marker${task.completed ? ' done' : task.priority === 'high' ? ' high' : ''}`; markers.append(dot); });
        cell.append(markers);
        const preview = document.createElement('span'); preview.className = 'calendar-preview'; preview.textContent = dayTasks[0].title; cell.append(preview);
        if (dayTasks.length > 1) { const more = document.createElement('span'); more.className = 'calendar-more'; more.textContent = `+${dayTasks.length - 1} more`; cell.append(more); }
      }
      cell.addEventListener('click', () => { state.selectedCalendarDate = key; state.calendarMonth = new Date(date.getFullYear(), date.getMonth(), 1); renderCalendar(); });
      grid.append(cell);
    }
    const selected = new Date(`${state.selectedCalendarDate}T12:00:00`);
    $('#calendarDayLabel').textContent = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(selected);
    const dayTasks = state.tasks.filter(task => task.dueDate === state.selectedCalendarDate).sort((a, b) => Number(a.completed) - Number(b.completed) || Date.parse(a.createdAt) - Date.parse(b.createdAt));
    const remaining = dayTasks.filter(task => !task.completed).length;
    $('#calendarDaySummary').textContent = dayTasks.length ? `${remaining} remaining · ${dayTasks.length} ${dayTasks.length === 1 ? 'task' : 'tasks'}` : 'No tasks scheduled';
    const list = $('#calendarDayTasks'); list.replaceChildren();
    if (!dayTasks.length) { const empty = document.createElement('div'); empty.className = 'calendar-empty'; empty.textContent = 'A clear day. Add a task when you’re ready.'; list.append(empty); }
    for (const task of dayTasks) {
      const row = document.createElement('div'); row.className = `calendar-task${task.completed ? ' is-complete' : ''}`;
      const check = document.createElement('button'); check.type = 'button'; check.className = 'check-button'; check.setAttribute('aria-label', task.completed ? 'Mark task as pending' : 'Complete task'); check.append(icon('check')); check.addEventListener('click', () => toggleTaskStatus(task.id));
      const title = document.createElement('button'); title.type = 'button'; title.className = 'calendar-task-title'; title.textContent = task.title; title.addEventListener('click', () => editTask(task.id));
      const category = document.createElement('span'); category.className = 'calendar-task-category'; category.textContent = task.category;
      row.append(check, title, category); list.append(row);
    }
  }
  function showToast(message) {
    $('#toastMessage').textContent = message; $('#toast').classList.add('show'); clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 2300);
  }
  function openModal(task, defaultDueDate = todayString()) {
    $('#taskForm').reset(); $('#taskId').value = task?.id || '';
    $('#modalTitle').textContent = task ? 'Edit task' : 'Add a task'; $('#submitLabel').textContent = task ? 'Save changes' : 'Create task';
    if (task) { $('#taskTitle').value = task.title; $('#taskDescription').value = task.description; $('#taskPriority').value = task.priority; $('#taskCategory').value = task.category; setDueDateValue(task.dueDate); $('#taskRecurrence').value = task.recurrence; }
    else setDueDateValue(defaultDueDate);
    modal.hidden = false; document.body.style.overflow = 'hidden'; setTimeout(() => $('#taskTitle').focus(), 30);
  }
  function closeModal() { modal.hidden = true; document.body.style.overflow = ''; $('#addTaskButton').focus(); }
  function addTask(details) {
    const nextOrder = state.tasks.reduce((max, task) => Math.max(max, task.order), -1) + 1;
    const task = safeTask({ ...details, id: newId(), completed: false, createdAt: new Date().toISOString(), order: nextOrder });
    if (!task) return;
    state.tasks.unshift(task); saveTasks(); renderTasks(); showToast('Task added to your list');
  }
  function reorderTasks(draggedId, targetId) {
    if (!draggedId || draggedId === targetId) return;
    const visible = visibleTasks();
    const from = visible.findIndex(task => task.id === draggedId);
    const to = visible.findIndex(task => task.id === targetId);
    if (from < 0 || to < 0) return;
    const [moved] = visible.splice(from, 1);
    visible.splice(to, 0, moved);
    visible.forEach((task, index) => { task.order = index; });
    saveTasks(); renderTasks();
  }
  function editTask(id) {
    const task = state.tasks.find(item => item.id === id); if (task) openModal(task);
  }
  function deleteTask(id) {
    const task = state.tasks.find(item => item.id === id); if (!task) return;
    if (!window.confirm(`Delete “${task.title}”? This cannot be undone.`)) return;
    state.tasks = state.tasks.filter(item => item.id !== id); saveTasks(); renderTasks(); showToast('Task deleted');
  }
  function toggleTaskStatus(id) {
    const task = state.tasks.find(item => item.id === id); if (!task) return;
    task.completed = !task.completed;
    if (task.completed && task.recurrence !== 'none') {
      const sourceDate = new Date(`${task.dueDate || todayString()}T12:00:00`);
      const nextDue = new Date(sourceDate);
      if (task.recurrence === 'daily') nextDue.setDate(nextDue.getDate() + 1);
      if (task.recurrence === 'weekly') nextDue.setDate(nextDue.getDate() + 7);
      if (task.recurrence === 'monthly') {
        const day = sourceDate.getDate();
        nextDue.setDate(1); nextDue.setMonth(nextDue.getMonth() + 1);
        const lastDay = new Date(nextDue.getFullYear(), nextDue.getMonth() + 1, 0).getDate();
        nextDue.setDate(Math.min(day, lastDay));
      }
      const dueDate = `${nextDue.getFullYear()}-${String(nextDue.getMonth() + 1).padStart(2, '0')}-${String(nextDue.getDate()).padStart(2, '0')}`;
      const nextOrder = state.tasks.reduce((max, item) => Math.max(max, item.order), -1) + 1;
      state.tasks.push(safeTask({ title: task.title, description: task.description, priority: task.priority, category: task.category, dueDate, recurrence: task.recurrence, id: newId(), completed: false, createdAt: new Date().toISOString(), order: nextOrder }));
      saveTasks(); renderTasks(); showToast('Completed — next occurrence added'); return;
    }
    saveTasks(); renderTasks(); showToast(task.completed ? 'Task completed — nice work!' : 'Task marked as pending');
  }
  $('#taskForm').addEventListener('submit', event => {
    event.preventDefault(); const title = $('#taskTitle').value.trim(); if (!title) { $('#taskTitle').focus(); return; }
    const details = { title, description: $('#taskDescription').value.trim(), priority: $('#taskPriority').value, category: $('#taskCategory').value, dueDate: $('#taskDueDate').value, recurrence: $('#taskRecurrence').value };
    const id = $('#taskId').value;
    if (id) { const index = state.tasks.findIndex(task => task.id === id); if (index >= 0) state.tasks[index] = safeTask({ ...state.tasks[index], ...details }); saveTasks(); renderTasks(); showToast('Changes saved'); }
    else addTask(details);
    closeModal();
  });
  $('#quickAddForm').addEventListener('submit', event => {
    event.preventDefault();
    const title = $('#quickAddTitle').value.trim();
    if (!title) { $('#quickAddTitle').focus(); return; }
    let dueDate = '';
    if (state.view === 'today') dueDate = todayString();
    if (state.view === 'upcoming') { const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); dueDate = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`; }
    addTask({ title, description: '', priority: 'medium', category: 'Personal', dueDate, recurrence: 'none' });
    $('#quickAddTitle').value = '';
    $('#quickAddTitle').focus();
  });
  $('#createListForm').addEventListener('submit', event => {
    event.preventDefault();
    const name = $('#newListName').value.trim();
    if (!name) { $('#newListName').focus(); return; }
    const existing = state.lists.find(list => list.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    if (existing) { state.activeListId = existing.id; $('#newListName').value = ''; renderLists(); showToast('That list already exists'); return; }
    const list = { id: newId(), name: name.slice(0, 50), items: [] };
    state.lists.unshift(list); state.activeListId = list.id; $('#newListName').value = ''; saveLists(); renderTasks(); showToast(`${list.name} list created`);
  });
  $('#addListItemForm').addEventListener('submit', event => {
    event.preventDefault();
    const list = state.lists.find(item => item.id === state.activeListId);
    const title = $('#newListItem').value.trim();
    if (!list || !title) { $('#newListItem').focus(); return; }
    list.items.unshift({ id: newId(), title: title.slice(0, 120), completed: false, createdAt: new Date().toISOString() });
    $('#newListItem').value = ''; saveLists(); renderLists(); $('#newListItem').focus();
  });
  $('#deleteListButton').addEventListener('click', () => {
    const list = state.lists.find(item => item.id === state.activeListId);
    if (!list || !window.confirm(`Delete the “${list.name}” list and its items?`)) return;
    state.lists = state.lists.filter(item => item.id !== list.id); state.activeListId = state.lists[0]?.id || null; saveLists(); renderTasks(); showToast('List deleted');
  });
  $('#dashboardListsButton').addEventListener('click', () => {
    state.view = 'lists'; state.filter = 'all';
    document.querySelectorAll('.nav-item').forEach(nav => nav.classList.toggle('active', nav.dataset.view === 'lists'));
    $('#sidebar').classList.remove('open'); renderTasks();
  });
  $('#calendarPrev').addEventListener('click', () => { state.calendarMonth = new Date(state.calendarMonth.getFullYear(), state.calendarMonth.getMonth() - 1, 1); renderCalendar(); });
  $('#calendarNext').addEventListener('click', () => { state.calendarMonth = new Date(state.calendarMonth.getFullYear(), state.calendarMonth.getMonth() + 1, 1); renderCalendar(); });
  $('#calendarToday').addEventListener('click', () => { state.selectedCalendarDate = todayString(); state.calendarMonth = new Date(); state.calendarMonth.setDate(1); renderCalendar(); });
  $('#calendarOpenTaskModal').addEventListener('click', () => openModal(null, state.selectedCalendarDate));
  $('#calendarQuickAdd').addEventListener('submit', event => {
    event.preventDefault(); const title = $('#calendarTaskTitle').value.trim();
    if (!title) { $('#calendarTaskTitle').focus(); return; }
    addTask({ title, description: '', priority: 'medium', category: 'Personal', dueDate: state.selectedCalendarDate, recurrence: 'none' });
    $('#calendarTaskTitle').value = ''; renderCalendar(); $('#calendarTaskTitle').focus();
  });
  $('#addTaskButton').addEventListener('click', () => openModal());
  $('#closeModal').addEventListener('click', closeModal); $('#cancelModal').addEventListener('click', closeModal);
  modal.addEventListener('click', event => { if (event.target === modal) closeModal(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !modal.hidden) closeModal(); });
  $('#searchInput').addEventListener('input', event => { state.search = event.target.value.trim(); renderTasks(); });
  const sortBox = $('#sortBox');
  const sortTrigger = $('#sortTrigger');
  const sortMenu = $('#sortMenu');
  const sortSelect = $('#sortSelect');
  sortSelect.value = state.sort;
  const sortOptions = [...sortMenu.querySelectorAll('.sort-option')];
  function closeSortMenu(focusTrigger = false) {
    sortMenu.hidden = true;
    sortTrigger.setAttribute('aria-expanded', 'false');
    if (focusTrigger) sortTrigger.focus();
  }
  function syncSortMenu() {
    const selected = sortOptions.find(option => option.dataset.sort === sortSelect.value);
    $('#sortLabel').textContent = selected ? selected.textContent : 'Newest first';
    sortOptions.forEach(option => {
      const active = option.dataset.sort === sortSelect.value;
      option.setAttribute('aria-selected', String(active));
      option.classList.toggle('selected', active);
    });
  }
  sortTrigger.addEventListener('click', () => {
    const opening = sortMenu.hidden;
    sortMenu.hidden = !opening;
    sortTrigger.setAttribute('aria-expanded', String(opening));
    if (opening) sortOptions.find(option => option.dataset.sort === sortSelect.value)?.focus();
  });
  sortOptions.forEach((option, index) => {
    option.addEventListener('click', () => {
      sortSelect.value = option.dataset.sort;
      sortSelect.dispatchEvent(new Event('change', { bubbles: true }));
      closeSortMenu(true);
    });
    option.addEventListener('keydown', event => {
      let next = index;
      if (event.key === 'ArrowDown') next = (index + 1) % sortOptions.length;
      else if (event.key === 'ArrowUp') next = (index - 1 + sortOptions.length) % sortOptions.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = sortOptions.length - 1;
      else if (event.key === 'Escape') { event.preventDefault(); closeSortMenu(true); return; }
      else if (event.key === 'Tab') { closeSortMenu(); return; }
      else return;
      event.preventDefault(); sortOptions[next].focus();
    });
  });
  document.addEventListener('click', event => { if (!sortBox.contains(event.target) && !sortMenu.hidden) closeSortMenu(); });
  sortSelect.addEventListener('change', event => {
    state.sort = SORT_OPTIONS.includes(event.target.value) ? event.target.value : 'newest';
    try { localStorage.setItem(SORT_KEY, state.sort); } catch {}
    syncSortMenu(); renderTasks();
  });
  syncSortMenu();
  document.querySelectorAll('.filter-tab').forEach(tab => tab.addEventListener('click', () => { state.filter = tab.dataset.filter; document.querySelectorAll('.filter-tab').forEach(item => item.classList.toggle('selected', item === tab)); renderTasks(); }));
  document.querySelectorAll('.nav-item').forEach(item => item.addEventListener('click', () => { state.view = item.dataset.view; state.filter = 'all'; document.querySelectorAll('.nav-item').forEach(nav => nav.classList.toggle('active', nav === item)); document.querySelectorAll('.filter-tab').forEach(tab => tab.classList.toggle('selected', tab.dataset.filter === 'all')); $('#sidebar').classList.remove('open'); renderTasks(); }));
  $('#clearFilters').addEventListener('click', () => { state.view = 'dashboard'; state.filter = 'all'; state.search = ''; state.sort = 'newest'; $('#searchInput').value = ''; $('#sortSelect').value = 'newest'; try { localStorage.setItem(SORT_KEY, state.sort); } catch {} syncSortMenu(); document.querySelectorAll('.nav-item').forEach(nav => nav.classList.toggle('active', nav.dataset.view === 'dashboard')); document.querySelectorAll('.filter-tab').forEach(tab => tab.classList.toggle('selected', tab.dataset.filter === 'all')); renderTasks(); });
  $('#themeToggle').addEventListener('click', () => { const dark = !document.body.classList.contains('dark'); document.body.classList.toggle('dark', dark); try { localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light'); } catch {} updateThemeLabel(dark); });
  function updateThemeLabel(dark) { $('#themeLabel').textContent = dark ? 'Light appearance' : 'Dark appearance'; $('#themeIcon').textContent = dark ? '☀' : '☾'; }
  $('#mobileMenu').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  document.addEventListener('click', event => { if (window.innerWidth <= 820 && $('#sidebar').classList.contains('open') && !$('#sidebar').contains(event.target) && !$('#mobileMenu').contains(event.target)) $('#sidebar').classList.remove('open'); });
  $('#helpButton').addEventListener('click', () => window.alert('Daymark keeps your tasks and theme saved in this browser. Add tasks, set a due date, and mark each one complete as you go.'));
  function updateHeaderTime() {
    const now = new Date();
    $('#headerDate').textContent = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }).format(now);
    const hour = now.getHours();
    $('#greeting').firstChild.textContent = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  }
  updateHeaderTime();
  window.setInterval(updateHeaderTime, 60_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) updateHeaderTime(); });
  try { const savedTheme = localStorage.getItem(THEME_KEY); document.body.classList.toggle('dark', savedTheme === 'dark'); updateThemeLabel(savedTheme === 'dark'); } catch { updateThemeLabel(false); }
  loadTasks(); loadLists(); renderTasks();
})();
