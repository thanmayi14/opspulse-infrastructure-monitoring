import mongoose from 'mongoose';

const auditEventSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ['outage_detected', 'acknowledged', 'assigned', 'resolved'],
      required: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    actorType: {
      type: String,
      enum: ['system', 'user'],
      required: true,
    },
    timestamp: {
      type: Date,
      required: true,
    },
    details: {
      type: String,
      maxlength: 2000,
      default: '',
    },
  },
  { _id: false },
);

const incidentSchema = new mongoose.Schema(
  {
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    status: {
      type: String,
      enum: ['open', 'acknowledged', 'resolved'],
      default: 'open',
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
    assignee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    openedAt: {
      type: Date,
      required: true,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolutionNote: {
      type: String,
      maxlength: 2000,
      default: '',
    },
    auditEvents: {
      type: [auditEventSchema],
      default: [],
    },
  },
  { timestamps: true },
);

incidentSchema.index(
  { service: 1 },
  {
    unique: true,
    partialFilterExpression: { isActive: true },
  },
);

export default mongoose.model('Incident', incidentSchema);
