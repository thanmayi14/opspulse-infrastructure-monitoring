import mongoose from 'mongoose';
import Service from './Service.js';
import Incident from './Incident.js';
import {
  createHeartbeatToken,
  hashHeartbeatToken,
  recordHeartbeat,
} from './heartbeatService.js';

const DEFAULT_HEARTBEAT_INTERVAL = 60;
const DEFAULT_HEARTBEAT_TIMEOUT = 120;
const MIN_HEARTBEAT_INTERVAL = 10;
const MAX_HEARTBEAT_INTERVAL = 3600;
const MIN_HEARTBEAT_TIMEOUT = 20;
const MAX_HEARTBEAT_TIMEOUT = 86400;

function publicService(service) {
  const result = service.toObject ? service.toObject() : { ...service };
  delete result.heartbeatTokenHash;
  delete result.hasIncidentHistory;
  delete result.__v;
  return result;
}

function validateInput(input, { partial = false } = {}) {
  const values = {};
  if (Object.hasOwn(input, 'name') || !partial) {
    if (typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 100) {
      return { error: 'Name must be between 1 and 100 characters' };
    }
    values.name = input.name.trim();
  }
  if (Object.hasOwn(input, 'description') || !partial) {
    const description = input.description ?? '';
    if (typeof description !== 'string' || description.length > 500) {
      return { error: 'Description must be at most 500 characters' };
    }
    values.description = description.trim();
  }

  for (const [field, minimum, maximum, fallback] of [
    [
      'heartbeatIntervalSeconds',
      MIN_HEARTBEAT_INTERVAL,
      MAX_HEARTBEAT_INTERVAL,
      DEFAULT_HEARTBEAT_INTERVAL,
    ],
    [
      'heartbeatTimeoutSeconds',
      MIN_HEARTBEAT_TIMEOUT,
      MAX_HEARTBEAT_TIMEOUT,
      DEFAULT_HEARTBEAT_TIMEOUT,
    ],
  ]) {
    if (Object.hasOwn(input, field) || !partial) {
      const value = input[field] ?? fallback;
      if (!Number.isInteger(value) || value < minimum || value > maximum) {
        return { error: `${field} must be an integer from ${minimum} to ${maximum}` };
      }
      values[field] = value;
    }
  }

  const interval = values.heartbeatIntervalSeconds;
  const timeout = values.heartbeatTimeoutSeconds;
  if (
    interval !== undefined
    && timeout !== undefined
    && timeout < interval
  ) {
    return { error: 'Heartbeat timeout must be at least the heartbeat interval' };
  }
  return { values };
}

function invalidId(id) {
  return !mongoose.isValidObjectId(id);
}

export default function makeServiceController({
  ServiceModel = Service,
  IncidentModel = Incident,
} = {}) {
  return {
    async list(_req, res) {
      const services = await ServiceModel.find().select('-heartbeatTokenHash').sort({ name: 1 });
      return res.json({ services: services.map(publicService) });
    },

    async get(req, res) {
      if (invalidId(req.params.serviceId)) {
        return res.status(400).json({ message: 'Invalid service ID' });
      }
      const service = await ServiceModel.findById(req.params.serviceId)
        .select('-heartbeatTokenHash');
      if (!service) return res.status(404).json({ message: 'Service not found' });
      return res.json({ service: publicService(service) });
    },

    async create(req, res) {
      const input = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? req.body
        : {};
      const { values, error } = validateInput(input);
      if (error) return res.status(400).json({ message: error });

      const heartbeatToken = createHeartbeatToken();
      const service = await ServiceModel.create({
        ...values,
        status: 'healthy',
        lastHeartbeatAt: new Date(),
        heartbeatTokenHash: hashHeartbeatToken(heartbeatToken),
      });
      return res.status(201).json({
        service: publicService(service),
        heartbeatToken,
      });
    },

    async update(req, res) {
      if (invalidId(req.params.serviceId)) {
        return res.status(400).json({ message: 'Invalid service ID' });
      }
      const input = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? req.body
        : {};
      const allowed = new Set([
        'name',
        'description',
        'heartbeatIntervalSeconds',
        'heartbeatTimeoutSeconds',
      ]);
      if (Object.keys(input).some((key) => !allowed.has(key)) || !Object.keys(input).length) {
        return res.status(400).json({ message: 'Provide only editable service fields' });
      }

      const current = await ServiceModel.findById(req.params.serviceId);
      if (!current) return res.status(404).json({ message: 'Service not found' });
      const { values, error } = validateInput({
        name: current.name,
        description: current.description,
        heartbeatIntervalSeconds: current.heartbeatIntervalSeconds,
        heartbeatTimeoutSeconds: current.heartbeatTimeoutSeconds,
        ...input,
      });
      if (error) return res.status(400).json({ message: error });

      const service = await ServiceModel.findByIdAndUpdate(
        req.params.serviceId,
        { $set: values },
        { returnDocument: 'after', runValidators: true },
      ).select('-heartbeatTokenHash');
      return res.json({ service: publicService(service) });
    },

    async remove(req, res) {
      if (invalidId(req.params.serviceId)) {
        return res.status(400).json({ message: 'Invalid service ID' });
      }
      const hasIncidentHistory = await IncidentModel.exists({ service: req.params.serviceId });
      if (hasIncidentHistory) {
        return res.status(409).json({
          message: 'Cannot delete a service referenced by incident history',
        });
      }
      const service = await ServiceModel.findOneAndDelete({
        _id: req.params.serviceId,
        status: 'healthy',
        hasIncidentHistory: { $ne: true },
      });
      if (!service) {
        const stillExists = await ServiceModel.exists({ _id: req.params.serviceId });
        if (!stillExists) return res.status(404).json({ message: 'Service not found' });
        return res.status(409).json({
          message: 'Cannot delete a service unless it is healthy and has no incident history',
        });
      }
      return res.sendStatus(204);
    },

    async rotateHeartbeatToken(req, res) {
      if (invalidId(req.params.serviceId)) {
        return res.status(400).json({ message: 'Invalid service ID' });
      }
      const heartbeatToken = createHeartbeatToken();
      const service = await ServiceModel.findByIdAndUpdate(
        req.params.serviceId,
        { $set: { heartbeatTokenHash: hashHeartbeatToken(heartbeatToken) } },
        { returnDocument: 'after', runValidators: true },
      ).select('-heartbeatTokenHash');
      if (!service) return res.status(404).json({ message: 'Service not found' });
      return res.json({
        service: publicService(service),
        heartbeatToken,
      });
    },

    async heartbeat(req, res) {
      const token = req.get('x-heartbeat-token');
      const service = await recordHeartbeat(ServiceModel, token);
      if (!service) return res.status(401).json({ message: 'Invalid heartbeat token' });
      return res.json({ status: service.status, lastHeartbeatAt: service.lastHeartbeatAt });
    },
  };
}
