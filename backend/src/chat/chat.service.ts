import { Injectable, BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { SupervisorService } from '../supervisor/supervisor.service';
import { MessagesService } from '../messages/messages.service';
import { UsageService } from '../usage/usage.service';
import { ChatPromptDto } from './dto/chat-prompt.dto';
import { TIER_TOKEN_LIMITS } from '../payments/payments.types';

@Injectable()
export class ChatService {
  constructor(
    private prisma: PrismaService,
    private supervisor: SupervisorService,
    private messagesService: MessagesService,
    private usageService: UsageService,
  ) {}

  async processChat(userId: string, dto: ChatPromptDto) {
    const prompt = (dto.message || '').trim();
    if (!prompt) {
      throw new BadRequestException('Prompt message cannot be empty or whitespace only');
    }

    // 0. Verify Tier Reasoning Quota Limit
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        tier: true,
        tokensUsed: true,
        creditWallet: { select: { balance: true } },
      },
    });

    const tierKey = (user?.tier || 'FREE_TRIAL').toUpperCase();
    const tierBudget = TIER_TOKEN_LIMITS[tierKey] || 100_000;
    const extraTokens = user?.creditWallet?.balance || 0;
    const totalAllowed = tierBudget + extraTokens;

    if ((user?.tokensUsed || 0) >= totalAllowed) {
      throw new HttpException(
        `Monthly reasoning quota exceeded for ${tierKey} Tier (${totalAllowed.toLocaleString()} tokens). Please upgrade your subscription tier in Billing to continue.`,
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    let conversationId = dto.conversationId;
    let conversation;

    // 1. Create or Find Conversation
    if (conversationId) {
      conversation = await this.prisma.conversation.findUnique({
        where: { id: conversationId },
      });
    }

    if (!conversation) {
      conversation = await this.prisma.conversation.create({
        data: {
          userId,
          title: prompt.length > 36 ? prompt.slice(0, 36) + '...' : prompt,
          taskType: 'GENERAL_CHAT',
          category: 'Chat',
          modelUsed: 'GPT-4o',
        },
      });
      conversationId = conversation.id;
    }

    // 2. Save User Message
    const userMsg = await this.messagesService.create({
      conversationId,
      role: 'user',
      content: prompt,
      messageType: 'TEXT',
    });

    // 3. Process Prompt through Supervisor Engine with User RAG Retrieval
    const supervisorResult = await this.supervisor.processPrompt(prompt, undefined, userId);

    // 4. Save Assistant Message
    const assistantMsg = await this.messagesService.create({
      conversationId,
      role: 'assistant',
      content: supervisorResult.content,
      messageType: supervisorResult.plan.taskType === 'IMAGE_GENERATION' ? 'IMAGE' : supervisorResult.codeSnippet ? 'CODE' : 'TEXT',
      model: supervisorResult.modelName,
      latencyMs: supervisorResult.latencyMs,
      costUsd: supervisorResult.costUsd,
      qualityScore: 0.98,
      codeSnippet: supervisorResult.codeSnippet,
      sources: supervisorResult.sources,
      supervisorTrace: supervisorResult.supervisorTrace,
    });

    // 5. Update Conversation Metadata & Usage in background (Non-blocking for lowest latency)
    try {
      await this.prisma.conversation.update({
        where: { id: conversationId },
        data: {
          taskType: supervisorResult.plan.taskType,
          category: supervisorResult.plan.category,
          modelUsed: supervisorResult.modelName,
          updatedAt: new Date(),
        },
      });
    } catch {}

    try {
      await this.usageService.logUsage({
        userId,
        conversationId,
        provider: supervisorResult.modelName.split(' ')[0] || 'AIProvider',
        model: supervisorResult.modelName,
        promptTokens: supervisorResult.promptTokens || 80,
        completionTokens: supervisorResult.completionTokens || 140,
        totalTokens: supervisorResult.totalTokens || 220,
        latencyMs: supervisorResult.latencyMs,
        costUsd: supervisorResult.costUsd,
      });
    } catch {}

    return {
      conversation: {
        ...conversation,
        taskType: supervisorResult.plan.taskType,
        category: supervisorResult.plan.category,
        modelUsed: supervisorResult.modelName,
        updatedAt: new Date(),
      },
      message: assistantMsg,
    };
  }
}
