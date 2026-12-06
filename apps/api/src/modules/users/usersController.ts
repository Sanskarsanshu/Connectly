import type { NextFunction, Request, Response } from 'express';
import { clearAuthCookies } from '../../utils/cookies.js';
import { deleteMyAccount, searchUsers, updateMyProfile } from './usersService.js';

export async function searchUsersHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const q = String(req.query.q ?? '');
    const users = await searchUsers(req.user!._id.toString(), q);
    res.json({
      success: true,
      data: { users },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateMeHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await updateMyProfile(req.user!, req.body);
    res.json({
      success: true,
      data: { user: updated },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteMeHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await deleteMyAccount(req.user!._id.toString(), req.body.password);
    clearAuthCookies(res);
    res.json({
      success: true,
      data: { deleted: true },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}
