import { Router } from "express";
import authRoutes from "./auth.routes";
import userRoutes from "./user.routes";
import adminRoutes from "./admin.routes";
import verbRoutes from "../modules/verb/verb.route";
import vocabRoutes from "../modules/vocab/vocab.route";
import grammarRoutes from "../modules/grammar/grammar.routes";
import ttsRoutes from "../modules/tts/tts.routes";
import jlptRoutes from "../modules/jlpt/jlpt.routes";
const router = Router();

router.get("/health", (_req, res) => res.json({ ok: true }));

// Route công khai
router.use("/verbs", verbRoutes);
router.use("/vocab", vocabRoutes);
router.use("/grammar", grammarRoutes);
router.use("/tts", ttsRoutes);
router.use("/jlpt", jlptRoutes);

// Route xác thực & phân quyền
router.use("/auth", authRoutes);
router.use("/me", userRoutes);
router.use("/admin", adminRoutes);

export default router;
