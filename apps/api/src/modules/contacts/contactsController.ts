import type { NextFunction, Request, Response } from 'express';
import {
  blockUser,
  listAcceptedContacts,
  listBlockedUsers,
  listContactRequests,
  removeContact,
  respondToContactRequest,
  sendContactRequest,
  unblockUser,
} from './contactsService.js';

export async function listContactsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const contacts = await listAcceptedContacts(req.user!._id.toString());
    res.json({ success: true, data: { contacts }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
}

export async function listContactRequestsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const requests = await listContactRequests(req.user!._id.toString());
    res.json({ success: true, data: requests, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
}

export async function listBlockedUsersHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const blocked = await listBlockedUsers(req.user!._id.toString());
    res.json({ success: true, data: { blocked }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
}

export async function sendContactRequestHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const request = await sendContactRequest(req.user!, req.body.recipientId);
    res.status(201).json({ success: true, data: { request }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
}

export async function respondContactRequestHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await respondToContactRequest(
      req.user!,
      String(req.params.id),
      req.body.action,
    );
    res.json({ success: true, data: result, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
}

export async function removeContactHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await removeContact(req.user!._id.toString(), String(req.params.userId));
    res.json({ success: true, data: { removed: true }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
}

export async function blockUserHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await blockUser(req.user!, String(req.params.userId));
    res.json({ success: true, data: { blocked: true }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
}

export async function unblockUserHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await unblockUser(req.user!._id.toString(), String(req.params.userId));
    res.json({ success: true, data: { unblocked: true }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
}
