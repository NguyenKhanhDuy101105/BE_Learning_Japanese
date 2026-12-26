import { PrismaClient } from "@prisma/client";
import {
  JlptHttpError,
  type CreateJlptMondaiInput,
  type CreateJlptQuestionInput,
  type JlptStimulusInput,
  type UpdateJlptMondaiInput,
  type UpdateJlptQuestionInput,
  type UpdateJlptSectionInput,
} from "./jlpt.types";

export class JlptContentService {
  constructor(private readonly prisma: PrismaClient) {}

  async updateSection(sectionId: number, input: UpdateJlptSectionInput) {
    const existing = await this.prisma.jlptSection.findUnique({
      where: { id: sectionId },
      select: { id: true },
    });
    if (!existing) throw new JlptHttpError(404, "Không tìm thấy phần thi.");

    return this.prisma.jlptSection.update({
      where: { id: sectionId },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.durationSeconds !== undefined
          ? { durationSeconds: Math.max(60, Math.round(input.durationSeconds)) }
          : {}),
        ...(input.orderIndex !== undefined
          ? { orderIndex: input.orderIndex }
          : {}),
      },
    });
  }

  async createMondai(sectionId: number, input: CreateJlptMondaiInput) {
    const section = await this.prisma.jlptSection.findUnique({
      where: { id: sectionId },
      select: { id: true },
    });
    if (!section) throw new JlptHttpError(404, "Không tìm thấy phần thi.");

    return this.prisma.jlptMondai.create({
      data: {
        sectionId,
        mondaiCode: input.mondaiCode.trim(),
        title: input.title.trim(),
        instruction: input.instruction ?? null,
        orderIndex: input.orderIndex ?? 1,
      },
      include: { stimuli: true, questions: true },
    });
  }

  async updateMondai(mondaiId: number, input: UpdateJlptMondaiInput) {
    const existing = await this.prisma.jlptMondai.findUnique({
      where: { id: mondaiId },
      select: { id: true },
    });
    if (!existing) throw new JlptHttpError(404, "Không tìm thấy Mondai.");

    return this.prisma.jlptMondai.update({
      where: { id: mondaiId },
      data: {
        ...(input.mondaiCode !== undefined
          ? { mondaiCode: input.mondaiCode.trim() }
          : {}),
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.instruction !== undefined
          ? { instruction: input.instruction }
          : {}),
        ...(input.orderIndex !== undefined
          ? { orderIndex: input.orderIndex }
          : {}),
      },
    });
  }

  async deleteMondai(mondaiId: number) {
    const existing = await this.prisma.jlptMondai.findUnique({
      where: { id: mondaiId },
      select: { id: true },
    });
    if (!existing) throw new JlptHttpError(404, "Không tìm thấy Mondai.");
    await this.prisma.jlptMondai.delete({ where: { id: mondaiId } });
    return { deleted: true, id: mondaiId };
  }

  async createStimulus(mondaiId: number, input: JlptStimulusInput) {
    const mondai = await this.prisma.jlptMondai.findUnique({
      where: { id: mondaiId },
      select: { id: true },
    });
    if (!mondai) throw new JlptHttpError(404, "Không tìm thấy Mondai.");

    return this.prisma.jlptStimulusGroup.create({
      data: {
        mondaiId,
        title: input.title ?? null,
        passageText: input.passageText ?? null,
        passageTextB: input.passageTextB ?? null,
        audioUrl: input.audioUrl ?? null,
        imageUrl: input.imageUrl ?? null,
        transcript: input.transcript ?? null,
        orderIndex: input.orderIndex ?? 1,
      },
    });
  }

  async updateStimulus(stimulusId: number, input: JlptStimulusInput) {
    const existing = await this.prisma.jlptStimulusGroup.findUnique({
      where: { id: stimulusId },
      select: { id: true },
    });
    if (!existing) {
      throw new JlptHttpError(404, "Không tìm thấy đoạn văn / audio.");
    }

    return this.prisma.jlptStimulusGroup.update({
      where: { id: stimulusId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.passageText !== undefined
          ? { passageText: input.passageText }
          : {}),
        ...(input.passageTextB !== undefined
          ? { passageTextB: input.passageTextB }
          : {}),
        ...(input.audioUrl !== undefined ? { audioUrl: input.audioUrl } : {}),
        ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
        ...(input.transcript !== undefined
          ? { transcript: input.transcript }
          : {}),
        ...(input.orderIndex !== undefined
          ? { orderIndex: input.orderIndex }
          : {}),
      },
    });
  }

  async deleteStimulus(stimulusId: number) {
    const existing = await this.prisma.jlptStimulusGroup.findUnique({
      where: { id: stimulusId },
      select: { id: true },
    });
    if (!existing) {
      throw new JlptHttpError(404, "Không tìm thấy đoạn văn / audio.");
    }
    await this.prisma.jlptStimulusGroup.delete({ where: { id: stimulusId } });
    return { deleted: true, id: stimulusId };
  }

  async createQuestion(mondaiId: number, input: CreateJlptQuestionInput) {
    const mondai = await this.prisma.jlptMondai.findUnique({
      where: { id: mondaiId },
      select: { id: true },
    });
    if (!mondai) throw new JlptHttpError(404, "Không tìm thấy Mondai.");
    if (input.correctIndex < 0 || input.correctIndex > 3) {
      throw new JlptHttpError(400, "correctIndex chỉ nhận giá trị 0..3.");
    }

    return this.prisma.jlptQuestion.create({
      data: {
        mondaiId,
        stimulusGroupId: input.stimulusGroupId ?? null,
        questionNumber: input.questionNumber,
        prompt: input.prompt,
        option1: input.option1,
        option2: input.option2,
        option3: input.option3,
        option4: input.option4,
        correctIndex: input.correctIndex,
        points: input.points ?? 1,
        explanation: input.explanation ?? null,
      },
    });
  }

  async updateQuestion(questionId: number, input: UpdateJlptQuestionInput) {
    const existing = await this.prisma.jlptQuestion.findUnique({
      where: { id: questionId },
      select: { id: true },
    });
    if (!existing) throw new JlptHttpError(404, "Không tìm thấy câu hỏi.");
    if (
      input.correctIndex !== undefined &&
      (input.correctIndex < 0 || input.correctIndex > 3)
    ) {
      throw new JlptHttpError(400, "correctIndex chỉ nhận giá trị 0..3.");
    }

    return this.prisma.jlptQuestion.update({
      where: { id: questionId },
      data: {
        ...(input.stimulusGroupId !== undefined
          ? { stimulusGroupId: input.stimulusGroupId }
          : {}),
        ...(input.questionNumber !== undefined
          ? { questionNumber: input.questionNumber }
          : {}),
        ...(input.prompt !== undefined ? { prompt: input.prompt } : {}),
        ...(input.option1 !== undefined ? { option1: input.option1 } : {}),
        ...(input.option2 !== undefined ? { option2: input.option2 } : {}),
        ...(input.option3 !== undefined ? { option3: input.option3 } : {}),
        ...(input.option4 !== undefined ? { option4: input.option4 } : {}),
        ...(input.correctIndex !== undefined
          ? { correctIndex: input.correctIndex }
          : {}),
        ...(input.points !== undefined ? { points: input.points } : {}),
        ...(input.explanation !== undefined
          ? { explanation: input.explanation }
          : {}),
      },
    });
  }

  async deleteQuestion(questionId: number) {
    const existing = await this.prisma.jlptQuestion.findUnique({
      where: { id: questionId },
      select: { id: true },
    });
    if (!existing) throw new JlptHttpError(404, "Không tìm thấy câu hỏi.");
    await this.prisma.jlptQuestion.delete({ where: { id: questionId } });
    return { deleted: true, id: questionId };
  }
}
