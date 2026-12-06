import type { NextFunction, Request, Response } from 'express';
import {
  listConversations,
  listMessages,
  markConversationRead,
  sendMessage,
} from './chatService.js';

export async function listConversationsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await listConversations(req.user!._id.toString());
    res.json({ success: true, data: result, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
}

export async function listMessagesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await listMessages(
      req.user!._id.toString(),
      String(req.params.userId),
      req.query as never,
    );
    res.json({ success: true, data: result, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
}

export async function sendMessageHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const message = await sendMessage(
      req.user!,
      String(req.params.userId),
      req.body.body,
    );
    res.status(201).json({ success: true, data: { message }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
}

export async function markReadHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await markConversationRead(
      req.user!._id.toString(),
      String(req.params.userId),
    );
    res.json({ success: true, data: result, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
}
