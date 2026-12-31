const express = require("express");
const { body } = require("express-validator");
const {
  register,
  login,
  googleLogin,
  logout,
  getMe,
  updateProfile,
} = require("../controllers/authController");
const { protect } = require("../middleware/authMiddleware");
const { handleValidationErrors } = require("../utils/validators");

const router = express.Router();

router.post(
  "/register",
  [
    body("name")
      .trim()
      .notEmpty()
      .withMessage("Name is required")
      .isLength({ min: 2, max: 60 })
      .withMessage("Name must be between 2 and 60 characters"),
    body("username")
      .optional({ values: "falsy" })
      .trim()
      .isLength({ min: 3, max: 30 })
      .withMessage("Username must be between 3 and 30 characters")
      .matches(/^[a-zA-Z0-9_.]+$/)
      .withMessage("Username can only contain letters, numbers, dots, and underscores"),
    body("email")
      .trim()
      .notEmpty()
      .withMessage("Email is required")
      .isEmail()
      .withMessage("Please enter a valid email address")
      .normalizeEmail(),
    body("password")
      .notEmpty()
      .withMessage("Password is required")
      .isLength({ min: 8 })
      .withMessage("Password must be at least 8 characters long")
      .matches(/^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/)
      .withMessage(
        "Password must include at least one uppercase letter, one number, and one special character"
      ),
    handleValidationErrors,
  ],
  register
);

router.post(
  "/login",
  [
    body("identifier")
      .optional()
      .trim()
      .notEmpty()
      .withMessage("Email or username is required"),
    body("email")
      .optional()
      .trim()
      .notEmpty()
      .withMessage("Email or username is required"),
    body().custom((value) => {
      if (!value.identifier?.trim() && !value.email?.trim()) {
        throw new Error("Email or username is required");
      }
      return true;
    }),
    body("password").notEmpty().withMessage("Password is required"),
    handleValidationErrors,
  ],
  login
);

router.post("/google", googleLogin);
router.post("/logout", protect, logout);
router.get("/me", protect, getMe);

router.put(
  "/profile",
  protect,
  [
    body("name")
      .optional()
      .trim()
      .isLength({ min: 2, max: 60 })
      .withMessage("Name must be between 2 and 60 characters"),
    body("bio")
      .optional()
      .trim()
      .isLength({ max: 160 })
      .withMessage("Bio cannot exceed 160 characters"),
    handleValidationErrors,
  ],
  updateProfile
);

module.exports = router;
