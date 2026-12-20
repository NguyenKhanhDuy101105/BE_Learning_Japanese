import { Router } from "express";
import * as grammarController from "./grammar.controller";

const router = Router();

router.get("/lessons", grammarController.listLessons);
router.get("/lesson/:lesson", grammarController.getLessonDetail);
router.post("/grade", grammarController.gradeAnswer);

export default router;
