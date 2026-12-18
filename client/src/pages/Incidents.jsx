
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  RefreshCw,
  Server,
  UserRound,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

function formatDate(value) {
  if (!value) return '—';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString();
}

function getId(value) {
  if (!value) return '';

  return typeof value === 'object'
    ? String(value._id || value.id || '')
    : String(value);
}

export default function Incidents() {
  const { user } = useAuth();

  const role = user?.role?.toLowerCase();
  const canRespond =
    role === 'admin' ||
    role === 'devops' ||
    role === 'devops engineer';

  const isAdmin = role === 'admin';

  const [incidents, setIncidents] = useState([]);
  const [services, setServices] = useState([]);
  const [users, setUsers] = useState([]);

  const [filter, setFilter] = useState('active');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState('');

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async ({ quiet = false } = {}) => {
    if (quiet) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError('');

    try {
      const requests = [
        api.get('/incidents'),
        api.get('/services'),
      ];

      if (isAdmin) {
        requests.push(api.get('/auth/users'));
      }

      const [
        incidentResponse,
        serviceResponse,
        userResponse,
      ] = await Promise.all(requests);

      setIncidents(incidentResponse.data.incidents || []);
      setServices(serviceResponse.data.services || []);

      if (userResponse) {
        setUsers(userResponse.data.users || []);
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Unable to load incident data.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    let cancelled = false;

    const refresh = async () => {
      try {
        const requests = [
          api.get('/incidents'),
          api.get('/services'),
        ];

        if (isAdmin) {
          requests.push(api.get('/auth/users'));
        }

        const [
          incidentResponse,
          serviceResponse,
          userResponse,
        ] = await Promise.all(requests);

        if (cancelled) return;

        setIncidents(incidentResponse.data.incidents || []);
        setServices(serviceResponse.data.services || []);

        if (userResponse) {
          setUsers(userResponse.data.users || []);
        }

        setError('');
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
              'Unable to load incident data.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    refresh();

    const intervalId = window.setInterval(refresh, 15000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [isAdmin]);

  const serviceNames = useMemo(
    () =>
      new Map(
        services.map((service) => [
          String(service._id),
          service.name,
        ])
      ),
    [services]
  );

  const visibleIncidents = useMemo(() => {
    if (filter === 'active') {
      return incidents.filter((item) => item.isActive);
    }

    if (filter === 'resolved') {
      return incidents.filter((item) => !item.isActive);
    }

    return incidents;
  }, [filter, incidents]);

  const updateIncident = async (
    incidentId,
    action,
    body = {}
  ) => {
    setBusyId(incidentId);
    setError('');
    setNotice('');

    try {
      await api.post(
        `/incidents/${incidentId}/${action}`,
        body
      );

      setNotice(
        action === 'acknowledge'
          ? 'Incident acknowledged.'
          : action === 'resolve'
            ? 'Incident resolved.'
            : 'Incident assignment updated.'
      );

      await loadData({ quiet: true });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Unable to update this incident.'
      );
    } finally {
      setBusyId('');
    }
  };

  const handleResolve = (incident) => {
    const resolutionNote = window.prompt(
      'Enter a resolution note (required):',
      ''
    );

    if (resolutionNote === null) return;

    if (!resolutionNote.trim()) {
      setError(
        'A resolution note is required before resolving an incident.'
      );
      return;
    }

    if (resolutionNote.trim().length > 2000) {
      setError(
        'Resolution notes must be 2000 characters or fewer.'
      );
      return;
    }

    updateIncident(
      incident._id,
      'resolve',
      { resolutionNote: resolutionNote.trim() }
    );
  };

  const handleAssign = (incident, assigneeId) => {
    if (!assigneeId) return;

    updateIncident(
      incident._id,
      'assign',
      { assigneeId }
    );
  };

  return (
    <section className="dashboard-content incidents-content">
      <div className="welcome-row">
        <div>
          <h1>Incidents</h1>
          <p>
            Automatically detected service outages and response history.
          </p>
        </div>

        <button
          type="button"
          className="refresh-button"
          onClick={() => loadData({ quiet: true })}
          disabled={refreshing}
        >
          <RefreshCw
            size={16}
            className={refreshing ? 'spin' : ''}
          />
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {error && (
        <div className="dashboard-error" role="alert">
          {error}
        </div>
      )}

      {notice && (
        <div className="incident-notice" role="status">
          {notice}
        </div>
      )}

      <div className="incident-filter-row">
        {[
          ['active', 'Active'],
          ['all', 'All incidents'],
          ['resolved', 'Resolved'],
        ].map(([value, label]) => (
          <button
            type="button"
            key={value}
            className={`incident-filter ${
              filter === value ? 'selected' : ''
            }`}
            onClick={() => setFilter(value)}
          >
            {label}

            <span>
              {value === 'active'
                ? incidents.filter((item) => item.isActive).length
                : value === 'resolved'
                  ? incidents.filter((item) => !item.isActive).length
                  : incidents.length}
            </span>
          </button>
        ))}

        <span className="incident-auto-refresh">
          <span className="live-dot" />
          Auto-refresh every 15 seconds
        </span>
      </div>

      {loading ? (
        <section className="panel">
          <p className="empty-state">
            Loading incidents...
          </p>
        </section>
      ) : visibleIncidents.length === 0 ? (
        <section className="panel incidents-empty">
          <CheckCircle2 size={34} />

          <h2>
            {filter === 'resolved'
              ? 'No resolved incidents'
              : 'No incidents found'}
          </h2>

          <p>
            {filter === 'active'
              ? 'Your monitored services have no active incidents.'
              : 'Incident records will appear here when a service outage is detected.'}
          </p>
        </section>
      ) : (
        <div className="incident-cards">
          {visibleIncidents.map((incident) => {
            const active = incident.isActive;

            const serviceId = getId(incident.service);

            const serviceName =
              incident.service?.name ||
              serviceNames.get(serviceId) ||
              'Unknown service';

            const assignedId = getId(incident.assignee);

            const currentAssignee = users.find(
              (item) =>
                item.id === assignedId ||
                item._id === assignedId
            );

            const serviceStatus =
              services.find(
                (item) => String(item._id) === serviceId
              )?.status || 'Unknown';

            return (
              <article
                className="incident-card"
                key={incident._id}
              >
                <div className="incident-card-header">
                  <div className="incident-card-title">
                    <span
                      className={`incident-severity-icon ${
                        active ? 'active' : 'resolved'
                      }`}
                    >
                      {active ? (
                        <AlertTriangle size={19} />
                      ) : (
                        <CheckCircle2 size={19} />
                      )}
                    </span>

                    <div>
                      <h2>{serviceName}</h2>
                      <p>Incident ID: {incident._id}</p>
                    </div>
                  </div>

                  <span
                    className={`incident-status ${incident.status}`}
                  >
                    {incident.status}
                  </span>
                </div>

                <div className="incident-meta-grid">
                  <div>
                    <span>
                      <Clock3 size={14} />
                      Opened
                    </span>

                    <strong>
                      {formatDate(
                        incident.openedAt || incident.createdAt
                      )}
                    </strong>
                  </div>

                  <div>
                    <span>
                      <UserRound size={14} />
                      Assigned to
                    </span>

                    <strong>
                      {currentAssignee?.email ||
                        (assignedId ? assignedId : 'Unassigned')}
                    </strong>
                  </div>

                  <div>
                    <span>
                      <Server size={14} />
                      Service status
                    </span>

                    <strong className="incident-service-down">
                      {serviceStatus}
                    </strong>
                  </div>
                </div>

                {incident.resolutionNote && (
                  <div className="resolution-note">
                    <strong>Resolution note</strong>
                    <p>{incident.resolutionNote}</p>
                  </div>
                )}

                {incident.auditEvents?.length > 0 && (
                  <details className="incident-audit">
                    <summary>
                      Activity history ({incident.auditEvents.length})
                    </summary>

                    <ol>
                      {incident.auditEvents.map((event, index) => (
                        <li
                          key={`${event.action}-${event.timestamp}-${index}`}
                        >
                          <div>
                            <strong>
                              {event.action.replaceAll('_', ' ')}
                            </strong>

                            <span>
                              {formatDate(event.timestamp)}
                            </span>
                          </div>

                          {event.details && (
                            <p>{event.details}</p>
                          )}
                        </li>
                      ))}
                    </ol>
                  </details>
                )}

                {active && canRespond && (
                  <div className="incident-actions">
                    {incident.status === 'open' && (
                      <button
                        type="button"
                        className="incident-action-button acknowledge"
                        disabled={busyId === incident._id}
                        onClick={() =>
                          updateIncident(
                            incident._id,
                            'acknowledge'
                          )
                        }
                      >
                        <CheckCircle2 size={15} />

                        {busyId === incident._id
                          ? 'Updating...'
                          : 'Acknowledge'}
                      </button>
                    )}

                    {isAdmin && (
                      <label className="assign-control">
                        <span>Assign to</span>

                        <select
                          value={assignedId}
                          disabled={
                            busyId === incident._id ||
                            users.length === 0
                          }
                          onChange={(event) =>
                            handleAssign(
                              incident,
                              event.target.value
                            )
                          }
                        >
                          <option value="">
                            Choose workspace user
                          </option>

                          {users.map((member) => (
                            <option
                              key={member.id || member._id}
                              value={member.id || member._id}
                            >
                              {member.email} ({member.role})
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    <button
                      type="button"
                      className="incident-action-button resolve"
                      disabled={busyId === incident._id}
                      onClick={() => handleResolve(incident)}
                    >
                      <XCircle size={15} />
                      Resolve
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
