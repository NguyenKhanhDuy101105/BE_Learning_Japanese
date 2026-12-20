// src/modules/vocab/vocab.route.ts
import { Router } from "express";
import {
  fetchLessons,
  fetchLessonDetail,
  fetchRandomVocab,
} from "./vocab.controller";

const router = Router();
router.get("/lessons", fetchLessons);
router.get("/lesson/:lesson", fetchLessonDetail);
router.get("/random", fetchRandomVocab);

export default router;
