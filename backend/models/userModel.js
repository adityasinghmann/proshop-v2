import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import config from '../config/env.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    password: { type: String, required: true },
    isAdmin: { type: Boolean, required: true, default: false },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.methods.matchPassword = function matchPassword(enteredPassword) {
  return bcrypt.compare(String(enteredPassword ?? ''), this.password);
};

// Hash only when the password actually changed. (The original hook called
// next() without returning, so every save re-hashed the existing hash and
// locked the user out after a profile update.)
userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, config.bcryptRounds);
});

const User = mongoose.model('User', userSchema);

export default User;
