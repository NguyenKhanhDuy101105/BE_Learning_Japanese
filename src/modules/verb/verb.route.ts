// src/modules/verbs/verb.route.ts
import { Router } from "express";
import { getPracticeQuestions } from "./verb.controller";

const router = Router();
router.get("/practice", getPracticeQuestions);

export default router;
