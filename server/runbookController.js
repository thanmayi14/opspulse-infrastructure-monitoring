
import mongoose from 'mongoose';
import Runbook from './Runbook.js';
import Service from './Service.js';

function publicRunbook(runbook) {
  const result = runbook.toObject ? runbook.toObject() : { ...runbook };
  delete result.__v;
  return result;
}

function validateInput(input, { partial = false } = {}) {
  const values = {};

  if (Object.hasOwn(input, 'title') || !partial) {
    if (
      typeof input.title !== 'string' ||
      !input.title.trim() ||
      input.title.trim().length > 150
    ) {
      return { error: 'Title must be between 1 and 150 characters' };
    }

    values.title = input.title.trim();
  }

  if (Object.hasOwn(input, 'content') || !partial) {
    if (
      typeof input.content !== 'string' ||
      !input.content.trim() ||
      input.content.trim().length > 10000
    ) {
      return { error: 'Content must be between 1 and 10000 characters' };
    }

    values.content = input.content.trim();
  }

  if (
    Object.hasOwn(input, 'serviceId') ||
    Object.hasOwn(input, 'service')
  ) {
    const serviceId = Object.hasOwn(input, 'serviceId')
      ? input.serviceId
      : input.service;

    if (serviceId !== null && !mongoose.isValidObjectId(serviceId)) {
      return { error: 'Invalid service ID' };
    }

    values.service = serviceId;
  }

  if (
    Object.hasOwn(input, 'incidentId') ||
    Object.hasOwn(input, 'incident')
  ) {
    const incidentId = Object.hasOwn(input, 'incidentId')
      ? input.incidentId
      : input.incident;

    if (incidentId !== null && !mongoose.isValidObjectId(incidentId)) {
      return { error: 'Invalid incident ID' };
    }

    values.incidentId = incidentId;
  }

  return { values };
}

export default function makeRunbookController({
  RunbookModel = Runbook,
  ServiceModel = Service,
} = {}) {
  return {
    async list(req, res) {
      const filter = {};

      if (req.query.serviceId) {
        if (!mongoose.isValidObjectId(req.query.serviceId)) {
          return res.status(400).json({ message: 'Invalid service ID' });
        }

        filter.service = req.query.serviceId;
      }

      if (req.query.incidentId) {
        if (!mongoose.isValidObjectId(req.query.incidentId)) {
          return res.status(400).json({ message: 'Invalid incident ID' });
        }

        filter.incidentId = req.query.incidentId;
      }

      const runbooks = await RunbookModel.find(filter)
        .populate('service', '-heartbeatTokenHash')
        .sort({ title: 1 });

      return res.json({ runbooks: runbooks.map(publicRunbook) });
    },

    async get(req, res) {
      if (!mongoose.isValidObjectId(req.params.runbookId)) {
        return res.status(400).json({ message: 'Invalid runbook ID' });
      }

      const runbook = await RunbookModel.findById(req.params.runbookId)
        .populate('service', '-heartbeatTokenHash');

      if (!runbook) {
        return res.status(404).json({ message: 'Runbook not found' });
      }

      return res.json({ runbook: publicRunbook(runbook) });
    },

    async create(req, res) {
      const input =
        req.body && typeof req.body === 'object' && !Array.isArray(req.body)
          ? req.body
          : {};

      const { values, error } = validateInput(input);

      if (error) {
        return res.status(400).json({ message: error });
      }

      if (values.service) {
        const service = await ServiceModel.findById(values.service);

        if (!service) {
          return res.status(400).json({
            message: 'Associated service not found',
          });
        }
      }

      const runbook = await RunbookModel.create(values);

      await runbook.populate('service', '-heartbeatTokenHash');

      return res.status(201).json({
        runbook: publicRunbook(runbook),
      });
    },

    async update(req, res) {
      if (!mongoose.isValidObjectId(req.params.runbookId)) {
        return res.status(400).json({ message: 'Invalid runbook ID' });
      }

      const input =
        req.body && typeof req.body === 'object' && !Array.isArray(req.body)
          ? req.body
          : {};

      if (!Object.keys(input).length) {
        return res.status(400).json({
          message: 'Provide runbook fields to update',
        });
      }

      const { values, error } = validateInput(input, { partial: true });

      if (error) {
        return res.status(400).json({ message: error });
      }

      if (values.service) {
        const service = await ServiceModel.findById(values.service);

        if (!service) {
          return res.status(400).json({
            message: 'Associated service not found',
          });
        }
      }

      const runbook = await RunbookModel.findByIdAndUpdate(
        req.params.runbookId,
        { $set: values },
        {
          returnDocument: 'after',
          runValidators: true,
        },
      ).populate('service', '-heartbeatTokenHash');

      if (!runbook) {
        return res.status(404).json({ message: 'Runbook not found' });
      }

      return res.json({ runbook: publicRunbook(runbook) });
    },

    async remove(req, res) {
      if (!mongoose.isValidObjectId(req.params.runbookId)) {
        return res.status(400).json({ message: 'Invalid runbook ID' });
      }

      const runbook = await RunbookModel.findByIdAndDelete(
        req.params.runbookId,
      );

      if (!runbook) {
        return res.status(404).json({ message: 'Runbook not found' });
      }

      return res.sendStatus(204);
    },

    async forService(req, res) {
      if (!mongoose.isValidObjectId(req.params.serviceId)) {
        return res.status(400).json({ message: 'Invalid service ID' });
      }

      if (!(await ServiceModel.exists({ _id: req.params.serviceId }))) {
        return res.status(404).json({ message: 'Service not found' });
      }

      const runbooks = await RunbookModel.find({
        service: req.params.serviceId,
      }).sort({ title: 1 });

      return res.json({ runbooks: runbooks.map(publicRunbook) });
    },

    async forIncident(req, res) {
      if (!mongoose.isValidObjectId(req.params.incidentId)) {
        return res.status(400).json({ message: 'Invalid incident ID' });
      }

      const runbooks = await RunbookModel.find({
        incidentId: req.params.incidentId,
      }).sort({ title: 1 });

      return res.json({ runbooks: runbooks.map(publicRunbook) });
    },
  };
}
