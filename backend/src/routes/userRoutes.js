const express = require("express");
const { param } = require("express-validator");
const { getUsers, getUserById } = require("../controllers/userController");
const { protect } = require("../middleware/authMiddleware");
const { handleValidationErrors } = require("../utils/validators");

const router = express.Router();

router.use(protect);

router.get("/", getUsers);
router.get(
  "/:id",
  [param("id").isMongoId().withMessage("Invalid user ID"), handleValidationErrors],
  getUserById
);

module.exports = router;
