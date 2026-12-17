import mongoose from 'mongoose';
import Incident from './Incident.js';
import User from './User.js';
import {
  acknowledgeIncident,
  assignIncident,
  resolveIncident,
} from './incidentService.js';

const MAX_RESOLUTION_NOTE_LENGTH = 2000;

function publicIncident(incident) {
  const result = incident.toObject ? incident.toObject() : { ...incident };
  delete result.__v;
  return result;
}

export default function makeIncidentController({
  IncidentModel = Incident,
  UserModel = User,
  ioRef,
} = {}) {
  return {
    async list(_req, res) {
      const incidents = await IncidentModel.find().sort({ createdAt: -1 });
      return res.json({ incidents: incidents.map(publicIncident) });
    },

    async get(req, res) {
      if (!mongoose.isValidObjectId(req.params.incidentId)) {
        return res.status(400).json({ message: 'Invalid incident ID' });
      }
      const incident = await IncidentModel.findById(req.params.incidentId);
      if (!incident) return res.status(404).json({ message: 'Incident not found' });
      return res.json({ incident: publicIncident(incident) });
    },

    async acknowledge(req, res) {
      if (!mongoose.isValidObjectId(req.params.incidentId)) {
        return res.status(400).json({ message: 'Invalid incident ID' });
      }
      const incident = await acknowledgeIncident({
        IncidentModel,
        incidentId: req.params.incidentId,
        actorId: req.auth.userId,
        actorRole: req.auth.role,
        ioRef,
      });
      if (!incident) return transitionFailure(IncidentModel, req.params.incidentId, res);
      return res.json({ incident: publicIncident(incident) });
    },

    async assign(req, res) {
      if (!mongoose.isValidObjectId(req.params.incidentId)) {
        return res.status(400).json({ message: 'Invalid incident ID' });
      }
      const { assigneeId } = req.body || {};
      if (typeof assigneeId !== 'string' || !mongoose.isValidObjectId(assigneeId)) {
        return res.status(400).json({ message: 'A valid assigneeId is required' });
      }

      const assignee = await UserModel.findById(assigneeId);
      if (!assignee) {
        return res.status(400).json({ message: 'Assignee must be a member of this workspace' });
      }

      const incident = await assignIncident({
        IncidentModel,
        incidentId: req.params.incidentId,
        assigneeId: assignee._id,
        assigneeEmail: assignee.email,
        actorId: req.auth.userId,
        actorRole: req.auth.role,
        ioRef,
      });
      if (!incident) return transitionFailure(IncidentModel, req.params.incidentId, res);
      return res.json({ incident: publicIncident(incident) });
    },

    async resolve(req, res) {
      if (!mongoose.isValidObjectId(req.params.incidentId)) {
        return res.status(400).json({ message: 'Invalid incident ID' });
      }
      const { resolutionNote } = req.body || {};
      if (
        typeof resolutionNote !== 'string'
        || !resolutionNote.trim()
        || resolutionNote.trim().length > MAX_RESOLUTION_NOTE_LENGTH
      ) {
        return res.status(400).json({
          message: `resolutionNote must be between 1 and ${MAX_RESOLUTION_NOTE_LENGTH} characters`,
        });
      }

      const incident = await resolveIncident({
        IncidentModel,
        incidentId: req.params.incidentId,
        resolutionNote: resolutionNote.trim(),
        actorId: req.auth.userId,
        actorRole: req.auth.role,
        ioRef,
      });
      if (!incident) return transitionFailure(IncidentModel, req.params.incidentId, res);
      return res.json({ incident: publicIncident(incident) });
    },
  };
}

async function transitionFailure(IncidentModel, incidentId, res) {
  const incident = await IncidentModel.findById(incidentId);
  if (!incident) return res.status(404).json({ message: 'Incident not found' });
  return res.status(409).json({ message: 'Incident cannot transition from its current state' });
}
