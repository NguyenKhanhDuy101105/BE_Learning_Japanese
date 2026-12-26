import type { PrismaClient, JlptLevel } from "@prisma/client";
import { JlptAttemptService } from "./jlpt.attempt.service";
import { JlptContentService } from "./jlpt.content.service";
import { JlptExamService } from "./jlpt.exam.service";
import type {
  CreateJlptExamInput,
  CreateJlptMondaiInput,
  CreateJlptQuestionInput,
  ImportExamContentInput,
  JlptStimulusInput,
  SaveAnswerInput,
  UpdateJlptExamInput,
  UpdateJlptMondaiInput,
  UpdateJlptQuestionInput,
  UpdateJlptSectionInput,
} from "./jlpt.types";

export class JlptService {
  readonly exams: JlptExamService;
  readonly attempts: JlptAttemptService;
  readonly content: JlptContentService;

  constructor(prisma: PrismaClient) {
    this.exams = new JlptExamService(prisma);
    this.attempts = new JlptAttemptService(prisma);
    this.content = new JlptContentService(prisma);
  }

  listExams(options?: { level?: JlptLevel; includeUnpublished?: boolean }) {
    return this.exams.listExams(options);
  }

  getExamForTaking(examId: number, includeUnpublished = false) {
    return this.exams.getExamForTaking(examId, includeUnpublished);
  }

  getExamForAdmin(examId: number) {
    return this.exams.getExamForAdmin(examId);
  }

  createExamWithDefaults(input: CreateJlptExamInput) {
    return this.exams.createExamWithDefaults(input);
  }

  updateExam(examId: number, input: UpdateJlptExamInput) {
    return this.exams.updateExam(examId, input);
  }

  setPublishState(examId: number, isPublished: boolean) {
    return this.exams.setPublishState(examId, isPublished);
  }

  deleteExam(examId: number) {
    return this.exams.deleteExam(examId);
  }

  importExamContent(examId: number, payload: ImportExamContentInput) {
    return this.exams.importExamContent(examId, payload);
  }

  startAttempt(examId: number, userId: number) {
    return this.attempts.startAttempt(examId, userId);
  }

  saveAnswers(attemptId: number, userId: number, answers: SaveAnswerInput[]) {
    return this.attempts.saveAnswers(attemptId, userId, answers);
  }

  submitAttempt(
    attemptId: number,
    userId: number,
    finalAnswers?: SaveAnswerInput[],
  ) {
    return this.attempts.submitAttempt(attemptId, userId, finalAnswers);
  }

  updateSection(sectionId: number, input: UpdateJlptSectionInput) {
    return this.content.updateSection(sectionId, input);
  }

  createMondai(sectionId: number, input: CreateJlptMondaiInput) {
    return this.content.createMondai(sectionId, input);
  }

  updateMondai(mondaiId: number, input: UpdateJlptMondaiInput) {
    return this.content.updateMondai(mondaiId, input);
  }

  deleteMondai(mondaiId: number) {
    return this.content.deleteMondai(mondaiId);
  }

  createStimulus(mondaiId: number, input: JlptStimulusInput) {
    return this.content.createStimulus(mondaiId, input);
  }

  updateStimulus(stimulusId: number, input: JlptStimulusInput) {
    return this.content.updateStimulus(stimulusId, input);
  }

  deleteStimulus(stimulusId: number) {
    return this.content.deleteStimulus(stimulusId);
  }

  createQuestion(mondaiId: number, input: CreateJlptQuestionInput) {
    return this.content.createQuestion(mondaiId, input);
  }

  updateQuestion(questionId: number, input: UpdateJlptQuestionInput) {
    return this.content.updateQuestion(questionId, input);
  }

  deleteQuestion(questionId: number) {
    return this.content.deleteQuestion(questionId);
  }
}
