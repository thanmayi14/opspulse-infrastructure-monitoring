import mongoose from 'mongoose';

export const USER_ROLES = Object.freeze({
  ADMIN: 'admin',
  DEVOPS: 'devops',
  DEVELOPER: 'developer',
});

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      default: USER_ROLES.DEVELOPER,
      required: true,
    },
    tokenVersion: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    bootstrapKey: {
      type: String,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  },
);

userSchema.index(
  { bootstrapKey: 1 },
  {
    unique: true,
    partialFilterExpression: { bootstrapKey: 'initial-admin' },
  },
);

export default mongoose.model('User', userSchema);
