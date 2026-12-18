
import { useCallback, useEffect, useState } from 'react';
import { GitBranch, Plus, RefreshCw, Trash2, Network } from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';

export default function Dependencies() {
  const { isAdmin, isDevOps } = useAuth();
  const canManage = isAdmin || isDevOps;

  const [services, setServices] = useState([]);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [dependencies, setDependencies] = useState([]);
  const [newDependencyId, setNewDependencyId] = useState('');

  const [loading, setLoading] = useState(true);
  const [dependenciesLoading, setDependenciesLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadServices = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true);
      setError('');

      const response = await api.get('/services');
      const serviceList = response.data.services || [];

      setServices(serviceList);

      setSelectedServiceId((currentId) => {
        if (
          currentId &&
          serviceList.some((service) => service._id === currentId)
        ) {
          return currentId;
        }

        return serviceList[0]?._id || '';
      });
    } catch (err) {
      setError(
        err.response?.data?.message || 'Unable to load services.'
      );
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  // Load services when the page first opens.
  useEffect(() => {
    let cancelled = false;

    const fetchServices = async () => {
      try {
        const response = await api.get('/services');

        if (cancelled) return;

        const serviceList = response.data.services || [];
        setServices(serviceList);

        setSelectedServiceId((currentId) => {
          if (
            currentId &&
            serviceList.some((service) => service._id === currentId)
          ) {
            return currentId;
          }

          return serviceList[0]?._id || '';
        });
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message || 'Unable to load services.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchServices();

    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch dependencies whenever the selected service changes.
  useEffect(() => {
    let cancelled = false;

    const fetchDependencies = async () => {
      if (!selectedServiceId) {
        setDependencies([]);
        setDependenciesLoading(false);
        return;
      }

      try {
        setDependenciesLoading(true);
        setError('');
        setMessage('');

        const response = await api.get(
          `/services/${selectedServiceId}/dependencies`
        );

        if (!cancelled) {
          setDependencies(response.data.dependencies || []);
        }
      } catch (err) {
        if (!cancelled) {
          setDependencies([]);
          setError(
            err.response?.data?.message ||
              'Unable to load service dependencies.'
          );
        }
      } finally {
        if (!cancelled) setDependenciesLoading(false);
      }
    };

    fetchDependencies();

    return () => {
      cancelled = true;
    };
  }, [selectedServiceId]);

  const selectedService = services.find(
    (service) => service._id === selectedServiceId
  );

  const availableServices = services.filter((service) => {
    const alreadyAdded = dependencies.some(
      (dependency) => dependency._id === service._id
    );

    return service._id !== selectedServiceId && !alreadyAdded;
  });

  const handleAddDependency = async () => {
    if (!selectedServiceId || !newDependencyId) return;

    try {
      setSaving(true);
      setError('');
      setMessage('');

      const response = await api.post(
        `/services/${selectedServiceId}/dependencies/${newDependencyId}`
      );

      setDependencies(response.data.dependencies || []);
      setNewDependencyId('');
      setMessage('Dependency added successfully.');
    } catch (err) {
      setError(
        err.response?.data?.message || 'Unable to add dependency.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveDependency = async (dependencyId) => {
    const confirmed = window.confirm(
      'Are you sure you want to remove this dependency?'
    );

    if (!confirmed) return;

    try {
      setSaving(true);
      setError('');
      setMessage('');

      const response = await api.delete(
        `/services/${selectedServiceId}/dependencies/${dependencyId}`
      );

      setDependencies(response.data.dependencies || []);
      setMessage('Dependency removed successfully.');
    } catch (err) {
      setError(
        err.response?.data?.message || 'Unable to remove dependency.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="dashboard-content">
      <div className="page-header">
        <div>
          <h1>Service Dependencies</h1>
          <p>
            Manage relationships between your infrastructure services.
          </p>
        </div>

        <button
          type="button"
          className="refresh-button"
          onClick={() => loadServices(true)}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className="success-message" role="status">
          {message}
        </div>
      )}

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>
              <Network size={19} />
              Select a service
            </h2>
            <p>Choose a service to view its dependencies.</p>
          </div>
        </div>

        {loading ? (
          <p>Loading services...</p>
        ) : services.length === 0 ? (
          <p>No services found. Create a service first.</p>
        ) : (
          <div className="dependency-selector">
            <label htmlFor="service-select">Service</label>
            <select
              id="service-select"
              value={selectedServiceId}
              onChange={(event) => {
                setSelectedServiceId(event.target.value);
                setNewDependencyId('');
              }}
            >
              {services.map((service) => (
                <option key={service._id} value={service._id}>
                  {service.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {selectedService && (
        <section className="panel dependency-panel">
          <div className="panel-header">
            <div>
              <h2>
                <GitBranch size={19} />
                {selectedService.name}
              </h2>
              <p>Services that this service depends on.</p>
            </div>

            <span
              className={`status-pill ${
                selectedService.status === 'healthy'
                  ? 'status-healthy'
                  : 'status-down'
              }`}
            >
              {selectedService.status || 'Unknown'}
            </span>
          </div>

          {canManage && (
            <div className="dependency-add-row">
              <select
                aria-label="Select a dependency to add"
                value={newDependencyId}
                onChange={(event) =>
                  setNewDependencyId(event.target.value)
                }
                disabled={saving || availableServices.length === 0}
              >
                <option value="">Select a service to add</option>
                {availableServices.map((service) => (
                  <option key={service._id} value={service._id}>
                    {service.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="primary-button"
                onClick={handleAddDependency}
                disabled={!newDependencyId || saving}
              >
                <Plus size={16} />
                {saving ? 'Saving...' : 'Add dependency'}
              </button>
            </div>
          )}

          <div className="dependency-list">
            {dependenciesLoading ? (
              <p>Loading dependencies...</p>
            ) : dependencies.length === 0 ? (
              <div className="empty-state">
                <GitBranch size={28} />
                <h3>No dependencies yet</h3>
                <p>
                  This service does not depend on any other service.
                </p>
              </div>
            ) : (
              dependencies.map((dependency) => (
                <div
                  className="dependency-item"
                  key={dependency._id}
                >
                  <div className="dependency-item-info">
                    <GitBranch size={18} />
                    <div>
                      <strong>{dependency.name}</strong>
                      <span>
                        {dependency.description || 'No description'}
                      </span>
                    </div>
                  </div>

                  <div className="dependency-item-actions">
                    <span
                      className={`status-pill ${
                        dependency.status === 'healthy'
                          ? 'status-healthy'
                          : 'status-down'
                      }`}
                    >
                      {dependency.status || 'Unknown'}
                    </span>

                    {canManage && (
                      <button
                        type="button"
                        className="icon-button danger-button"
                        title={`Remove ${dependency.name}`}
                        aria-label={`Remove ${dependency.name}`}
                        onClick={() =>
                          handleRemoveDependency(dependency._id)
                        }
                        disabled={saving}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {!canManage && (
        <p className="permission-note">
          You can view dependencies. Admin and DevOps Engineer roles can
          add or remove them.
        </p>
      )}
    </section>
  );
}
