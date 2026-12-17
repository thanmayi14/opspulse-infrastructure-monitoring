import mongoose from 'mongoose';

const serviceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    description: {
      type: String,
      default: '',
      maxlength: 500,
    },
    status: {
      type: String,
      enum: ['healthy', 'down'],
      default: 'healthy',
      required: true,
    },
    hasIncidentHistory: {
      type: Boolean,
      default: false,
      select: false,
    },
    heartbeatIntervalSeconds: {
      type: Number,
      min: 10,
      max: 3600,
      default: 60,
      required: true,
    },
    heartbeatTimeoutSeconds: {
      type: Number,
      min: 20,
      max: 86400,
      default: 120,
      required: true,
    },
    lastHeartbeatAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    heartbeatTokenHash: {
      type: String,
      required: true,
      select: false,
    },
    dependencies: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      default: [],
    }],
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.heartbeatTokenHash;
        delete ret.hasIncidentHistory;
        delete ret.__v;
        return ret;
      },
    },
  },
);

serviceSchema.index({ heartbeatTokenHash: 1 }, { unique: true });

serviceSchema.pre('validate', function validateHeartbeatConfiguration() {
  if (
    Number.isFinite(this.heartbeatIntervalSeconds)
    && Number.isFinite(this.heartbeatTimeoutSeconds)
    && this.heartbeatTimeoutSeconds < this.heartbeatIntervalSeconds
  ) {
    this.invalidate(
      'heartbeatTimeoutSeconds',
      'Heartbeat timeout must be at least the heartbeat interval',
    );
  }
});

export default mongoose.model('Service', serviceSchema);
