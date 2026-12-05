const { useCallback, useEffect, useRef, useState } = React;

const STATUSES = ['Новая', 'В работе', 'Выполнена'];
const PRIORITIES = ['Низкий', 'Средний', 'Высокий'];

async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  if (response.status === 204) return null;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = body.detail;
    const message = Array.isArray(detail)
      ? detail.map((item) => item.msg).join('. ')
      : detail;
    throw new Error(message || 'Не удалось выполнить запрос.');
  }
  return body;
}

function formatDate(value) {
  if (!value) return 'Без срока';
  return new Date(value + 'T00:00:00').toLocaleDateString('ru-RU', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function statusBadge(status) {
  if (status === 'Выполнена') return 'text-bg-success';
  if (status === 'В работе') return 'text-bg-warning';
  return 'text-bg-primary';
}

function priorityBadge(priority) {
  if (priority === 'Высокий') return 'text-bg-danger';
  if (priority === 'Низкий') return 'text-bg-secondary';
  return 'text-bg-info';
}

function TaskModal({ show, task, onClose, onSaved, onError }) {
  const modalRef = useRef(null);
  const formRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const element = modalRef.current;
    const modal = new window.bootstrap.Modal(element, { backdrop: 'static' });
    const closeAfterHide = () => onClose();
    element.addEventListener('hidden.bs.modal', closeAfterHide);
    return () => {
      element.removeEventListener('hidden.bs.modal', closeAfterHide);
      modal.dispose();
    };
  }, [onClose]);

  useEffect(() => {
    const modal = window.bootstrap.Modal.getInstance(modalRef.current);
    if (show) {
      setFormError('');
      if (formRef.current) formRef.current.reset();
      modal.show();
    } else {
      modal.hide();
    }
  }, [show, task]);

  async function submitTask(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;

    const values = new FormData(form);
    const dueDate = values.get('due_date');
    if (!dueDate || Number.isNaN(Date.parse(dueDate + 'T00:00:00'))) {
      setFormError('Укажите корректный срок выполнения.');
      return;
    }
    const payload = {
      title: String(values.get('title')).trim(),
      description: String(values.get('description')).trim(),
      due_date: dueDate,
      priority: values.get('priority'),
      status: values.get('status'),
    };
    if (!payload.title) {
      setFormError('Введите название задачи.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const url = task ? '/api/tasks/' + task.id : '/api/tasks';
      await apiRequest(url, {
        method: task ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      onSaved();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal fade" tabIndex="-1" aria-hidden="true" ref={modalRef}>
      <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable">
        <div className="modal-content">
          <form key={task?.id || 'new'} ref={formRef} onSubmit={submitTask}>
            <div className="modal-header">
              <h2 className="modal-title fs-5">{task ? 'Редактировать задачу' : 'Новая задача'}</h2>
              <button type="button" className="btn-close" data-bs-dismiss="modal" aria-label="Закрыть"></button>
            </div>
            <div className="modal-body">
              <div className="mb-3">
                <label className="form-label" htmlFor="task-title">Название *</label>
                <input className="form-control" id="task-title" name="title" required maxLength="200" defaultValue={task?.title || ''} />
              </div>
              <div className="mb-3">
                <label className="form-label" htmlFor="task-description">Описание</label>
                <textarea className="form-control" id="task-description" name="description" rows="3" maxLength="5000" defaultValue={task?.description || ''}></textarea>
              </div>
              <div className="row g-3 mb-3">
                <div className="col-sm-6">
                  <label className="form-label" htmlFor="task-due-date">Срок выполнения *</label>
                  <input className="form-control" id="task-due-date" name="due_date" type="date" required defaultValue={task?.due_date || ''} />
                </div>
                <div className="col-sm-6">
                  <label className="form-label" htmlFor="task-priority">Приоритет</label>
                  <select className="form-select" id="task-priority" name="priority" defaultValue={task?.priority || 'Средний'}>
                    {PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}
                  </select>
                </div>
              </div>
              <div className="mb-3">
                <label className="form-label" htmlFor="task-status">Статус</label>
                <select className="form-select" id="task-status" name="status" defaultValue={task?.status || 'Новая'}>
                  {STATUSES.map((status) => <option key={status}>{status}</option>)}
                </select>
              </div>
              {formError && <div className="alert alert-danger mb-0" role="alert">{formError}</div>}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-outline-secondary" data-bs-dismiss="modal">Отмена</button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Сохранение…' : 'Сохранить'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

function TaskRow({ task, onEdit, onDelete }) {
  return (
    <article className="list-group-item py-3">
      <div className="row align-items-center g-3">
        <div className="col-12 col-lg">
          <h3 className="h6 mb-1 text-break">{task.title}</h3>
          {task.description && <p className="text-body-secondary small mb-0">{task.description}</p>}
        </div>
        <div className="col-6 col-lg-auto"><span className="small text-body-secondary">{formatDate(task.due_date)}</span></div>
        <div className="col-6 col-lg-auto"><span className={'badge ' + statusBadge(task.status)}>{task.status}</span></div>
        <div className="col-6 col-lg-auto"><span className={'badge ' + priorityBadge(task.priority)}>{task.priority}</span></div>
        <div className="col-6 col-lg-auto d-flex justify-content-end gap-2">
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => onEdit(task)}>Изменить</button>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => onDelete(task)}>Удалить</button>
        </div>
      </div>
    </article>
  );
}

function KanbanBoard({ tasks, onEdit, onDelete, onMove }) {
  function dropTask(event, status) {
    event.preventDefault();
    const taskId = Number(event.dataTransfer.getData('text/plain'));
    if (taskId) onMove(taskId, status);
  }

  return (
    <div className="row g-3">
      {STATUSES.map((status) => {
        const columnTasks = tasks.filter((task) => task.status === status);
        return (
          <section className="col-12 col-md-4" key={status} aria-label={status}>
            <div className="card h-100 bg-body-secondary">
              <div className="card-header d-flex align-items-center justify-content-between">
                <h3 className="h6 mb-0">{status}</h3>
                <span className="badge text-bg-light">{columnTasks.length}</span>
              </div>
              <div
                className="card-body"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => dropTask(event, status)}
              >
                {columnTasks.length ? columnTasks.map((task) => (
                  <article
                    className="card shadow-sm mb-3"
                    key={task.id}
                    draggable="true"
                    onDragStart={(event) => event.dataTransfer.setData('text/plain', String(task.id))}
                  >
                    <div className="card-body">
                      <h4 className="h6 text-break">{task.title}</h4>
                      {task.description && <p className="small text-body-secondary">{task.description}</p>}
                      <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
                        <span className={'badge ' + priorityBadge(task.priority)}>{task.priority}</span>
                        <span className="small text-body-secondary">{formatDate(task.due_date)}</span>
                      </div>
                      <div className="d-flex justify-content-end gap-2">
                        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => onEdit(task)}>Изменить</button>
                        <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => onDelete(task)}>Удалить</button>
                      </div>
                    </div>
                  </article>
                )) : (
                  <p className="border rounded text-center text-body-secondary small py-4 mb-0">Перетащите задачу сюда</p>
                )}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

function App() {
  const [tasks, setTasks] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [editingTask, setEditingTask] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [view, setView] = useState('list');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (priorityFilter) params.set('priority', priorityFilter);
      setTasks(await apiRequest('/api/tasks?' + params.toString()));
      setError('');
    } catch (cause) {
      setError('Не удалось загрузить задачи: ' + cause.message);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, priorityFilter]);

  useEffect(() => {
    const timer = window.setTimeout(loadTasks, search ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [loadTasks, search]);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setEditingTask(null);
  }, []);

  function startCreate() {
    setEditingTask(null);
    setModalOpen(true);
  }

  function startEdit(task) {
    setEditingTask(task);
    setModalOpen(true);
  }

  async function deleteTask(task) {
    if (!window.confirm('Удалить задачу «' + task.title + '»?')) return;
    try {
      await apiRequest('/api/tasks/' + task.id, { method: 'DELETE' });
      await loadTasks();
    } catch (cause) {
      setError('Не удалось удалить задачу: ' + cause.message);
    }
  }

  async function saveComplete() {
    setModalOpen(false);
    setEditingTask(null);
    await loadTasks();
  }

  async function moveTask(taskId, status) {
    const task = tasks.find((item) => item.id === taskId);
    if (!task || task.status === status) return;
    try {
      await apiRequest('/api/tasks/' + task.id, {
        method: 'PUT',
        body: JSON.stringify({ ...task, status }),
      });
      await loadTasks();
    } catch (cause) {
      setError('Не удалось переместить задачу: ' + cause.message);
    }
  }

  return (
    <main className="container py-4 py-lg-5">
      <header className="d-flex flex-wrap align-items-center justify-content-between gap-3 border-bottom pb-3 mb-4">
        <a className="navbar-brand fw-bold" href="/">Мои задачи</a>
        <button type="button" className="btn btn-primary" onClick={startCreate}>＋ Новая задача</button>
      </header>
      <section className="row align-items-end g-3 mb-4">
        <div className="col">
          <p className="text-primary text-uppercase small fw-semibold mb-2">Личный планировщик</p>
          <h1 className="display-5 fw-bold mb-2">Менеджер задач</h1>
          <p className="text-body-secondary mb-0">Создавайте задачи и отслеживайте свой прогресс.</p>
        </div>
        <div className="col-auto">
          <div className="card shadow-sm"><div className="card-body">
            <strong className="fs-3 d-block">{tasks.filter((task) => task.status !== 'Выполнена').length}</strong>
            <span className="text-body-secondary small">активных задач</span>
          </div></div>
        </div>
      </section>
      <section className="card shadow-sm" aria-labelledby="tasks-heading">
        <div className="card-body p-3 p-lg-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
            <div>
              <h2 className="h5 mb-1" id="tasks-heading">Ваши задачи</h2>
              <p className="text-body-secondary small mb-0">Запланированное — в одном месте</p>
            </div>
            <div className="btn-group" role="group" aria-label="Вид задач">
              <button type="button" className={'btn ' + (view === 'list' ? 'btn-primary' : 'btn-outline-primary')} aria-pressed={view === 'list'} onClick={() => setView('list')}>Список</button>
              <button type="button" className={'btn ' + (view === 'board' ? 'btn-primary' : 'btn-outline-primary')} aria-pressed={view === 'board'} onClick={() => setView('board')}>Kanban</button>
            </div>
          </div>
          <div className="row g-2 mb-3" aria-label="Поиск и фильтрация задач">
            <div className="col-12 col-md">
              <input className="form-control" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Найти по названию" aria-label="Поиск по названию" />
            </div>
            <div className="col-6 col-md-auto">
              <select className="form-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Фильтр по статусу">
                <option value="">Все статусы</option>
                {STATUSES.map((status) => <option key={status}>{status}</option>)}
              </select>
            </div>
            <div className="col-6 col-md-auto">
              <select className="form-select" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)} aria-label="Фильтр по приоритету">
                <option value="">Все приоритеты</option>
                {PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}
              </select>
            </div>
          </div>
          {error && <div className="alert alert-danger" role="alert">{error}</div>}
          {loading ? (
            <div className="d-flex justify-content-center py-5"><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Загрузка…</span></div></div>
          ) : tasks.length ? view === 'list' ? (
            <div className="list-group list-group-flush">
              {tasks.map((task) => <TaskRow key={task.id} task={task} onEdit={startEdit} onDelete={deleteTask} />)}
            </div>
          ) : (
            <KanbanBoard tasks={tasks} onEdit={startEdit} onDelete={deleteTask} onMove={moveTask} />
          ) : (
            <div className="text-center text-body-secondary py-5">
              <h3 className="h6 text-body">Пока нет задач</h3>
              <p className="mb-0">Добавьте первую задачу, чтобы начать планировать.</p>
            </div>
          )}
        </div>
      </section>
      <footer className="text-center small text-body-secondary py-4">
        Данные хранятся в SQLite · <a href="/docs" target="_blank" rel="noreferrer">Документация API</a>
      </footer>
      <TaskModal show={modalOpen} task={editingTask} onClose={closeModal} onSaved={saveComplete} />
    </main>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
