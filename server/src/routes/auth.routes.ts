import { Router } from "express";
import {
  getMe,
  logout,
  syncSession,
  updateMe,
} from "../controllers/auth.controller.js";
import {
  authenticate,
  verifyFirebaseToken,
} from "../middleware/auth.middleware.js";

const router = Router();

router.post("/sync", verifyFirebaseToken, syncSession);
router.get("/me", authenticate, getMe);
router.patch("/me", authenticate, updateMe);
router.post("/logout", authenticate, logout);

export default router;
