const User = require("../models/User");
const { escapeRegex } = require("../utils/validators");

/**
 * @route   GET /api/users
 * @desc    List all registered users (except current user) with optional search by name/email
 * @access  Private
 */
const getUsers = async (req, res, next) => {
  try {
    const search = (req.query.search || "").trim();
    const filter = { _id: { $ne: req.user._id } };

    if (search) {
      const safe = escapeRegex(search);
      filter.$or = [
        { name: { $regex: safe, $options: "i" } },
        { username: { $regex: safe, $options: "i" } },
        { email: { $regex: safe, $options: "i" } },
      ];
    }

    const onlineUsers = req.app.get("onlineUsers") || new Map();

    const users = await User.find(filter)
      .select("-password")
      .sort({ isOnline: -1, name: 1 })
      .lean();

    const enriched = users.map((u) => ({
      ...u,
      isOnline: onlineUsers.has(u._id.toString()) || u.isOnline,
    }));

    res.json({ users: enriched });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   GET /api/users/:id
 * @desc    Get a user's public profile information
 * @access  Private
 */
const getUserById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select("-password").lean();
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    const onlineUsers = req.app.get("onlineUsers") || new Map();
    user.isOnline = onlineUsers.has(user._id.toString()) || user.isOnline;

    res.json({ user });
  } catch (error) {
    next(error);
  }
};

module.exports = { getUsers, getUserById };
