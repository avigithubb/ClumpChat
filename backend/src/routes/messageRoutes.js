const express = require("express");
const { body, param } = require("express-validator");
const {
  getMessages,
  sendMessage,
  markAsRead,
  deleteMessage,
} = require("../controllers/messageController");
const { protect } = require("../middleware/authMiddleware");
const { upload } = require("../middleware/uploadMiddleware");
const { handleValidationErrors } = require("../utils/validators");

const router = express.Router();

router.use(protect);

router.get(
  "/:conversationId",
  [
    param("conversationId").isMongoId().withMessage("Invalid conversation ID"),
    handleValidationErrors,
  ],
  getMessages
);

router.post(
  "/",
  upload.single("file"),
  [
    body("conversationId").isMongoId().withMessage("Valid conversation ID is required"),
    body("text")
      .optional()
      .isString()
      .isLength({ max: 4000 })
      .withMessage("Message cannot exceed 4000 characters"),
    handleValidationErrors,
  ],
  sendMessage
);

router.post(
  "/:conversationId/read",
  [
    param("conversationId").isMongoId().withMessage("Invalid conversation ID"),
    handleValidationErrors,
  ],
  markAsRead
);

router.delete(
  "/:messageId",
  [
    param("messageId").isMongoId().withMessage("Invalid message ID"),
    handleValidationErrors,
  ],
  deleteMessage
);

module.exports = router;
