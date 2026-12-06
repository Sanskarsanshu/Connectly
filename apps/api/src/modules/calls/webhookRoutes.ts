import { Router } from 'express';
import { livekitWebhookHandler } from './callController.js';

export const webhookRouter = Router();

webhookRouter.post('/livekit', livekitWebhookHandler);
