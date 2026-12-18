
import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Plus,
  RefreshCw,
  Pencil,
  Trash2,
  X,
  Save,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

const emptyForm = {
  title: '',
  content: '',
  serviceId: '',
  incidentId: '',
};

function getId(value) {
  if (!value) return '';
  return typeof value === 'object'
    ? String(value._id || value.id || '')
    : String(value);
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString();
}

export default function Runbooks() {
  const { user } = useAuth();
  const role = user?.role?.toLowerCase();

  const canManage =
    role === 'admin' ||
    role === 'devops' ||
    role === 'devops engineer';

  const [runbooks, setRunbooks] = useState([]);
  const [services, setServices] = useState([]);
  const [incidents, setIncidents] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState(emptyForm);

  const loadData = useCallback(async (quiet = false) => {
    if (quiet) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError('');

    try {
      const [runbookResponse, serviceResponse, incidentResponse] =
        await Promise.all([
          api.get('/runbooks'),
          api.get('/services'),
          api.get('/incidents'),
        ]);

      setRunbooks(runbookResponse.data.runbooks || []);
      setServices(serviceResponse.data.services || []);
      setIncidents(incidentResponse.data.incidents || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Unable to load runbooks.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
  let cancelled = false;

  const fetchInitialData = async () => {
    try {
      const [runbookResponse, serviceResponse, incidentResponse] =
        await Promise.all([
          api.get('/runbooks'),
          api.get('/services'),
          api.get('/incidents'),
        ]);

      if (cancelled) return;

      setRunbooks(runbookResponse.data.runbooks || []);
      setServices(serviceResponse.data.services || []);
      setIncidents(incidentResponse.data.incidents || []);
      setError('');
    } catch (err) {
      if (!cancelled) {
        setError(
          err.response?.data?.message ||
            'Unable to load runbooks.'
        );
      }
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  };

  fetchInitialData();

  return () => {
    cancelled = true;
  };
}, []);

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const openCreateForm = () => {
    setEditingId('');
    setForm(emptyForm);
    setError('');
    setNotice('');
    setShowForm(true);
  };

  const openEditForm = (runbook) => {
    setEditingId(runbook._id);
    setForm({
      title: runbook.title || '',
      content: runbook.content || '',
      serviceId: getId(runbook.service),
      incidentId: getId(runbook.incidentId),
    });
    setError('');
    setNotice('');
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId('');
    setForm(emptyForm);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.title.trim() || !form.content.trim()) {
      setError('Title and instructions are required.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');

    const payload = {
      title: form.title.trim(),
      content: form.content.trim(),
      serviceId: form.serviceId || null,
      incidentId: form.incidentId || null,
    };

    try {
      if (editingId) {
        await api.patch(`/runbooks/${editingId}`, payload);
        setNotice('Runbook updated successfully.');
      } else {
        await api.post('/runbooks', payload);
        setNotice('Runbook created successfully.');
      }

      closeForm();
      await loadData(true);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Unable to save this runbook.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (runbook) => {
    const confirmed = window.confirm(
      `Delete "${runbook.title}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    setDeletingId(runbook._id);
    setError('');
    setNotice('');

    try {
      await api.delete(`/runbooks/${runbook._id}`);
      setNotice('Runbook deleted successfully.');
      await loadData(true);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Unable to delete this runbook.'
      );
    } finally {
      setDeletingId('');
    }
  };

  const getServiceName = (service) => {
    const serviceId = getId(service);

    return (
      service?.name ||
      services.find((item) => String(item._id) === serviceId)?.name ||
      'All services'
    );
  };

  const getIncidentLabel = (incidentId) => {
    const id = getId(incidentId);

    if (!id) return 'General procedure';

    const incident = incidents.find(
      (item) => String(item._id) === id
    );

    if (!incident) return `Incident ${id.slice(-8)}`;

    const serviceName = getServiceName(incident.service);

    return `${serviceName} · ${incident.status}`;
  };

  return (
    <section className="dashboard-content runbooks-page">
      <div className="welcome-row">
        <div>
          <h1>Runbooks</h1>
          <p>
            Operational procedures and troubleshooting instructions
            for your infrastructure.
          </p>
        </div>

        <div className="runbooks-header-actions">
          <button
            type="button"
            className="refresh-button"
            onClick={() => loadData(true)}
            disabled={refreshing}
          >
            <RefreshCw
              size={16}
              className={refreshing ? 'spin' : ''}
            />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>

          {canManage && (
            <button
              type="button"
              className="primary-button"
              onClick={openCreateForm}
            >
              <Plus size={17} />
              Create Runbook
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="dashboard-error" role="alert">
          {error}
        </div>
      )}

      {notice && (
        <div className="success-message" role="status">
          {notice}
        </div>
      )}

      {!canManage && (
        <div className="permission-note">
          You have read-only access to runbooks.
        </div>
      )}

      {showForm && canManage && (
        <section className="panel runbook-form-panel">
          <div className="panel-header">
            <div className="panel-heading">
              <h2>
                {editingId ? 'Edit Runbook' : 'Create Runbook'}
              </h2>
              <p>
                Add clear instructions for handling operational tasks.
              </p>
            </div>

            <button
              type="button"
              className="icon-button"
              onClick={closeForm}
              aria-label="Close form"
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="runbook-form">
            <label>
              Runbook title
              <input
                type="text"
                name="title"
                value={form.title}
                onChange={updateField}
                placeholder="e.g. Payment API outage recovery"
                maxLength={150}
                required
              />
            </label>

            <label>
              Instructions
              <textarea
                name="content"
                value={form.content}
                onChange={updateField}
                placeholder="1. Check service health...&#10;2. Review application logs...&#10;3. Restart the service if required..."
                rows={9}
                maxLength={10000}
                required
              />
              <span className="runbook-character-count">
                {form.content.length}/10000 characters
              </span>
            </label>

            <div className="runbook-form-grid">
              <label>
                Related service
                <select
                  name="serviceId"
                  value={form.serviceId}
                  onChange={updateField}
                >
                  <option value="">No specific service</option>
                  {services.map((service) => (
                    <option key={service._id} value={service._id}>
                      {service.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Related incident
                <select
                  name="incidentId"
                  value={form.incidentId}
                  onChange={updateField}
                >
                  <option value="">No specific incident</option>
                  {incidents.map((incident) => (
                    <option key={incident._id} value={incident._id}>
                      {getServiceName(incident.service)} ·{' '}
                      {incident.status} · {incident._id.slice(-8)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="runbook-form-actions">
              <button
                type="button"
                className="cancel-button"
                onClick={closeForm}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="primary-button"
                disabled={saving}
              >
                <Save size={16} />
                {saving
                  ? 'Saving...'
                  : editingId
                    ? 'Update Runbook'
                    : 'Create Runbook'}
              </button>
            </div>
          </form>
        </section>
      )}

      <div className="runbooks-summary">
        <div className="runbooks-summary-icon">
          <BookOpen size={21} />
        </div>
        <div>
          <strong>{runbooks.length}</strong>
          <span>Total runbooks</span>
        </div>
      </div>

      {loading ? (
        <section className="panel">
          <p className="empty-state">Loading runbooks...</p>
        </section>
      ) : runbooks.length === 0 ? (
        <section className="panel runbooks-empty">
          <BookOpen size={38} />
          <h2>No runbooks yet</h2>
          <p>
            Create operational guides to help your team respond to
            incidents consistently.
          </p>
          {canManage && (
            <button
              type="button"
              className="primary-button"
              onClick={openCreateForm}
            >
              <Plus size={16} />
              Create your first runbook
            </button>
          )}
        </section>
      ) : (
        <div className="runbook-list">
          {runbooks.map((runbook) => (
            <article className="panel runbook-card" key={runbook._id}>
              <div className="runbook-card-header">
                <div className="runbook-card-title">
                  <span className="runbook-icon">
                    <BookOpen size={19} />
                  </span>
                  <div>
                    <h2>{runbook.title}</h2>
                    <span className="runbook-date">
                      Updated {formatDate(runbook.updatedAt)}
                    </span>
                  </div>
                </div>

                {canManage && (
                  <div className="runbook-card-actions">
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => openEditForm(runbook)}
                      aria-label={`Edit ${runbook.title}`}
                    >
                      <Pencil size={16} />
                    </button>

                    <button
                      type="button"
                      className="icon-button danger"
                      onClick={() => handleDelete(runbook)}
                      disabled={deletingId === runbook._id}
                      aria-label={`Delete ${runbook.title}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                )}
              </div>

              <div className="runbook-tags">
                <span>{getServiceName(runbook.service)}</span>
                <span>
                  {getIncidentLabel(runbook.incidentId)}
                </span>
              </div>

              <pre className="runbook-content">
                {runbook.content}
              </pre>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
