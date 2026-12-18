
import { useEffect, useState } from 'react';
import {
  Server,
  Plus,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Copy,
  KeyRound,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function Services() {
  const { isAdmin, isDevOps } = useAuth();
  const canManageServices = isAdmin || isDevOps;

  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [heartbeatToken, setHeartbeatToken] = useState('');
  const [tokenMessage, setTokenMessage] = useState(
    'Service registered successfully!'
  );
  const [rotatingServiceId, setRotatingServiceId] = useState(null);

  const [form, setForm] = useState({
    name: '',
    description: '',
    heartbeatIntervalSeconds: 60,
    heartbeatTimeoutSeconds: 120,
  });

  const loadServices = async () => {
    setError('');

    try {
      const response = await api.get('/services');
      setServices(response.data.services || []);
    } catch (err) {
      setError(
        err.response?.data?.message || 'Unable to load services.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const fetchServices = async () => {
      try {
        const response = await api.get('/services');

        if (!cancelled) {
          setServices(response.data.services || []);
          setError('');
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message || 'Unable to load services.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchServices();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: name.includes('Seconds') ? Number(value) : value,
    }));
  };

  const handleCreate = async (event) => {
    event.preventDefault();

    setError('');
    setHeartbeatToken('');
    setSaving(true);

    try {
      const response = await api.post('/services', form);

      setServices((previous) =>
        [...previous, response.data.service].sort((a, b) =>
          a.name.localeCompare(b.name)
        )
      );

      setHeartbeatToken(response.data.heartbeatToken);
      setTokenMessage('Service registered successfully!');
      setShowForm(false);

      setForm({
        name: '',
        description: '',
        heartbeatIntervalSeconds: 60,
        heartbeatTimeoutSeconds: 120,
      });
    } catch (err) {
      setError(
        err.response?.data?.message || 'Unable to register service.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRotateToken = async (service) => {
    const confirmed = window.confirm(
      `Rotate heartbeat token for ${service.name}? The old token will stop working.`
    );

    if (!confirmed) return;

    setError('');
    setHeartbeatToken('');
    setRotatingServiceId(service._id);

    try {
      const response = await api.post(
        `/services/${service._id}/heartbeat-token`
      );

      setHeartbeatToken(response.data.heartbeatToken);
      setTokenMessage('Heartbeat token rotated successfully!');
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Unable to rotate heartbeat token.'
      );
    } finally {
      setRotatingServiceId(null);
    }
  };

  const copyToken = async () => {
    try {
      await navigator.clipboard.writeText(heartbeatToken);
    } catch {
      setError(
        'Unable to copy token. Please select and copy it manually.'
      );
    }
  };

  const handleRefresh = () => {
    setLoading(true);
    loadServices();
  };

  return (
    <section className="services-page">
      <header className="services-header">
        <div>
          <h1>Services</h1>
          <p>Register and monitor your infrastructure services.</p>
        </div>

        <div className="services-actions">
          <button
            type="button"
            className="refresh-button"
            onClick={handleRefresh}
            disabled={loading}
          >
            <RefreshCw size={16} />
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>

          {canManageServices && (
            <button
              type="button"
              className="add-service-button"
              onClick={() => {
                setHeartbeatToken('');
                setShowForm(!showForm);
              }}
            >
              <Plus size={17} />
              Add Service
            </button>
          )}
        </div>
      </header>

      {error && (
        <div className="dashboard-error" role="alert">
          {error}
        </div>
      )}

      {heartbeatToken && (
        <section className="token-panel">
          <div className="token-heading">
            <KeyRound size={20} />
            <div>
              <h3>{tokenMessage}</h3>
              <p>
                Copy this heartbeat token now. It won't be displayed again.
              </p>
            </div>
          </div>

          <div className="token-value">
            <code>{heartbeatToken}</code>
            <button
              type="button"
              onClick={copyToken}
              aria-label="Copy heartbeat token"
            >
              <Copy size={17} />
            </button>
          </div>

          <button
            type="button"
            className="dismiss-token"
            onClick={() => setHeartbeatToken('')}
          >
            I've saved the token
          </button>
        </section>
      )}

      {showForm && canManageServices && (
        <section className="service-form-panel">
          <h2>Register New Service</h2>

          <form onSubmit={handleCreate}>
            <label htmlFor="service-name">Service Name</label>
            <input
              id="service-name"
              name="name"
              value={form.name}
              onChange={handleChange}
              placeholder="e.g. Payment API"
              maxLength={100}
              required
            />

            <label htmlFor="service-description">Description</label>
            <textarea
              id="service-description"
              name="description"
              value={form.description}
              onChange={handleChange}
              placeholder="Describe what this service does..."
              maxLength={500}
              rows={3}
            />

            <div className="heartbeat-fields">
              <div>
                <label htmlFor="heartbeat-interval">
                  Heartbeat Interval (seconds)
                </label>
                <input
                  id="heartbeat-interval"
                  type="number"
                  name="heartbeatIntervalSeconds"
                  min="10"
                  max="3600"
                  value={form.heartbeatIntervalSeconds}
                  onChange={handleChange}
                  required
                />
              </div>

              <div>
                <label htmlFor="heartbeat-timeout">
                  Heartbeat Timeout (seconds)
                </label>
                <input
                  id="heartbeat-timeout"
                  type="number"
                  name="heartbeatTimeoutSeconds"
                  min="20"
                  max="86400"
                  value={form.heartbeatTimeoutSeconds}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="cancel-button"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="add-service-button"
                disabled={saving}
              >
                {saving ? 'Registering...' : 'Register Service'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="services-table-panel">
        <div className="services-table-heading">
          <h2>Registered Services</h2>
          <span>
            {services.length}{' '}
            {services.length === 1 ? 'service' : 'services'}
          </span>
        </div>

        {loading ? (
          <p className="empty-state">Loading services...</p>
        ) : services.length === 0 ? (
          <div className="services-empty">
            <Server size={35} />
            <h3>No services registered</h3>
            <p>
              Register your first infrastructure service to get started.
            </p>
          </div>
        ) : (
          <div className="services-list">
            {services.map((service) => {
              const healthy =
                service.status?.toLowerCase() === 'healthy';

              return (
                <article
                  className="managed-service-row"
                  key={service._id}
                >
                  <div className="managed-service-info">
                    <Server size={21} />
                    <div>
                      <strong>{service.name}</strong>
                      <p>
                        {service.description || 'No description'}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`status-pill ${
                      healthy ? 'status-healthy' : 'status-down'
                    }`}
                  >
                    {healthy ? (
                      <CheckCircle2 size={13} />
                    ) : (
                      <XCircle size={13} />
                    )}
                    {service.status || 'Unknown'}
                  </span>

                  {canManageServices && (
                    <button
                      type="button"
                      className="rotate-token-button"
                      onClick={() => handleRotateToken(service)}
                      disabled={rotatingServiceId === service._id}
                    >
                      <KeyRound size={15} />
                      {rotatingServiceId === service._id
                        ? 'Rotating...'
                        : 'Rotate Token'}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}
