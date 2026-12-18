
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle,
  Clock,
  RefreshCw,
  Server,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

export default function Dashboard() {
  const { user } = useAuth();

  const [services, setServices] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      setError('');

      const [servicesResponse, incidentsResponse] = await Promise.all([
        api.get('/services'),
        api.get('/incidents'),
      ]);

      const servicesData = servicesResponse.data;
      const incidentsData = incidentsResponse.data;

      setServices(
        Array.isArray(servicesData)
          ? servicesData
          : servicesData.services || []
      );

      setIncidents(
        Array.isArray(incidentsData)
          ? incidentsData
          : incidentsData.incidents || []
      );
    } catch (err) {
      console.error('Failed to load dashboard:', err);
      setError(
        err.response?.data?.message ||
          'Unable to load dashboard data. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const fetchDashboard = async () => {
      try {
        const [servicesResponse, incidentsResponse] = await Promise.all([
          api.get('/services'),
          api.get('/incidents'),
        ]);

        if (cancelled) return;

        const servicesData = servicesResponse.data;
        const incidentsData = incidentsResponse.data;

        setServices(
          Array.isArray(servicesData)
            ? servicesData
            : servicesData.services || []
        );

        setIncidents(
          Array.isArray(incidentsData)
            ? incidentsData
            : incidentsData.incidents || []
        );

        setError('');
      } catch (err) {
        if (cancelled) return;

        console.error('Failed to load dashboard:', err);
        setError(
          err.response?.data?.message ||
            'Unable to load dashboard data. Please try again.'
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchDashboard();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleRefresh = () => {
    setLoading(true);
    loadDashboard();
  };

  const serviceMap = useMemo(
    () => new Map(services.map((service) => [String(service._id), service])),
    [services]
  );

  const getIncidentServiceName = (incident) => {
    const service = incident.service;

    // Case 1: Service is already populated with its name.
    if (service && typeof service === 'object' && service.name) {
      return service.name;
    }

    // Case 2: Service is stored as an ID.
    const serviceId =
      typeof service === 'string'
        ? service
        : service?._id || incident.serviceId || incident.service_id;

    if (serviceId) {
      return serviceMap.get(String(serviceId))?.name || 'Unknown service';
    }

    return 'Unknown service';
  };

  const healthyServices = services.filter(
    (service) => service.status?.toLowerCase() === 'healthy'
  );

  const downServices = services.filter(
    (service) => service.status?.toLowerCase() === 'down'
  );

  const activeIncidents = incidents.filter(
    (incident) => incident.status?.toLowerCase() !== 'resolved'
  );

  const recentIncidents = [...incidents]
    .sort(
      (a, b) =>
        new Date(b.createdAt || b.created_at || 0) -
        new Date(a.createdAt || a.created_at || 0)
    )
    .slice(0, 5);

  const formatDate = (date) => {
    if (!date) return '—';

    return new Date(date).toLocaleString();
  };

  return (
    <section className="dashboard-content">
      <div className="welcome-row">
        <div>
          <h1>Dashboard</h1>
          <p>
            Welcome back, {user?.name || user?.email || 'User'}.
            Here&apos;s your infrastructure overview.
          </p>
        </div>

        <button
          type="button"
          className="refresh-button"
          onClick={handleRefresh}
          disabled={loading}
        >
          <RefreshCw size={16} />
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {error && (
        <div className="error-message" role="alert">
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="loading-screen">
          <Activity size={22} />
          <p>Loading dashboard...</p>
        </div>
      ) : (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-icon">
                <Server size={22} />
              </div>
              <div>
                <p>Total Services</p>
                <h2>{services.length}</h2>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon">
                <CheckCircle size={22} />
              </div>
              <div>
                <p>Healthy Services</p>
                <h2>{healthyServices.length}</h2>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon">
                <XCircle size={22} />
              </div>
              <div>
                <p>Down Services</p>
                <h2>{downServices.length}</h2>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon">
                <AlertTriangle size={22} />
              </div>
              <div>
                <p>Active Incidents</p>
                <h2>{activeIncidents.length}</h2>
              </div>
            </div>
          </div>

          <div className="dashboard-panels">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Service Health</h2>
                  <p>Current status of your monitored services</p>
                </div>
                <Server size={20} />
              </div>

              {services.length === 0 ? (
                <div className="empty-state">
                  <Server size={28} />
                  <p>No services registered yet.</p>
                </div>
              ) : (
                <div className="service-list">
                  {services.map((service) => (
                    <div className="service-row" key={service._id}>
                      <div className="service-info">
                        <h3>{service.name}</h3>
                        <p>
                          {service.description || 'No description available'}
                        </p>
                      </div>

                      <span
                        className={`status-pill ${service.status?.toLowerCase() || 'unknown'}`}
                      >
                        {service.status || 'Unknown'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Recent Incidents</h2>
                  <p>Latest infrastructure incidents</p>
                </div>
                <AlertTriangle size={20} />
              </div>

              {recentIncidents.length === 0 ? (
                <div className="empty-state">
                  <CheckCircle size={28} />
                  <p>No incidents recorded. Everything looks good!</p>
                </div>
              ) : (
                <div className="incident-list">
                  {recentIncidents.map((incident) => {
                    const serviceName = getIncidentServiceName(incident);

                    return (
                      <div className="incident-row" key={incident._id}>
                        <div className="incident-info">
                          <h3>
                            {incident.title || `${serviceName} incident`}
                          </h3>

                          <p>{serviceName}</p>

                          <span className="incident-date">
                            <Clock size={13} />
                            {formatDate(
                              incident.createdAt || incident.created_at
                            )}
                          </span>
                        </div>

                        <span
                          className={`status-pill ${incident.status?.toLowerCase() || 'unknown'}`}
                        >
                          {incident.status || 'Unknown'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </section>
  );
}
