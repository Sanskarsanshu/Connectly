import type { NextFunction, Request, Response } from 'express';
import {
  acceptCall,
  cancelCall,
  createCall,
  declineCall,
  endCallForEveryone,
  getActiveCallForUser,
  getCallById,
  handleLiveKitWebhook,
  inviteToGroupCall,
  issueCallMediaToken,
  leaveCall,
  listCallHistory,
} from './callService.js';

export async function createCallHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await createCall(req.user!, req.body);
    res.status(201).json({
      success: true,
      data: result,
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function listCallsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await listCallHistory(req.user!._id.toString(), req.query as never);
    res.json({
      success: true,
      data: result,
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function getActiveCallHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const call = await getActiveCallForUser(req.user!._id.toString());
    res.json({
      success: true,
      data: { call },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function getCallByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const call = await getCallById(req.user!._id.toString(), String(req.params.callId));
    res.json({
      success: true,
      data: { call },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function inviteParticipantsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const call = await inviteToGroupCall(
      req.user!,
      String(req.params.callId),
      req.body.participantIds,
    );
    res.json({
      success: true,
      data: { call },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function acceptCallHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const call = await acceptCall(req.user!, String(req.params.callId));
    res.json({
      success: true,
      data: { call },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function declineCallHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const call = await declineCall(req.user!, String(req.params.callId));
    res.json({
      success: true,
      data: { call },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function cancelCallHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const call = await cancelCall(req.user!, String(req.params.callId));
    res.json({
      success: true,
      data: { call },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function leaveCallHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const call = await leaveCall(req.user!, String(req.params.callId));
    res.json({
      success: true,
      data: { call },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function endCallHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const call = await endCallForEveryone(req.user!, String(req.params.callId));
    res.json({
      success: true,
      data: { call },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function issueCallTokenHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tokenInfo = await issueCallMediaToken(req.user!, String(req.params.callId));
    res.json({
      success: true,
      data: tokenInfo,
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function livekitWebhookHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body ?? '');
    await handleLiveKitWebhook(rawBody, req.header('authorization'));
    res.status(200).json({ received: true });
  } catch (err) {
    next(err);
  }
}
