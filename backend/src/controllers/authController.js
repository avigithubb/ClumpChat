const User = require("../models/User");
const { signToken } = require("../utils/generateToken");

/**
 * @route   POST /api/auth/register
 * @desc    Register a new user and return JWT
 * @access  Public
 */
const register = async (req, res, next) => {
  try {
    const { name, username, email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();
    const normalizedUsername =
      typeof username === "string" && username.trim() ? username.toLowerCase().trim() : undefined;

    const existingEmail = await User.findOne({ email: normalizedEmail });
    if (existingEmail) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }

    if (normalizedUsername) {
      const existingUsername = await User.findOne({ username: normalizedUsername });
      if (existingUsername) {
        return res.status(409).json({ message: "This username is already taken." });
      }
    }

    const userData = {
      name: name.trim(),
      email: normalizedEmail,
      password,
    };
    if (normalizedUsername) {
      userData.username = normalizedUsername;
    }

    const user = await User.create(userData);

    const token = signToken(user._id);

    res.status(201).json({
      message: "Registration successful",
      token,
      user: user.toJSON(),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   POST /api/auth/login
 * @desc    Authenticate user by email or username and return JWT
 * @access  Public
 */
const login = async (req, res, next) => {
  try {
    const rawIdentifier = (req.body.identifier || req.body.email || "").toLowerCase().trim();
    const { password } = req.body;

    const user = await User.findOne({
      $or: [{ email: rawIdentifier }, { username: rawIdentifier }],
    }).select("+password");

    if (!user) {
      return res.status(401).json({ message: "Invalid email/username or password." });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid email/username or password." });
    }

    const token = signToken(user._id);

    res.json({
      message: "Login successful",
      token,
      user: user.toJSON(),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   POST /api/auth/logout
 * @desc    Log out user and mark offline
 * @access  Private
 */
const logout = async (req, res, next) => {
  try {
    const lastSeen = new Date();
    await User.findByIdAndUpdate(req.user._id, {
      isOnline: false,
      lastSeen,
    });

    const io = req.app.get("io");
    const onlineUsers = req.app.get("onlineUsers");
    if (onlineUsers) {
      onlineUsers.delete(req.user._id.toString());
    }
    if (io) {
      io.emit("user:status", {
        userId: req.user._id.toString(),
        isOnline: false,
        lastSeen: lastSeen.toISOString(),
      });
    }

    res.json({ message: "Logged out successfully" });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   GET /api/auth/me
 * @desc    Get current authenticated user
 * @access  Private
 */
const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select("-password");
    res.json({ user });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   PUT /api/auth/profile
 * @desc    Update current user's profile (name, bio, avatar)
 * @access  Private
 */
const updateProfile = async (req, res, next) => {
  try {
    const updates = {};
    if (typeof req.body.name === "string" && req.body.name.trim()) {
      updates.name = req.body.name.trim();
    }
    if (typeof req.body.bio === "string") {
      updates.bio = req.body.bio.trim();
    }
    if (typeof req.body.avatar === "string") {
      updates.avatar = req.body.avatar.trim();
    }

    const user = await User.findByIdAndUpdate(req.user._id, updates, {
      new: true,
      runValidators: true,
    }).select("-password");

    const io = req.app.get("io");
    if (io && user) {
      io.emit("user:updated", { user: user.toJSON() });
    }

    res.json({
      message: "Profile updated successfully",
      user,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   POST /api/auth/google
 * @desc    Authenticate or register user via Google ID token
 * @access  Public
 */
const googleLogin = async (req, res, next) => {
  try {
    const { credential } = req.body;
    if (!credential) {
      return res.status(400).json({ message: "Google credential token is required." });
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      return res.status(500).json({ message: "GOOGLE_CLIENT_ID is not configured on the server." });
    }

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );
    const payload = await verifyRes.json();

    if (!verifyRes.ok || payload.aud !== clientId || payload.email_verified !== "true") {
      return res.status(401).json({ message: "Invalid or unverified Google token." });
    }

    const email = payload.email.toLowerCase().trim();
    let user = await User.findOne({ $or: [{ googleId: payload.sub }, { email }] });

    if (!user) {
      user = await User.create({
        name: (payload.name || email.split("@")[0]).trim(),
        email,
        googleId: payload.sub,
        avatar: payload.picture || "",
      });
    } else if (!user.googleId) {
      user.googleId = payload.sub;
      if (!user.avatar && payload.picture) {
        user.avatar = payload.picture;
      }
      await user.save();
    }

    const token = signToken(user._id);

    res.json({
      message: "Google login successful",
      token,
      user: user.toJSON(),
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { register, login, googleLogin, logout, getMe, updateProfile };
