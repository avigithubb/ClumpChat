const express = require("express");
const { body, param } = require("express-validator");
const {
  getConversations,
  getOrCreateDirectChat,
  createGroupChat,
  updateGroupChat,
  updateGroupAvatar,
  transferGroupAdmin,
  addGroupMember,
  removeGroupMember,
} = require("../controllers/chatController");
const { protect } = require("../middleware/authMiddleware");
const { upload } = require("../middleware/uploadMiddleware");
const { handleValidationErrors } = require("../utils/validators");

const router = express.Router();

router.use(protect);

router.get("/", getConversations);

router.post(
  "/direct",
  [
    body("recipientId").isMongoId().withMessage("Valid recipient ID is required"),
    handleValidationErrors,
  ],
  getOrCreateDirectChat
);

router.post(
  "/group",
  [
    body("groupName")
      .trim()
      .notEmpty()
      .withMessage("Group name is required")
      .isLength({ min: 2, max: 80 })
      .withMessage("Group name must be between 2 and 80 characters"),
    body("groupDescription")
      .optional()
      .trim()
      .isLength({ max: 200 })
      .withMessage("Description cannot exceed 200 characters"),
    body("memberIds")
      .isArray({ min: 2 })
      .withMessage("Select at least 2 members to create a group chat"),
    body("memberIds.*").isMongoId().withMessage("Each member ID must be valid"),
    handleValidationErrors,
  ],
  createGroupChat
);

router.put(
  "/group/:conversationId",
  [
    param("conversationId").isMongoId().withMessage("Invalid conversation ID"),
    body("groupName")
      .optional()
      .trim()
      .isLength({ min: 2, max: 80 })
      .withMessage("Group name must be between 2 and 80 characters"),
    body("groupDescription")
      .optional()
      .trim()
      .isLength({ max: 200 })
      .withMessage("Description cannot exceed 200 characters"),
    handleValidationErrors,
  ],
  updateGroupChat
);

router.put(
  "/group/:conversationId/avatar",
  [
    param("conversationId").isMongoId().withMessage("Invalid conversation ID"),
    handleValidationErrors,
  ],
  upload.single("avatar"),
  updateGroupAvatar
);

router.put(
  "/group/:conversationId/admin",
  [
    param("conversationId").isMongoId().withMessage("Invalid conversation ID"),
    body("memberId").isMongoId().withMessage("Valid member ID is required"),
    handleValidationErrors,
  ],
  transferGroupAdmin
);

router.post(
  "/group/:conversationId/members",
  [
    param("conversationId").isMongoId().withMessage("Invalid conversation ID"),
    body("memberId").isMongoId().withMessage("Valid member ID is required"),
    handleValidationErrors,
  ],
  addGroupMember
);

router.delete(
  "/group/:conversationId/members/:memberId",
  [
    param("conversationId").isMongoId().withMessage("Invalid conversation ID"),
    param("memberId").isMongoId().withMessage("Invalid member ID"),
    handleValidationErrors,
  ],
  removeGroupMember
);

module.exports = router;
